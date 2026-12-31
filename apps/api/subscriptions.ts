import { Hono } from "hono";
import { streamSSE } from "hono/streaming";
import { z } from "zod";
import { get, uid } from "../../packages/db";
import { alias, id } from "../../packages/core/contracts";
import { connection } from "../../packages/core/security";
import { active } from "../../packages/core/runner";
import { openSession } from "../../packages/core/mcp";
import { topics, templates } from "../../packages/core/live-resources";
import { policyFor } from "../../packages/core/governance";

const command = z.discriminatedUnion("action", [
  z.strictObject({
    action: z.literal("select"),
    topic: z.enum(topics),
    key: z.string().min(1).max(128).optional(),
  }),
  z.strictObject({
    action: z.literal("check"),
    device: alias,
    check: z.enum(["resources", "proxy"]),
  }),
]);
type Command = z.infer<typeof command>;
type Control = { sid: string; key: string; scope: string; pending?: Command };
const controls = new Map<string, Control>();
export const subscriptions = new Hono<{
  Variables: { scope: string; role: string; sid: string };
}>();
subscriptions.post("/:key/:session", async (c) => {
  const ctrl = controls.get(c.req.param("session"));
  if (
    !ctrl ||
    ctrl.scope !== c.get("scope") ||
    ctrl.sid !== c.get("sid") ||
    ctrl.key !== c.req.param("key")
  )
    return c.body(null, 404);
  const request = command.parse(await c.req.json());
  if (ctrl.pending) return c.body(null, 409);
  if (request.action === "check" && c.get("role") === "viewer")
    return c.body(null, 403);
  ctrl.pending = request;
  return c.json({ ok: true });
});

subscriptions.get("/:key", async (c) => {
  const scope = c.get("scope"),
    key = id.parse(c.req.param("key")),
    sid = c.get("sid"),
    role = c.get("role");
  const p = await connection(scope, key);
  if (p.adapter !== "mcp" || p.revision !== c.req.query("revision"))
    return c.body(null, 403);
  const session = uid(),
    ctrl: Control = { sid, key, scope };
  const admin = role === "admin" && !(await policyFor(scope)).privacy;
  const valid = async () => {
    const [user, login, profile] = await Promise.all([
      active(scope),
      get(scope, "login-session", sid),
      connection(scope, key),
    ]);
    if (
      (admin && (await policyFor(scope)).privacy) ||
      !login ||
      login.data.revoked ||
      login.data.epoch !== user.epoch ||
      login.data.expires <= Date.now() ||
      role !== user.role ||
      profile.revision !== p.revision
    )
      throw Error("ended");
  };
  return streamSSE(c, async (s) => {
    const ac = new AbortController(),
      signal = AbortSignal.any([ac.signal, c.req.raw.signal]);
    s.onAbort(() => ac.abort());
    const send = async (event: string, value: unknown) =>
      s.writeSSE({ event, data: JSON.stringify(value) });
    let mcp: Awaited<ReturnType<typeof openSession>> | undefined;
    let watch:
      Awaited<ReturnType<NonNullable<typeof mcp>["resources"]>> | undefined;
    try {
      await send("opening", {});
      mcp = await openSession(p, signal);
      await valid();
      watch = await mcp.resources(admin);
      const supported = watch.supported.filter(
        (t) => role !== "viewer" || t !== "interfaces",
      );
      const initial = supported.find((t) => !Object.hasOwn(templates, t));
      if (!initial) throw Error("unsupported");
      await watch.select(initial);
      await valid();
      controls.set(session, ctrl);
      await send("catalog", {
        session,
        topics: supported,
        devices: mcp.devices,
        version: mcp.version,
        checks: role !== "viewer",
      });
      let checked = Date.now(),
        ping = checked,
        refreshed = checked;
      while (!s.aborted && !signal.aborted) {
        if (Date.now() - checked >= 3000 || ctrl.pending) {
          await valid();
          checked = Date.now();
        }
        const request = ctrl.pending;
        if (request) {
          try {
            if (request.action === "select") {
              if (!supported.includes(request.topic)) throw Error("denied");
              await watch.select(request.topic, request.key);
              await send("selected", request);
            } else {
              if (!mcp.devices.includes(request.device) || role === "viewer")
                throw Error("denied");
              const result =
                request.check === "proxy"
                  ? { proxy: await mcp.proxyCounters(request.device) }
                  : {
                      value: (
                        await mcp.observe(
                          "get_system_resources",
                          request.device,
                        )
                      ).value,
                    };
              await valid();
              await send("reading", { device: request.device, ...result });
            }
          } catch {
            if (request.action === "select") {
              await watch.select(initial);
              await send("selected", { topic: initial });
            }
            await send("unavailable", { action: request.action });
          } finally {
            delete ctrl.pending;
          }
        }
        if (Date.now() - refreshed >= 30000) {
          watch.refresh();
          refreshed = Date.now();
        }
        const frame = await watch.next();
        if (frame) {
          if (Date.now() - checked >= 1000) await valid();
          await send("snapshot", frame);
        }
        if (Date.now() - ping >= 12000) {
          await send("tick", {});
          ping = Date.now();
        }
        await s.sleep(200);
      }
    } catch (error) {
      if (!signal.aborted)
        await send("ended", {
          unsupported:
            error instanceof Error && error.message === "unsupported",
        });
    } finally {
      controls.delete(session);
      await watch?.close();
      await mcp?.close().catch(() => {});
      ac.abort();
    }
  });
});
