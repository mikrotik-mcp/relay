import { test, expect } from "bun:test";
import { generateKeyPair, SignJWT, exportJWK } from "jose";
import { identity, provision } from "../../apps/api/organizations";
import { accounts, uid, get, entries } from "../../packages/db";
import { reserve } from "../../packages/core/meter";
test("organization reserves across members atomically and preserves historic charges", async () => {
  const admin = uid(),
    domain = admin + ".example.org",
    password = uid();
  const cfg = { name: "QA", domain, color: "#7788ff", limit: 2, cents: 3 };
  const org = await provision({ ...cfg, admin, password });
  const scope = org.workspace + "/" + admin,
    other = org.workspace + "/" + uid();
  try {
    expect((await accounts.findOne({ login: admin }))?.workspace).toBe(
      org.workspace,
    );
    const now = new Date("2026-03-01T10:00:00Z");
    await reserve(scope, 10, now);
    const results = await Promise.allSettled([
      reserve(other, 10, now),
      reserve(scope, 10, now),
    ]);
    expect(results.filter((x) => x.status === "fulfilled")).toHaveLength(1);
    expect((await get(org.workspace, "org-meter", "2026-03"))?.data).toEqual({
      requests: 2,
      total: 6,
    });
    expect(
      ((await get(scope, "monthly", "2026-03"))?.data.requests ?? 0) +
        ((await get(other, "monthly", "2026-03"))?.data.requests ?? 0),
    ).toBe(2);
    const revised = await provision({
      ...cfg,
      revision: org.revision,
      limit: 3,
      cents: 6,
    });
    await expect(
      provision({ ...cfg, revision: org.revision }),
    ).rejects.toThrow();
    await expect(
      provision({
        ...cfg,
        revision: revised.revision,
        sso: {
          clientId: "qa",
          issuer: "https://id.example.org",
          links: [{ login: "owner", subject: "a" }],
        },
      }),
    ).rejects.toThrow();
    await reserve(other, 10, now);
    expect((await get(org.workspace, "org-meter", "2026-03"))?.data.total).toBe(
      12,
    );
  } finally {
    await entries.deleteMany({ scope: { $in: [scope, other, org.workspace] } });
    await entries.deleteOne({
      scope: "relay-organizations",
      key: domain,
      kind: "org",
    });
    await accounts.deleteOne({ workspace: org.workspace, login: admin });
  }
});
test("OIDC binds the issuer, audience, nonce and explicitly mapped subject", async () => {
  const { privateKey, publicKey } = await generateKeyPair("ES256");
  const keys = { keys: [await exportJWK(publicKey)] };
  const cfg = {
    clientId: "qa",
    issuer: "https://id.example.org",
    links: [{ subject: "john", login: "demo" }],
  };
  const token = await new SignJWT({ nonce: "ticket" })
    .setProtectedHeader({ alg: "ES256" })
    .setSubject("john")
    .setIssuer(cfg.issuer)
    .setAudience("qa")
    .setExpirationTime("2m")
    .setIssuedAt()
    .sign(privateKey);
  expect(await identity(cfg, token, keys, "ticket")).toBe("demo");
  for (const change of [
    { links: [] },
    { clientId: "other" },
    { issuer: "https://else.example.org" },
  ])
    await expect(
      identity({ ...cfg, ...change }, token, keys, "ticket"),
    ).rejects.toThrow();
  await expect(identity(cfg, token, keys, "other")).rejects.toThrow();
});
import { oidc } from "../../apps/api/organizations";
import { createHash } from "node:crypto";
test("PKCE session callback accepts a mapped login exactly once", async () => {
  const redis = new Bun.RedisClient(process.env.REDIS_URL!),
    origin = process.env.ORIGIN!,
    admin = uid(),
    domain = admin + ".example.org",
    issuer = "https://login.example.org";
  const org = await provision({
    name: "Single sign on",
    domain,
    color: "#223344",
    limit: 50,
    cents: 1,
    password: uid(),
    admin,
    sso: {
      issuer,
      clientId: "qa",
      links: [{ login: admin, subject: "qa-account" }],
    },
  });
  try {
    const { privateKey, publicKey } = await generateKeyPair("ES256");
    let challenge = "",
      nonce = "";
    const app = oidc(origin, redis, async (url, init) => {
      if (url === issuer + "/.well-known/openid-configuration")
        return {
          issuer,
          authorization_endpoint: issuer + "/authorize",
          token_endpoint: issuer + "/token",
          jwks_uri: issuer + "/keys",
        };
      if (url === issuer + "/keys")
        return { keys: [await exportJWK(publicKey)] };
      if (url !== issuer + "/token") throw Error();
      const form = init?.body as URLSearchParams;
      expect(
        createHash("sha256")
          .update(form.get("code_verifier")!)
          .digest("base64url"),
      ).toEqual(challenge);
      return {
        id_token: await new SignJWT({ nonce })
          .setProtectedHeader({ alg: "ES256" })
          .setSubject("qa-account")
          .setIssuer(issuer)
          .setAudience("qa")
          .setExpirationTime("2m")
          .setIssuedAt()
          .sign(privateKey),
      };
    });
    const start = await app.request("/start?domain=" + domain);
    const params = new URL(start.headers.get("location")!).searchParams;
    expect(params.get("code_challenge_method")).toBe("S256");
    challenge = params.get("code_challenge")!;
    nonce = params.get("nonce")!;
    const call = () =>
      app.request("/callback?code=ok&state=" + params.get("state"), {
        headers: { cookie: start.headers.get("set-cookie")!.split(";")[0] },
      });
    const response = await call();
    expect(response.headers.get("location")).toBe("/chat");
    expect(response.headers.get("set-cookie")).toContain("relay=");
    expect((await call()).headers.get("location")).toContain("failed");
    expect(
      await entries.countDocuments({
        scope: org.workspace + "/" + admin,
        kind: "login-session",
      }),
    ).toBe(1);
  } finally {
    await entries.deleteMany({
      scope: { $in: [org.workspace, org.workspace + "/" + admin] },
    });
    await entries.deleteOne({
      scope: "relay-organizations",
      key: domain,
      kind: "org",
    });
    await accounts.deleteOne({ workspace: org.workspace, login: admin });
    redis.close();
  }
});
