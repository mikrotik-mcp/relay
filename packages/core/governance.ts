import { z } from "zod";
import { get, entries, entry, uid, list } from "../db";
import { clean, safeNote, encrypt, storedProfile } from "./security";
import { allowed } from "./collector";
import { connect } from "./mcp";
import { alias, id, identityName } from "./contracts";

export const controls = z.strictObject({
  privacy: z.boolean(),
  second: z.boolean(),
  minutes: z.number().int().min(1).max(15),
});
export async function policyFor(scope: string) {
  return controls.parse(
    (await get(scope.split("/")[0], "controls", "current"))?.data ?? {
      privacy: false,
      second: false,
      minutes: 3,
    },
  );
}
export function masker(aliases: string[]) {
  const names = [...new Set(aliases.filter(Boolean))].sort(
    (a, b) => b.length - a.length,
  );
  const decode = new Map(names.map((s, i) => ["relay_device_" + (i + 1), s]));
  const lookup = new Map([...decode].map(([a, b]) => [b.toLowerCase(), a]));
  const pattern = names.length
    ? new RegExp(
        "(?<![a-z0-9_])(?:" +
          names.map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|") +
          ")(?![a-z0-9_])",
        "gi",
      )
    : null;
  function hide(value: string) {
    const masked = pattern
      ? value.replace(pattern, (s) => lookup.get(s.toLowerCase())!)
      : value;
    return clean(masked)
      .replace(/\b(?:[a-f\d]{2}[:-]){5}[a-f\d]{2}\b/gi, "[MAC]")
      .replace(/\b(?:\d{1,3}\.){3}\d{1,3}\b/g, "[IP]")
      .replace(
        /(?<![\da-f:])(?:[\da-f]{0,4}:){2,7}[\da-f]{0,4}(?![\da-f:])/gi,
        (v) => (v.includes("::") || v.split(":").length === 8 ? "[IPv6]" : v),
      )
      .replace(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/gi, "[email]");
  }
  return { hide, resolve: (name: string) => decode.get(name) ?? name };
}
export async function privacyFor(scope: string, extra: string[] = []) {
  if (!(await policyFor(scope)).privacy) return;
  const profiles = await list(scope, "profile");
  return masker([
    ...extra,
    ...profiles
      .filter((r) => r.data.adapter === "mcp")
      .flatMap((r) => [r.data.name, ...r.data.devices]),
  ]);
}
export const configTarget = z.strictObject({
  mcp: id,
  device: alias,
  revision: id,
});
type Target = z.infer<typeof configTarget>;
export const comment = z.string().trim().min(1).max(500).refine(safeNote);
export type ConfigVersion = Target & {
  at: number;
  fields: Record<string, string>;
  missing: string[];
  notes: { at: number; text: string }[];
  drift: boolean | null;
};
export function compareVersions(a: ConfigVersion, b: ConfigVersion) {
  const all = new Set([...Object.keys(a.fields), ...Object.keys(b.fields)]);
  return [...all].sort().flatMap((k) => {
    const before = a.fields[k],
      after = b.fields[k];
    if (
      before === after ||
      a.missing.includes(k) ||
      b.missing.includes(k) ||
      (k.startsWith("interface/") &&
        (a.missing.includes("list_interfaces") ||
          b.missing.includes("list_interfaces")))
    )
      return [];
    return [{ field: k, before: before ?? null, after: after ?? null }];
  });
}
export async function captureConfig(scope: string, t: Target, note?: string) {
  const p = await allowed(scope, t.mcp, t.revision, [t.device]);
  const c = await connect(p, AbortSignal.timeout(60000));
  const fields: Record<string, string> = {},
    missing: string[] = [];
  let drift: boolean | null = null;
  try {
    for (const tool of [
      "get_system_identity",
      "list_interfaces",
      "list_config_snapshots",
      "config_check_drift",
      "diff_config_snapshots",
    ]) {
      await allowed(scope, t.mcp, t.revision, [t.device]);
      try {
        const r = await c.observe(tool, t.device, true);
        if (tool === "list_interfaces") {
          if (!r.ports?.length) throw Error("interfaces");
          for (const port of r.ports)
            fields["interface/" + port.name] =
              port.type + " · " + (port.disabled ? "disabled" : "enabled");
        } else {
          if (r.metric?.kind === "missing") throw Error("missing");
          fields[tool] = clean(r.value).slice(0, 200);
          if (tool === "config_check_drift" && r.metric?.kind === "diff")
            drift = !!(r.metric.added || r.metric.removed);
        }
      } catch {
        missing.push(tool);
      }
    }
  } finally {
    await c.close();
  }
  await allowed(scope, t.mcp, t.revision, [t.device]);
  if (!Object.keys(fields).length) throw Error("no readings");
  const at = Date.now(),
    key = uid();
  const data: ConfigVersion = {
    ...t,
    fields,
    at,
    missing,
    notes: note ? [{ at, text: comment.parse(note) }] : [],
    drift,
  };
  await entries.insertMany([
    entry(scope, "configuration", key, data),
    entry(scope, "audit", uid(), {
      action: "config-capture",
      key,
      device: t.device,
    }),
  ]);
  return { key, ...data };
}
export async function impact(scope: string, t: Target, value: string) {
  const name = identityName.parse(value),
    p = await allowed(scope, t.mcp, t.revision, [t.device]);
  const c = await connect(p, AbortSignal.timeout(30000));
  try {
    const before = (await c.observe("get_system_identity", t.device)).value;
    const mode = (await c.observe("safe_mode_status", t.device)).value;
    const plan = await c.plan(t.device, name);
    await allowed(scope, t.mcp, t.revision, [t.device]);
    const blocked =
      !/^(inactive|safe mode is NOT active\.|no active safe mode)/i.test(mode);
    const result = {
      device: t.device,
      before,
      name,
      blocked,
      unchanged: name === before,
      schema: plan.schema,
      mode,
      tool: plan.tool,
    };
    await entries.insertOne(
      entry(scope, "audit", uid(), {
        action: "preview",
        device: t.device,
        tool: plan.tool,
        status: blocked ? "blocked" : "checked",
      }),
    );
    return result;
  } finally {
    await c.close();
  }
}
export async function rotate(
  scope: string,
  key: string,
  revision: string,
  secret: string,
) {
  const p = await storedProfile(scope, key);
  if (
    p.revision !== revision ||
    p.launch ||
    p.headers?.authorization ||
    !secret.trim() ||
    secret.length > 4096
  )
    throw Error("profile");
  const cipher = await encrypt(
    p.headers ? JSON.stringify({ secret, headers: p.headers }) : secret,
    scope + key,
  );
  const changed = await entries.updateOne(
    { scope, kind: "profile", key, "data.revision": revision },
    { $set: { "data.secret": cipher, "data.revision": uid() } },
  );
  if (!changed.modifiedCount) throw Error("conflict");
  await entries.deleteMany({
    scope: { $ne: scope, $regex: "^" + scope.split("/")[0] + "/" },
    kind: "profile",
    key,
  });
  await entries.insertOne(
    entry(scope, "audit", uid(), { action: "rotate", key, status: "rotated" }),
  );
}
