import { client, entries, entry, uid } from "../db";
import { checkRule, type RuleState, type AlertEvent } from "./health";
import type { Sample } from "./history";

// Called while the collector owns the device lease. An absent value never clears an open incident.
export async function evaluateAlerts(
  scope: string,
  mcp: string,
  revision: string,
  device: string,
  load: () => Promise<Sample[]>,
) {
  const rules = await entries
    .find({
      scope,
      kind: "metric-rule",
      "data.mcp": mcp,
      "data.revision": revision,
      "data.device": device,
      "data.enabled": true,
    })
    .limit(64)
    .toArray();
  if (!rules.length) return;
  const rows = await load(),
    s = rows.at(-1);
  if (!s) return;
  for (const r of rules) {
    const rule = r.data as RuleState;
    if ((rule.last ?? 0) >= s.at) continue;
    const hit = checkRule(rows, rule),
      hits = hit ? (rule.hits ?? 0) + 1 : 0;
    const active = rule.active ? hit !== false : hits >= rule.repeat;
    const changed = active !== !!rule.active;
    await client.withSession((session) =>
      session.withTransaction(async () => {
        const result = await entries.updateOne(
          {
            _id: r._id,
            "data.enabled": true,
            "data.version": r.data.version,
            "data.last": rule.last ?? null,
          },
          {
            $set: {
              "data.last": s.at,
              "data.active": active,
              "data.hits": hits,
              "data.since": active ? (rule.since ?? s.at) : null,
            },
          },
          { session },
        );
        if (!result.modifiedCount || !changed) return;
        const event: AlertEvent = {
          key: uid(),
          device,
          rule: r.key,
          at: s.at,
          state: active ? "open" : "recovered",
          conditions: rule.conditions,
          values: s.values,
          seen: false,
          sample: s.id,
        };
        await entries.insertOne(
          entry(scope, "metric-alert", event.key, {
            ...event,
            mcp,
            revision,
            ...(rule.watcher && active
              ? { analysis: "queued", version: r.data.version }
              : {}),
          }),
          { session },
        );
      }),
    );
  }
}
