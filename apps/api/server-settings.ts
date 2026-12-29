import { Hono } from "hono";
import { z } from "zod";
import { entries } from "../../packages/db";
import { active } from "../../packages/core/runner";
import { encrypt, endpoint } from "../../packages/core/security";
import {
  liveAudience,
  replaceSettings,
  serverSettings,
  settingsSchema,
  settingsView,
} from "../../packages/core/server-settings";

export const configuration = new Hono<{
  Variables: { scope: string; role: string };
}>();
configuration.use("*", async (c, next) => {
  if (c.get("role") !== "admin" || !c.get("scope").endsWith("/owner"))
    return c.body(null, 403);
  await next();
});
configuration.get("/", async (c) =>
  c.json(settingsView(await serverSettings())),
);
const update = z.strictObject({
  revision: z.string().max(80),
  settings: settingsSchema,
  password: z.string().max(1024).optional(),
  liveKey: z.string().trim().min(1).max(4096).nullable().optional(),
});
configuration.put("/", async (c) => {
  const { revision, settings, password, liveKey } = update.parse(
    await c.req.json(),
  );
  const current = await serverSettings();
  if (current.revision !== revision) return c.body(null, 409);
  for (const url of settings.providerUrls) endpoint(url, "openai");
  for (const url of settings.mcpUrls) endpoint(url, "mcp");
  for (const { server } of settings.devices)
    if (server !== "stdio://relay") endpoint(server, "mcp");
  if (settings.sotoonUrl) endpoint(settings.sotoonUrl, "openai");
  for (const url of settings.destinations) endpoint(url, "openai");
  for (const url of [settings.voskFa, settings.voskEn])
    if (url) endpoint(url.replace(/^ws/, "http"), "openai");
  if (
    JSON.stringify(settings.launches) !==
    JSON.stringify(current.settings.launches)
  ) {
    if (
      !password ||
      !(await Bun.password.verify(
        password,
        (await active(c.get("scope"))).hash,
      ))
    )
      return c.body(null, 403);
  }
  if (
    JSON.stringify(settings.devices) !==
      JSON.stringify(current.settings.devices) &&
    (await entries.findOne({
      scope: "system",
      kind: "lock",
    }))
  )
    return c.body(null, 423);
  const saved = await replaceSettings({
    settings,
    revision,
    liveSecret:
      liveKey === undefined
        ? current.liveSecret
        : liveKey === null
          ? ""
          : await encrypt(liveKey, liveAudience),
  });
  return saved ? c.json(settingsView(saved)) : c.body(null, 409);
});
