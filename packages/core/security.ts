import { localHosts } from "./local-providers";
import { serverSettings } from "./server-settings";
import { localProfile, planKey, planRequest } from "./subscription";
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
// Check literal and resolved addresses alike. Private LANs, Compose networks
// and carrier-grade NAT (including mesh VPNs) can host both providers and MCP servers.
function serverAddress(address: string) {
  const ip = ipaddr.process(address);
  return (
    ["unicast", "private", "uniqueLocal", "carrierGradeNat"].includes(
      ip.range(),
    ) &&
    !["100.100.100.200", "168.63.129.16", "fd00:ec2::254"].includes(
      ip.toString(),
    )
  );
}
export function endpoint(raw: string, kind: string) {
  const url = new URL(raw);
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (
    !/^https?:\/\//i.test(raw) ||
    !host ||
    url.username ||
    url.password ||
    raw.includes("#") ||
    // Provider adapters append paths such as /models to the base URL.
    (kind !== "mcp" && raw.includes("?")) ||
    (isIP(host) && !localHosts.has(url.hostname) && !serverAddress(host))
  )
    throw Error("endpoint");
  return url;
}
export function transport(
  p: Profile,
  plan?: import("./plan-models").PlanOptions,
) {
  if (p.key === planKey) return planRequest(plan);
  // Both demo fixtures live inside Relay, even when the host bridge is on.
  if (p.key === "demo" || p.key === "lab") return pinned(p.url);
  endpoint(p.url, p.adapter);
  return pinned(p.url, p.adapter === "mcp" ? "mcp" : "provider", p.headers);
}
export async function resolvePinnedHost(
  u: URL,
  scope: "public" | "provider" | "mcp",
) {
  const bridge =
    scope !== "public" &&
    localHosts.has(u.hostname) &&
    process.env.MCP_HOST_BRIDGE === "true";
  const host = u.hostname;
  if (!bridge && isIP(host.replace(/^\[|\]$/g, ""))) return u.hostname;
  // Keep the configured Host when connecting to the Docker Desktop host.
  const addresses = bridge
    ? await lookup("host.docker.internal", { all: true, family: 4 })
    : scope !== "public" && host === "localhost"
      ? [{ address: "127.0.0.1", family: 4 }]
      : await lookup(host, { all: true, verbatim: false });
  if (
    !addresses.length ||
    addresses.some(({ address }) => {
      if (bridge) return ipaddr.process(address).range() !== "private";
      if (scope !== "public")
        return host !== "localhost" && !serverAddress(address);
      return ipaddr.process(address).range() !== "unicast";
    })
  )
    throw Error("endpoint");
  const target = addresses[0];
  return target.family === 6 ? "[" + target.address + "]" : target.address;
}
export function pinned(
  url: string,
  scope: "public" | "provider" | "mcp" = "public",
  extra?: Record<string, string>,
) {
  const base = new URL(url);
  return Object.assign(
    async (input: RequestInfo | URL, init?: RequestInit) => {
      const u = new URL(input instanceof Request ? input.url : input);
      if (
        (scope === "mcp" && u.href !== base.href) ||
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
      const resolved = await resolvePinnedHost(u, scope);
      if (resolved === host) return fetch(input, options);
      const headers = new Headers(
        init?.headers ?? (input instanceof Request ? input.headers : undefined),
      );
      headers.set("host", u.host);
      u.hostname = resolved;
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
  const { settings } = await serverSettings();
  const credentials = headerNames?.length
    ? JSON.parse(clear)
    : { secret: clear };
  return {
    ...profile.parse({
      ...data,
      ...credentials,
    } as object),
    key: k,
    sotoon: !!settings.sotoonUrl && data.url === settings.sotoonUrl,
    isolation:
      data.adapter === "mcp"
        ? settings.devices.filter((d) => d.server === data.url)
        : undefined,
    revision,
  };
}
export function physicalKey(p: Profile, device: string, exclusive = false) {
  if (demo && p.key === "lab") return "demo/" + device;
  const mapped = p.isolation?.find((row) => row.alias === device)?.physical;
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
