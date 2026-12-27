import { Hono } from "hono";
import { z } from "zod";
import { accounts, entry, entries, get, save, uid } from "../../packages/db";
import { id, alias } from "../../packages/core/contracts";
import { active } from "../../packages/core/runner";
import { encrypt, decrypt } from "../../packages/core/security";
export const admin = new Hono<{ Variables: { scope: string; role: string } }>();
admin.use("*", async (c, next) => {
  if (c.get("role") !== "admin") return c.body(null, 403);
  await next();
});
admin.get("/members", async (c) => {
  const [workspace] = c.get("scope").split("/");
  return c.json(
    await accounts
      .find(
        { workspace },
        { projection: { _id: 0, login: 1, active: 1, role: 1 } },
      )
      .toArray(),
  );
});
admin.post("/members", async (c) => {
  const { login, password, role } = z
    .strictObject({
      login: id,
      password: z.string().min(14).max(200),
      role: z.enum(["viewer", "operator"]),
    })
    .parse(await c.req.json());
  const [workspace] = c.get("scope").split("/");
  await accounts.insertOne({
    workspace,
    login,
    role,
    active: true,
    hash: await Bun.password.hash(password),
    epoch: 0,
  });
  return c.json({ ok: true });
});
admin.post("/members/:login", async (c) => {
  const login = id.parse(c.req.param("login")),
    scope = c.get("scope");
  const [workspace] = scope.split("/");
  const body = z
    .discriminatedUnion("action", [
      z.strictObject({ action: z.literal("access"), active: z.boolean() }),
      z.strictObject({
        action: z.literal("grant"),
        profile: id,
        devices: z.array(alias).max(64),
      }),
      z.strictObject({ action: z.literal("revoke"), profile: id }),
    ])
    .parse(await c.req.json());
  const user = await accounts.findOne({
    workspace,
    login,
    role: { $ne: "admin" },
  });
  if (!user) return c.body(null, 404);
  const target = workspace + "/" + login;
  if (body.action === "access")
    await accounts.updateOne(
      { _id: user._id },
      { $set: { active: body.active }, $inc: { epoch: 1 } },
    );
  else if (body.action === "revoke")
    await entries.deleteOne({
      scope: target,
      kind: "profile",
      key: body.profile,
    });
  else {
    const doc = await get(scope, "profile", body.profile);
    if (!doc || body.devices.some((d) => !doc.data.devices.includes(d)))
      return c.body(null, 403);
    const secret = await encrypt(
      await decrypt(doc.data.secret, scope + body.profile),
      target + body.profile,
    );
    await save(target, "profile", body.profile, {
      ...doc.data,
      devices: body.devices,
      secret,
      revision: uid(),
    });
  }
  await entries.insertOne(
    entry(scope, "audit", uid(), { login, action: body.action }),
  );
  return c.json({ ok: true });
});
admin.post("/policy", async (c) => {
  const { limit, instructions, cap, memory } = z
    .strictObject({
      memory: z.boolean().default(false),
      cap: z.number().int().min(0).max(1000000000000).nullable().default(null),
      limit: z.number().int().min(0).max(10000000),
      instructions: z.string().max(4000),
    })
    .parse(await c.req.json());
  const { workspace } = await active(c.get("scope")),
    version = uid();
  await entries.insertOne(
    entry(workspace, "policy-version", version, {
      instructions,
      limit,
      cap,
      memory,
    }),
  );
  await save(workspace, "policy", "active", {
    version,
    instructions,
    limit,
    cap,
    memory,
  });
  return c.json({ version });
});
