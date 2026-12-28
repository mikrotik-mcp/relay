import { entries } from "../db";
import { history } from "./collector";
import { diagnose } from "./analysis";
import { hour } from "./history";

// Claim once. A crash after provider submission must not spend the account's budget twice.
export async function diagnoseNext(scopeFilter?: string) {
  const now = Date.now();
  const item = await entries.findOneAndUpdate(
    {
      kind: "metric-alert",
      ...(scopeFilter ? { scope: scopeFilter } : {}),
      "data.analysis": "queued",
    },
    { $set: { "data.analysis": "running", "data.started": now } },
    { sort: { created: 1 } },
  );
  if (!item) return;
  const { data, scope, _id } = item;
  try {
    const { mcp, revision, device, at, version, rule } = data;
    if (now - at > hour) throw Error("stale");
    const rows = await history(
      scope,
      mcp,
      revision,
      device,
      at - 24 * hour,
      at,
      false,
    );
    const current = await entries.findOne({
      scope,
      kind: "metric-rule",
      key: rule,
      "data.enabled": true,
      "data.version": version,
      "data.active": true,
    });
    if (!current?.data.watcher || rows.at(-1)?.id !== data.sample)
      throw Error("cancelled");
    const { provider, priceRevision, lang } = current.data.watcher;
    const diagnosis = await diagnose(
      scope,
      rows,
      provider,
      priceRevision,
      lang,
    );
    await entries.updateOne(
      { _id },
      { $set: { "data.diagnosis": diagnosis, "data.analysis": "done" } },
    );
  } catch {
    await entries.updateOne(
      { _id },
      { $set: { "data.analysis": "unavailable" } },
    );
  }
}
