import { modelServers } from "./local-providers";
import { localProfile, planKey, planRequest } from "./subscription";
import { z } from "zod";
import { lookup } from "node:dns/promises";
import { EncryptJWT, jwtDecrypt } from "jose";
import ipaddr from "ipaddr.js";
import { isIP } from "node:net";
import { get } from "../db";
import { profile, type Profile } from "./contracts";
const key = Buffer.from(process.env.MASTER_KEY ?? "", "hex");
if (key.length !== 32) throw Error("Set a 32-byte MASTER_KEY");
export const demo = process.env.DEMO === "true";
export const encrypt = (secret: string, context: string) =>
  new EncryptJWT({ secret })
    .setAudience(context)
    .setProtectedHeader({ alg: "dir", enc: "A256GCM" })
    .encrypt(key);
export async function decrypt(token: string, context: string) {
  return String(
    (await jwtDecrypt(token, key, { audience: context })).payload.secret,
  );
}
const localMcp = "http://127.0.0.1:8000/mcp";
const localModels = new Set(Object.values(modelServers));
export function isSotoon(url: string) {
  return (
    url === process.env.SOTOON_URL &&
    url.startsWith("https://") &&
    !!process.env.PROVIDER_URLS?.split(",").includes(url)
  );
}
export function endpoint(raw: string, kind: string) {
  const url = new URL(raw);
  const host = url.hostname.replace(/^\[|\]$/g, "");
  const approved =
    (kind === "mcp" ? process.env.MCP_URLS : process.env.PROVIDER_URLS)?.split(
      ",",
    ) ?? [];
  if (
    !approved.includes(raw) ||
    url.username ||
    url.password ||
    url.search ||
    url.hash
  )
    throw Error("endpoint");
  if (kind === "mcp" ? raw === localMcp : localModels.has(raw)) return url;
  if (!isIP(host)) {
    if (
      url.hostname === "mikrotik-mcp" &&
      kind === "mcp" &&
      url.protocol === "http:" &&
      url.port === "8000"
    )
      return url;
    if (
      url.protocol !== "https:" ||
      !host.includes(".") ||
      host.endsWith(".local")
    )
      throw Error("endpoint");
    return url;
  }
  const range = ipaddr.process(host).range();
  if (
    !["private", "uniqueLocal", "unicast"].includes(range) ||
    !(
      url.protocol === "https:" ||
      (url.protocol === "http:" && range !== "unicast")
    )
  )
    throw Error("endpoint");
  return url;
}
export function transport(
  p: Profile,
  plan?: import("./plan-models").PlanOptions,
) {
  if (p.key === planKey) return planRequest(plan);
  if (p.key !== "demo" && p.key !== "lab") endpoint(p.url, p.adapter);
  return pinned(p.url, p.adapter === "mcp", p.headers);
}
export function pinned(
  url: string,
  internal = false,
  extra?: Record<string, string>,
) {
  const base = new URL(url);
  const bridge =
    (internal ? url === localMcp : localModels.has(url)) &&
    process.env.MCP_HOST_BRIDGE === "true";
  return Object.assign(
    async (input: RequestInfo | URL, init?: RequestInit) => {
      const u = new URL(input instanceof Request ? input.url : input);
      if (
        (internal && url === localMcp && u.href !== localMcp) ||
        u.origin !== base.origin ||
        !(
          u.pathname === base.pathname ||
          u.pathname.startsWith(base.pathname.replace(/\/$/, "") + "/")
        )
      )
        throw Error("endpoint");
      if (extra) {
        const headers = new Headers(
          init?.headers ??
            (input instanceof Request ? input.headers : undefined),
        );
        for (const [name, value] of Object.entries(extra))
          headers.set(name, value);
        init = { ...init, headers };
      }
      const options = {
        ...init,
        redirect: "error" as const,
        signal: init?.signal ?? AbortSignal.timeout(15000),
      };
      const host = u.hostname;
      if (!bridge && isIP(host.replace(/^\[|\]$/g, "")))
        return fetch(input, options);
      // Resolve the Docker Desktop route while retaining the approved loopback HTTP authority.
      const addresses = bridge
        ? await lookup("host.docker.internal", { all: true, family: 4 })
        : await lookup(host, { all: true, verbatim: false });
      const local = bridge || (host === "mikrotik-mcp" && internal);
      if (
        !addresses.length ||
        addresses.some(
          (a) =>
            ipaddr.process(a.address).range() !==
            (local ? "private" : "unicast"),
        )
      )
        throw Error("endpoint");
      const target = addresses[0];
      const headers = new Headers(
        init?.headers ?? (input instanceof Request ? input.headers : undefined),
      );
      headers.set("host", u.host);
      u.hostname =
        target.family === 6 ? "[" + target.address + "]" : target.address;
      if (input instanceof Request && !init?.method) throw Error("request");
      return fetch(u, {
        ...options,
        headers,
        keepalive: false,
        tls: { serverName: host, rejectUnauthorized: true },
      });
    },
    { preconnect: fetch.preconnect },
  );
}
export async function appAccess(scope: string, key: string) {
  return (await get(scope.split("/")[0], "app-access", key))?.data;
}
export async function connection(
  scope: string,
  k: string,
  agentGroup?: string,
): Promise<Profile> {
  const access = await appAccess(scope, k);
  if (
    access?.removed ||
    access?.disabled ||
    (agentGroup && access?.agents && !access.agents.includes(agentGroup))
  )
    throw Error("disabled");
  return storedProfile(scope, k);
}
export async function storedProfile(
  scope: string,
  k: string,
): Promise<Profile> {
  if (k === planKey) {
    if (!(await get(scope, "subscription", k))?.data.enabled)
      throw Error("disabled");
    return localProfile(scope);
  }
  if (demo && (k === "demo" || k === "lab")) {
    const { fixtureURL } = await import("../../tests/fixture");
    const mcp = k === "lab";
    return {
      ...profile.parse({
        name: mcp ? "Lab MCP" : "Relay Demo",
        adapter: mcp ? "mcp" : "openai",
        url: fixtureURL + (mcp ? "/core" : "/v1"),
        model: "relay-lab",
        tools: true,
        devices: mcp ? ["lab-edge", "lab-west"] : [],
        secret: "synthetic",
      }),
      key: k,
      revision: "demo1",
    };
  }
  const doc = await get(scope, "profile", k);
  if (!doc) throw Error("profile");
  const { revision, headerNames, ...data } = doc.data;
  const clear = await decrypt(doc.data.secret, scope + k);
  const credentials = headerNames?.length
    ? JSON.parse(clear)
    : { secret: clear };
  return {
    ...profile.parse({
      ...data,
      ...credentials,
    } as object),
    key: k,
    sotoon: isSotoon(data.url),
    revision,
  };
}
export function physicalKey(p: Profile, device: string, exclusive = false) {
  if (demo && p.key === "lab") return "demo/" + device;
  const map = z
    .record(
      z.string(),
      z.record(z.string(), z.string().regex(/^[a-zA-Z0-9._-]{1,100}$/)),
    )
    .parse(JSON.parse(process.env.MCP_ISOLATED_DEVICES || "{}"));
  const mapped = map[p.url]?.[device];
  if (exclusive && typeof mapped !== "string") throw Error("isolation");
  return typeof mapped === "string" ? "physical/" + mapped : "alias/" + device;
}
export const scopeOf = (a: { workspace: string; login: string }) =>
  a.workspace + "/" + a.login;
export const clean = (s: string) =>
  s
    .replace(
      /(["']?(?:password|secret|community|token|key|authorization|psk|api[_-]?key)["']?\s*[:=]\s*)(?:"[^"]*"|'[^']*')/gi,
      "$1[redacted]",
    )
    .replace(/authorization\s*:\s*[^\n]+/gi, "authorization: [redacted]")
    .replace(
      /-----BEGIN [^-]+-----[\s\S]*?(?:-----END [^-]+-----|$)/gi,
      "[redacted]",
    )
    .replace(
      /((?:password|secret|community|token|key|authorization|bearer|psk)\s*[:= ]\s*)(?:"[^"]*"|[^\s]+)/gi,
      "$1[redacted]",
    )
    .replace(/\b(?:sk-|ghp_)[\w-]+/g, "[redacted]");

export function safeNote(value: string) {
  return (
    clean(value) === value &&
    !/(?![\t\n])\p{Cc}/u.test(value) &&
    !/\[redacted\]|(?:password|secret|api[-_ ]?key|token|رمز عبور|توکن)\s*[:=]|:\/\/\S+:\S+@|\/export\b|-----BEGIN /i.test(
      value,
    )
  );
}
