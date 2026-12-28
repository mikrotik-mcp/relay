import { Hono } from "hono";
import { z } from "zod";
import { entry, entries, get, list, save, uid } from "../../packages/db";
import { allowed } from "../../packages/core/collector";
import { id, identityName } from "../../packages/core/contracts";
import {
  configTarget,
  compareVersions,
  captureConfig,
  policyFor,
  controls,
  rotate,
  comment,
  impact,
} from "../../packages/core/governance";

export const governance = new Hono<{
  Variables: { scope: string; role: string };
}>();
governance.use("*", async (c, next) => {
  if (c.get("role") === "viewer") return c.body(null, 403);
  await next();
});
governance.get("/", async (c) => {
  const scope = c.get("scope");
  const audit = (await list(scope, "audit")).map(
    ({ key, created, data: d }) => ({
      key,
      created,
      ref: d.key,
      action: d.action ?? d.tool ?? (d.approve != null ? "review" : "change"),
      status:
        d.status ??
        (d.approve != null ? (d.approve ? "accepted" : "rejected") : ""),
      device: d.device,
      reviewer: d.reviewer?.split("/")[1],
    }),
  );
  const vault =
    c.get("role") === "admin"
      ? (await list(scope, "profile")).map(({ key, data: d }) => ({
          key,
          name: d.name,
          adapter: d.adapter,
          revision: d.revision,
          rotatable: !d.launch && !d.headerNames?.includes("authorization"),
        }))
      : [];
  return c.json({ controls: await policyFor(scope), audit, vault });
});
governance.put("/controls", async (c) => {
  if (c.get("role") !== "admin") return c.body(null, 403);
  const scope = c.get("scope"),
    policy = controls.parse(await c.req.json());
  await save(scope.split("/")[0], "controls", "current", policy);
  await entries.insertOne(
    entry(scope, "audit", uid(), {
      action: "policy",
      status: "updated",
      ...policy,
    }),
  );
  return c.json(policy);
});
governance.post("/rotate", async (c) => {
  if (c.get("role") !== "admin") return c.body(null, 403);
  const { key, revision, secret } = z
    .strictObject({
      key: id,
      revision: id,
      secret: z.string().min(1).max(4096),
    })
    .parse(await c.req.json());
  await rotate(c.get("scope"), key, revision, secret);
  return c.json({ ok: true });
});
governance.get("/config", async (c) => {
  const { from, to, ...target } = configTarget
    .extend({ from: id.optional(), to: id.optional() })
    .parse(c.req.query());
  const scope = c.get("scope");
  await allowed(scope, target.mcp, target.revision, [target.device]);
  const filter = {
    scope,
    kind: "configuration",
    "data.mcp": target.mcp,
    "data.revision": target.revision,
    "data.device": target.device,
  };
  const versions = await entries
    .find(filter, { projection: { "data.fields": 0 } })
    .sort({ created: -1 })
    .limit(150)
    .toArray();
  const read = async (key: string) => {
    const row = await entries.findOne({ ...filter, key });
    if (!row) throw Error("version");
    return row.data;
  };
  const b = to ?? versions[0]?.key,
    a = from ?? versions[1]?.key ?? b;
  const after = b && (await read(b));
  return c.json({
    versions: versions.map(({ key, data }) => ({ key, ...data })),
    from: a,
    to: b,
    fields: after?.fields,
    diff: a && after ? compareVersions(await read(a), after) : [],
  });
});
governance.post("/config", async (c) => {
  const { note, ...target } = configTarget
    .extend({ note: comment.optional() })
    .parse(await c.req.json());
  return c.json(await captureConfig(c.get("scope"), target, note));
});
governance.post("/comment/:key", async (c) => {
  const scope = c.get("scope"),
    key = id.parse(c.req.param("key")),
    row = await get(scope, "configuration", key);
  if (!row) return c.body(null, 404);
  const { mcp, revision, device } = row.data;
  await allowed(scope, mcp, revision, [device]);
  const { text } = z.strictObject({ text: comment }).parse(await c.req.json());
  const changed = await entries.updateOne(
    {
      _id: row._id,
      "data.notes.49": { $exists: false },
      "data.notes": row.data.notes,
    },
    { $set: { "data.notes": [...row.data.notes, { at: Date.now(), text }] } },
  );
  if (!changed.modifiedCount) throw Error("limit");
  await entries.insertOne(
    entry(scope, "audit", uid(), { action: "comment", key, device }),
  );
  return c.json({ ok: true });
});
governance.post("/impact", async (c) => {
  const { name, ...target } = configTarget
    .extend({ name: identityName })
    .parse(await c.req.json());
  return c.json(await impact(c.get("scope"), target, name));
});
