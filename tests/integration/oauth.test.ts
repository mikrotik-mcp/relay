import { test, expect } from "bun:test";
import { bearer } from "../../packages/core/oauth";
import { profile } from "../../packages/core/contracts";
test("OAuth discovery binds the exact resource, issuer, token destination and scopes", async () => {
  const url = "https://router.example/mcp",
    issuer = "https://auth.example";
  const p = {
    ...profile.parse({
      name: "lab",
      adapter: "mcp",
      model: "",
      url,
      issuer,
      clientId: "id",
      secret: "synthetic",
      oauthScope: "router.read",
      tools: true,
    }),
    key: "oauth",
    revision: "1",
  };
  const old = process.env.MCP_OAUTH_ISSUERS;
  process.env.MCP_OAUTH_ISSUERS = JSON.stringify({ [url]: issuer });
  let target = issuer + "/token",
    count = 0,
    scope = p.oauthScope;
  const request = async (u: URL, init: RequestInit) => {
    expect(init.redirect).toBe("error");
    if (u.pathname === "/token") {
      count++;
      expect(u.origin).toBe(issuer);
      expect(new URLSearchParams(String(init.body)).get("resource")).toBe(url);
      return Response.json({
        access_token: "test-access",
        token_type: "Bearer",
        expires_in: 3600,
        scope,
      });
    }
    expect(new Headers(init.headers).has("authorization")).toBe(false);
    return Response.json(
      u.origin === issuer
        ? {
            issuer,
            authorization_endpoint: issuer + "/authorize",
            token_endpoint: target,
            grant_types_supported: ["client_credentials"],
            response_types_supported: ["code"],
            token_endpoint_auth_methods_supported: ["client_secret_basic"],
          }
        : { resource: url, authorization_servers: [issuer] },
    );
  };
  const get = () => bearer(p, AbortSignal.timeout(1000), request);
  try {
    expect(await get()).toBe("test-access");
    scope = "router.write";
    await expect(get()).rejects.toThrow();
    target = "https://other.example/token";
    await expect(get()).rejects.toThrow();
    expect(count).toBe(2);
  } finally {
    if (old === undefined) delete process.env.MCP_OAUTH_ISSUERS;
    else process.env.MCP_OAUTH_ISSUERS = old;
  }
});
