import { serverSettings } from "./server-settings";
import {
  discoverOAuthProtectedResourceMetadata,
  discoverAuthorizationServerMetadata,
  fetchToken,
} from "@modelcontextprotocol/sdk/client/auth.js";
import { ClientCredentialsProvider } from "@modelcontextprotocol/sdk/client/auth-extensions.js";
import type { Profile } from "./contracts";
import { pinned } from "./security";

export async function bearer(
  p: Profile,
  signal: AbortSignal,
  request?: (url: URL, init: RequestInit) => Promise<Response>,
) {
  if (!p.clientId && !p.issuer && !p.oauthScope) return p.secret;
  const resource = new URL(p.url),
    issuer = new URL(p.issuer);
  const binding = (await serverSettings()).settings.issuers.find(
    (row) => row.server === p.url,
  )?.issuer;
  if (
    p.adapter !== "mcp" ||
    !p.clientId ||
    !p.secret ||
    !p.oauthScope ||
    binding !== p.issuer ||
    [issuer, resource].some(
      (u) =>
        u.protocol !== "https:" ||
        u.username ||
        u.password ||
        u.search ||
        u.hash,
    )
  )
    throw Error("oauth");
  const bounded =
    (origin: string, token?: string) =>
    async (input: string | URL | Request, init?: RequestInit) => {
      const u = new URL(input instanceof Request ? input.url : input);
      if (
        u.origin !== origin ||
        u.username ||
        u.password ||
        u.search ||
        u.hash ||
        (token
          ? u.href !== token || init?.method !== "POST"
          : !u.pathname.includes("/.well-known/") ||
            (init?.method ?? "GET") !== "GET")
      )
        throw Error("oauth");
      const opts = {
        ...init,
        signal: AbortSignal.any([signal, AbortSignal.timeout(8000)]),
        redirect: "error" as const,
      };
      return request ? request(u, opts) : pinned(origin)(u, opts);
    };
  const info = await discoverOAuthProtectedResourceMetadata(
    resource,
    {},
    bounded(resource.origin),
  );
  if (
    info.resource !== p.url ||
    !info.authorization_servers?.includes(p.issuer)
  )
    throw Error("audience");
  const metadata = await discoverAuthorizationServerMetadata(issuer, {
    fetchFn: bounded(issuer.origin),
  });
  if (
    !metadata ||
    metadata.issuer !== p.issuer ||
    !metadata.token_endpoint ||
    new URL(metadata.token_endpoint).origin !== issuer.origin ||
    !metadata.grant_types_supported?.includes("client_credentials")
  )
    throw Error("issuer");
  const provider = new ClientCredentialsProvider({
    clientId: p.clientId,
    clientSecret: p.secret,
    scope: p.oauthScope,
    expectedIssuer: p.issuer,
  });
  const tokens = await fetchToken(provider, issuer, {
    metadata,
    resource,
    fetchFn: bounded(issuer.origin, metadata.token_endpoint),
  });
  if (
    tokens.token_type.toLowerCase() !== "bearer" ||
    (tokens.expires_in != null && tokens.expires_in < 1) ||
    tokens.scope?.split(" ").sort().join(" ") !==
      p.oauthScope.split(" ").sort().join(" ")
  )
    throw Error("scope");
  return tokens.access_token;
}
