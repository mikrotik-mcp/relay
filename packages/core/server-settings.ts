import { z } from "zod";
import { entries, get, uid } from "../db";
import { alias, launchSpec } from "./contracts";

const url = z
  .url()
  .max(512)
  .refine((raw) => {
    if (!URL.canParse(raw)) return false;
    const u = new URL(raw);
    return !u.username && !u.password && !raw.includes("#");
  });
const secureBase = url.refine(
  (raw) => raw.startsWith("https://") && !raw.includes("?"),
);
const websocket = url
  .refine((raw) => /^wss?:\/\//.test(raw) && !raw.includes("?"))
  .or(z.literal(""));
const unique = (items: string[]) => new Set(items).size === items.length;

export const settingsSchema = z.strictObject({
  providerUrls: z.array(url).max(100).refine(unique),
  mcpUrls: z.array(url).max(100).refine(unique),
  sotoonUrl: secureBase.or(z.literal("")),
  destinations: z.array(secureBase).max(100).refine(unique),
  pushSubject: z.union([
    z.literal(""),
    secureBase,
    z
      .string()
      .max(320)
      .regex(/^mailto:[^\s@]+@[^\s@]+$/),
  ]),
  voskFa: websocket,
  voskEn: websocket,
  retentionDays: z.number().int().min(0).max(3650),
  launches: z.array(launchSpec).max(64),
  issuers: z
    .array(z.strictObject({ server: secureBase, issuer: secureBase }))
    .max(100)
    .refine((rows) => unique(rows.map((r) => r.server))),
  devices: z
    .array(
      z.strictObject({
        server: url,
        alias,
        physical: z.string().regex(/^[a-zA-Z0-9._-]{1,100}$/),
      }),
    )
    .max(512)
    .refine((rows) =>
      unique(rows.map((r) => JSON.stringify([r.server, r.alias]))),
    ),
});
export type ServerSettings = z.infer<typeof settingsSchema>;
export const defaults: ServerSettings = {
  providerUrls: [],
  mcpUrls: [],
  sotoonUrl: "",
  destinations: [],
  pushSubject: "",
  voskFa: "",
  voskEn: "",
  retentionDays: 0,
  launches: [],
  issuers: [],
  devices: [],
};
type Stored = {
  settings: ServerSettings;
  revision: string;
  liveSecret: string;
};
const record = { scope: "system", kind: "settings", key: "runtime" };
export const liveAudience = "system/settings/live";

// A single read keeps the web and worker processes on the same settings without a restart.
export async function serverSettings(): Promise<Stored> {
  const row = await get(record.scope, record.kind, record.key);
  return row
    ? (row.data as Stored)
    : { settings: defaults, revision: "", liveSecret: "" };
}

export function settingsView({ settings, revision, liveSecret }: Stored) {
  return { settings, revision, hasLiveKey: !!liveSecret };
}

export async function replaceSettings(current: Stored) {
  const data = { ...current, revision: uid() };
  try {
    const result = await entries.updateOne(
      { ...record, "data.revision": current.revision },
      { $set: { data }, $setOnInsert: { created: new Date() } },
      { upsert: !current.revision },
    );
    return result.modifiedCount || result.upsertedCount ? data : null;
  } catch (error) {
    if ((error as { code?: number }).code === 11000) return null;
    throw error;
  }
}
