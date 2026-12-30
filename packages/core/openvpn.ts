import { z } from "zod";

// Project only accounting totals. Even daily rows can contain client names.
const count = z.number().int().nonnegative();
const stats = z.object({
  downloadBytes: count,
  uploadBytes: count,
  totalBytes: count,
  activeConnections: count,
  totalDurationSeconds: count,
});
const date = z
  .string()
  .transform((s) => s.slice(0, 10))
  .pipe(z.iso.date());
const report = z.object({
  device: z.string(),
  routerClock: z.object({ now: date }),
  window: z.object({ from: date.nullable(), to: date.nullable() }),
  dataSources: z.object({
    primaryAccountingSource: z.enum([
      "user-manager",
      "local-history",
      "live-only",
    ]),
  }),
  summary: stats.extend({
    totalConnections: count,
    uniqueUsersConnected: count,
  }),
  dailyTotals: z
    .array(
      stats.extend({
        day: z.iso.date(),
        connections: count,
        uniqueUsers: count,
      }),
    )
    .max(366)
    .optional(),
});

export function openVpnUsage(raw: unknown, device: string) {
  const {
    device: target,
    summary,
    dailyTotals,
    dataSources,
    window,
    routerClock,
  } = report.parse(raw);
  if (target !== device) throw Error("scope");
  const {
    totalConnections: connections,
    uniqueUsersConnected: uniqueUsers,
    ...traffic
  } = summary;
  const total = { ...traffic, connections, uniqueUsers };
  const daily = (dailyTotals ?? []).sort((a, b) => a.day.localeCompare(b.day));
  if (
    [total, ...daily].some(
      (row) =>
        row.totalBytes !== row.downloadBytes + row.uploadBytes ||
        row.activeConnections > row.connections ||
        row.uniqueUsers > row.connections,
    ) ||
    new Set(daily.map((r) => r.day)).size !== daily.length
  )
    throw Error("OpenVPN accounting");
  return {
    kind: "openvpn" as const,
    source: dataSources.primaryAccountingSource,
    from: window.from,
    to: window.to ?? routerClock.now,
    total,
    daily,
  };
}

// This projection belongs only to the authenticated chat owner. Do not spread
// account or session records into the shared metric, SSE or model context.
const accountName = z
  .string()
  .min(1)
  .max(256)
  .refine((name) => name.trim() === name)
  .regex(/^[^\p{Cc}\u202a-\u202e\u2066-\u2069]+$/u);
const timestamp = z.string().regex(/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}$/);
const perDay = stats.extend({ day: z.iso.date(), connections: count });
const account = stats.omit({ activeConnections: true }).extend({
  user: accountName,
  connections: count,
  activeSessions: count,
  dailyBreakdown: z.array(perDay).max(366).optional(),
});
const session = stats
  .pick({ downloadBytes: true, uploadBytes: true, totalBytes: true })
  .extend({
    user: accountName,
    started: timestamp,
    ended: timestamp.nullable(),
    active: z.boolean(),
    durationSeconds: count,
  });
const page = z.object({
  totalMatching: count,
  offset: count,
  hasMore: z.boolean(),
  items: z.array(session).max(1000),
});
export function vpnSnapshot(raw: unknown, device: string) {
  const data = z
    .object({
      device: z.literal(device),
      routerClock: z.object({ now: timestamp }),
      users: z.array(account).max(5000),
      sessions: page.optional(),
    })
    .parse(raw);
  const users = data.users
    .map(({ user, dailyBreakdown = [], activeSessions, ...s }) => {
      const total = { ...s, activeConnections: activeSessions };
      const daily = dailyBreakdown.sort((a, b) => a.day.localeCompare(b.day));
      if (
        [total, ...daily].some(
          (d) =>
            d.totalBytes !== d.downloadBytes + d.uploadBytes ||
            d.activeConnections > d.connections,
        ) ||
        new Set(daily.map((d) => d.day)).size !== daily.length
      )
        throw Error("accounting");
      return { user, total, daily };
    })
    .sort((a, b) => b.total.totalBytes - a.total.totalBytes);
  const names = new Set(users.map((u) => u.user));
  if (names.size !== users.length) throw Error("duplicate account");
  const recent = data.sessions?.items ?? [];
  if (
    recent.some(
      (s) =>
        !names.has(s.user) || s.totalBytes !== s.downloadBytes + s.uploadBytes,
    )
  )
    throw Error("invalid session");
  return {
    users,
    asOf: data.routerClock.now,
    recent,
  };
}
export type VpnSnapshot = ReturnType<typeof vpnSnapshot>;
export function vpnSessions(
  raw: unknown,
  device: string,
  user: string,
  offset: number,
  day?: string,
) {
  const { sessions, routerClock } = z
    .object({
      device: z.literal(device),
      routerClock: z.object({ now: timestamp }),
      sessions: page,
    })
    .parse(raw);
  if (
    sessions.offset !== offset ||
    sessions.items.some(
      (s) =>
        s.user !== user ||
        s.totalBytes !== s.downloadBytes + s.uploadBytes ||
        (day && s.started.slice(0, 10) !== day),
    )
  )
    throw Error("out of scope");
  return { ...sessions, asOf: routerClock.now };
}
export type VpnPage = ReturnType<typeof vpnSessions>;
