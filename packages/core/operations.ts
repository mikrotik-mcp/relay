import { z } from "zod";
import { isDeepStrictEqual } from "node:util";
import { CronExpressionParser } from "cron-parser";
import { alias, identityName, id, label } from "./contracts";
import { openSession, type Controlled } from "./mcp";
import { active } from "./runner";
import { policyFor } from "./governance";
import { connection, physicalKey, clean } from "./security";
import { entries, entry, uid, client } from "../db";

const target = z.strictObject({ device: alias, name: identityName });
const base = { mcp: id, reason: label.transform(clean) };
export const spec = z.discriminatedUnion("kind", [
  z.strictObject({
    ...base,
    kind: z.literal("safe"),
    targets: z.array(target).length(1),
  }),
  z.strictObject({
    ...base,
    kind: z.literal("fleet"),
    targets: z.array(target).min(2).max(8),
  }),
  z.strictObject({
    ...base,
    kind: z.literal("audit"),
    targets: z
      .array(z.strictObject({ device: alias }))
      .min(1)
      .max(8),
    cron: z.string().regex(/^[0-9*/ ,-]{9,90}$/),
    auditor: z.enum([
      "run_security_hardening_audit",
      "run_compliance_audit",
      "firewall_audit",
    ]),
  }),
]);
export const decision = z.strictObject({
  token: z.uuid(),
  action: z.enum([
    "prepare",
    "reject",
    "commit",
    "rollback",
    "check",
    "run",
    "remove",
  ]),
});
type Spec = z.infer<typeof spec>;
type Session = Awaited<ReturnType<typeof openSession>>;
const flows: Record<Spec["kind"], Controlled[]> = {
  safe: ["enable_safe_mode", "commit_safe_mode", "rollback_safe_mode"],
  fleet: [
    "begin_transaction",
    "add_transaction_step",
    "verify_transaction",
    "commit_transaction",
    "abort_transaction",
    "get_transaction_status",
  ],
  audit: [
    "add_schedule",
    "list_schedules",
    "run_schedule_now",
    "remove_schedule",
  ],
};
const inactive = /^(inactive|safe mode is NOT active\.|no active safe mode)/i;
const running = /^Safe mode is ACTIVE/i;
async function state(c: Session, s: Spec) {
  const readings = [];
  for (const { device } of s.targets) {
    const safe = (await c.observe("safe_mode_status", device)).value;
    if (!inactive.test(safe) && !running.test(safe)) throw Error("isolation");
    const value = (await c.observe("get_system_identity", device)).value;
    readings.push({ device, value, active: running.test(safe) });
  }
  return readings;
}
async function authorize(scope: string, s: Spec) {
  const user = await active(scope);
  if (user.role === "viewer" || (s.kind === "audit" && user.role !== "admin"))
    throw Error("role");
  const p = await connection(scope, s.mcp);
  const keys = s.targets.map((t) => physicalKey(p, t.device, true));
  if (
    new Set(keys).size !== keys.length ||
    s.targets.some((t) => !p.devices.includes(t.device))
  )
    throw Error("scope");
  return { p, keys };
}
export async function proposeOperation(scope: string, raw: unknown) {
  const s = spec.parse(raw),
    key = uid(),
    token = uid();
  const { p, keys } = await authorize(scope, s);
  if (s.kind === "audit") {
    if (s.cron.trim().split(/\s+/).length !== 5) throw Error("cron");
    CronExpressionParser.parse(s.cron).next();
  }
  const c = await openSession(p, AbortSignal.timeout(45000));
  try {
    if (s.targets.some((t) => !c.devices.includes(t.device)))
      throw Error("scope");
    const schema = await c.fingerprint(flows[s.kind]);
    const before = s.kind === "audit" ? [] : await state(c, s);
    if (before.some((x) => x.active)) throw Error("occupied");
    const plans =
      s.kind === "audit"
        ? []
        : await Promise.all(s.targets.map((t) => c.plan(t.device, t.name)));
    await entries.insertOne(
      entry(scope, "operation", key, {
        s,
        token,
        keys,
        before,
        plans,
        schema,
        status: "review",
        expires: Date.now() + (await policyFor(scope)).minutes * 60000,
        steps: flows[s.kind],
      }),
    );
    return key;
  } finally {
    await c.close();
  }
}
export async function applyOperation(scope: string, key: string, raw: unknown) {
  const { action, token } = decision.parse(raw);
  const filter = { scope, key, kind: "operation", "data.token": token };
  const row = await entries.findOne(filter);
  if (!row) throw Error("denied");
  const a = row.data,
    s = spec.parse(a.s);
  const { p, keys } = await authorize(scope, s);
  const choices: Record<string, string[]> = {
    review: ["prepare", "reject"],
    prepared: ["commit", "rollback", "check"],
    scheduled: ["run", "remove", "check"],
    unknown: ["check"],
    partial: ["check"],
  };
  if (!choices[a.status]?.includes(action) || !isDeepStrictEqual(keys, a.keys))
    throw Error("phase");
  if (action === "commit" && a.expires <= Date.now()) throw Error("expired");
  const claim = await entries.updateOne(
    { ...filter, "data.status": a.status },
    {
      $set: {
        "data.status": "checking",
        "data.token": uid(),
        "data.checked": new Date(),
      },
    },
  );
  if (!claim.modifiedCount) throw Error("conflict");
  const where = { scope, key, kind: "operation" };
  const owner = {
    scope: "system",
    kind: "lock",
    "data.scope": scope,
    "data.key": key,
  };
  let sent = false,
    acquired = false;
  let c: Session | undefined;
  const finish = async (status: string, extra: object = {}) => {
    const data = { ...a, ...extra, token: uid(), status, updated: Date.now() };
    await entries.updateOne(where, { $set: { data } });
    await entries.insertOne(
      entry(scope, "audit", uid(), { key, action, status, at: new Date() }),
    );
    if (
      [
        "verified",
        "rolled_back",
        "rejected",
        "expired",
        "removed",
        "failed",
      ].includes(status)
    )
      await entries.deleteMany(owner);
    return status;
  };
  if (action === "reject") return finish("rejected");
  if (action === "prepare" && a.expires <= Date.now()) return finish("expired");
  const devices = s.targets.map((t) => t.device),
    first = devices[0];
  const auditId = "relay-" + key;
  // A device can be remapped independently of the connection revision.
  const reauthorize = async () => {
    const current = await authorize(scope, s);
    if (
      current.p.revision !== p.revision ||
      !isDeepStrictEqual(current.keys, keys)
    )
      throw Error("revoked");
  };
  const task = async (
    tool: Controlled,
    args: Record<string, unknown>,
    read = false,
  ) => {
    await reauthorize();
    await entries.insertOne(
      entry(scope, "audit", uid(), {
        key,
        action,
        tool,
        args,
        status: read ? "reading" : "dispatched",
      }),
    );
    if (
      !read &&
      ["prepare", "commit"].includes(action) &&
      Date.now() >= a.expires
    )
      throw Error("expired");
    if (!read) sent = true;
    const result = await c!.operation(tool, first, args, s.reason);
    await entries.insertOne(
      entry(scope, "audit", uid(), {
        key,
        tool,
        status: "response",
        call: result.call ?? null,
      }),
    );
    return result.text;
  };
  try {
    c = await openSession(p, AbortSignal.timeout(90000));
    if (
      devices.some((d) => !c!.devices.includes(d)) ||
      (await c.fingerprint(flows[s.kind])) !== a.schema
    )
      throw Error("stale");
    if (s.kind === "audit") {
      const list = () => task("list_schedules", { job_id: auditId }, true);
      const check = await list();
      const missing = check.startsWith("No scheduled audit");
      const expected = (x: string) =>
        x.includes(auditId + " — " + s.auditor) &&
        x
          .split("\n")
          .some((l) => l.trim() === "devices: " + devices.join(", "));
      if (action === "prepare") {
        if (!missing) throw Error("exists");
        await task("add_schedule", {
          id: auditId,
          tool: s.auditor,
          cron: s.cron,
          devices,
        });
      } else if (!expected(check))
        return finish(action === "check" && missing ? "removed" : "unknown");
      if (action === "run")
        a.report = await task("run_schedule_now", { id: auditId });
      if (action === "remove") await task("remove_schedule", { id: auditId });
      const result = await list();
      return finish(
        action === "remove" && result.startsWith("No scheduled audit")
          ? "removed"
          : expected(result)
            ? "scheduled"
            : "unknown",
        { report: a.report ?? result },
      );
    }
    const preparing = action === "prepare";
    if (preparing) {
      await client.withSession((session) =>
        session.withTransaction(async () => {
          await entries.insertMany(
            keys.map((k) => entry("system", "lock", k, { scope, key })),
            { session },
          );
        }),
      );
      acquired = true;
    } else if (
      (await entries.countDocuments({ ...owner, key: { $in: keys } })) !==
      keys.length
    )
      throw Error("lock");
    const live = await state(c, s);
    const exact = await Promise.all(
      s.targets.map((t) => c!.plan(t.device, t.name)),
    );
    if (!isDeepStrictEqual(exact, a.plans)) throw Error("stale");
    if (
      preparing &&
      (!isDeepStrictEqual(live, a.before) || Date.now() >= a.expires)
    )
      throw Error("stale");
    if (action === "check") {
      if (s.kind === "fleet" && a.txn)
        a.report = await task(
          "get_transaction_status",
          { txn_id: id.parse(a.txn) },
          true,
        );
      if (live.every((x) => !x.active) && isDeepStrictEqual(live, a.before))
        return finish("rolled_back", { results: live });
      return finish(a.status, { results: live });
    }
    if (
      !preparing &&
      live.some((x, i) => !x.active || x.value !== s.targets[i].name)
    )
      return finish("unknown", { results: live });
    if (s.kind === "safe") {
      if (preparing) {
        if (!/^Safe mode ENABLED/i.test(await task("enable_safe_mode", {})))
          throw Error("inactive");
        if (!running.test((await c.observe("safe_mode_status", first)).value))
          throw Error("inactive");
        await reauthorize();
        await entries.insertOne(
          entry(scope, "audit", uid(), {
            key,
            action,
            tool: "set_system_identity",
            status: "dispatched",
          }),
        );
        if (a.expires <= Date.now()) throw Error("expired");
        await c.apply(first, s.targets[0].name);
      } else {
        const reply = await task(
          action === "commit" ? "commit_safe_mode" : "rollback_safe_mode",
          {},
        );
        if (
          action === "commit" &&
          !/^Changes committed successfully/i.test(reply)
        )
          throw Error("unknown");
      }
    } else if (preparing) {
      const reply = await task("begin_transaction", {
        devices,
        commit_order: devices,
        assertions: devices.map((device) => ({ kind: "reachable", device })),
        label: key,
      });
      const txn = reply.match(/^Transaction ([\w-]+) opened over/m)?.[1];
      if (!txn) throw Error("transaction");
      await entries.updateOne(where, { $set: { "data.txn": txn } });
      a.txn = txn;
      for (const t of s.targets) {
        const command =
          '/system identity set name="' + identityName.parse(t.name) + '"';
        if (
          !(
            await task("add_transaction_step", {
              txn_id: txn,
              target_device: t.device,
              command,
            })
          ).includes("Queued for '" + t.device + "'")
        )
          throw Error("step");
      }
      a.report = await task("verify_transaction", { txn_id: txn });
      if (!a.report.includes("PREPARED and VERIFIED"))
        return finish("unknown", { results: await state(c, s) });
    } else {
      const txn_id = id.parse(a.txn);
      const current = await task("get_transaction_status", { txn_id }, true);
      if (
        !current.startsWith("Transaction: " + txn_id + " (LIVE)") ||
        !current.includes("Label: " + key + "\n") ||
        !current.includes("Commit order: " + devices.join(" → ") + "\n") ||
        !devices.every((d) =>
          current
            .split("\n")
            .some(
              (l) =>
                l.startsWith("  " + d + ": ") &&
                l.includes("(1 queued step(s))"),
            ),
        )
      )
        throw Error("participants");
      a.report = await task(
        action === "commit" ? "commit_transaction" : "abort_transaction",
        { txn_id },
      );
      if (a.report.includes("PARTIAL"))
        return finish("partial", { results: await state(c, s) });
      if (action === "commit" && !a.report.includes("COMMITTED —"))
        throw Error("unknown");
    }
    const results = await state(c, s);
    const match = results.every(
      (x, i) =>
        x.active === preparing &&
        x.value ===
          (action === "rollback" ? a.before[i].value : s.targets[i].name),
    );
    return finish(
      !match
        ? "unknown"
        : preparing
          ? "prepared"
          : action === "rollback"
            ? "rolled_back"
            : "verified",
      { results, expires: preparing ? Date.now() + 90000 : a.expires },
    );
  } catch {
    if (!sent && acquired) await entries.deleteMany(owner);
    return finish(
      sent ? "unknown" : a.status === "review" ? "failed" : a.status,
    );
  } finally {
    await c?.close();
  }
}
