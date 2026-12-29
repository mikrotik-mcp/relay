import { Hono } from "hono";
import { getCookie, setCookie, deleteCookie } from "hono/cookie";
import { createHash, randomBytes } from "node:crypto";
import { createLocalJWKSet, jwtVerify, type JSONWebKeySet } from "jose";
import { z } from "zod";
import { accounts, client, entries, get, entry, uid } from "../../packages/db";
import { id, label } from "../../packages/core/contracts";
import { pinned } from "../../packages/core/security";
import { signedIn } from "./passkeys";
const domain = z
  .string()
  .toLowerCase()
  .max(253)
  .regex(/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/);
const tenant = z.strictObject({
  name: label,
  domain,
  color: z.string().regex(/^#[0-9a-f]{6}$/i),
  limit: z.int().min(1).max(10000000),
  cents: z.int().min(0).max(100000),
  sso: z
    .strictObject({
      issuer: z
        .url()
        .max(512)
        .refine((raw) => {
          const u = new URL(raw);
          return (
            u.protocol === "https:" &&
            domain.safeParse(u.hostname).success &&
            !u.username &&
            !u.password &&
            !u.search &&
            !u.hash
          );
        }),
      clientId: label,
      links: z
        .array(
          z.strictObject({ login: id, subject: z.string().min(1).max(255) }),
        )
        .min(1)
        .max(100),
    })
    .optional(),
});
type Org = z.infer<typeof tenant> & { workspace: string; revision: string };
type Env = { Variables: { scope: string; role: string } };
export const organizations = new Hono<Env>();
organizations.use("*", async (c, next) => {
  if (c.get("role") !== "admin" || !c.get("scope").endsWith("/owner"))
    return c.body(null, 403);
  await next();
});
const catalog = "relay-organizations";
export async function provision(raw: unknown) {
  const { admin, password, revision, ...data } = tenant
    .extend({
      admin: id.optional(),
      password: z.string().min(14).max(200).optional(),
      revision: z.uuid().optional(),
    })
    .parse(raw);
  const old = (await get(catalog, "org", data.domain))?.data as Org | undefined;
  if (
    old
      ? !revision || revision !== old.revision || admin || password
      : !admin || !password || revision
  )
    throw Error("conflict");
  const workspace = old?.workspace ?? uid(),
    links = data.sso?.links ?? [];
  if (
    new Set(links.map((l) => l.subject)).size !== links.length ||
    new Set(links.map((l) => l.login)).size !== links.length
  )
    throw Error("duplicate");
  if (links.length) {
    const members = old
      ? await accounts.distinct("login", { workspace, active: true })
      : [admin];
    if (links.some((l) => !members.includes(l.login))) throw Error("account");
  }
  const org = { ...data, workspace, revision: uid() };
  const hash = password && (await Bun.password.hash(password));
  await client.withSession((session) =>
    session.withTransaction(async () => {
      if (old) {
        const r = await entries.updateOne(
          {
            scope: catalog,
            kind: "org",
            key: data.domain,
            "data.revision": revision,
          },
          { $set: { data: org } },
          { session },
        );
        if (!r.modifiedCount) throw Error("conflict");
      } else {
        await accounts.insertOne(
          {
            workspace,
            login: admin,
            role: "admin",
            epoch: 0,
            active: true,
            hash,
          },
          { session },
        );
        await entries.insertOne(entry(catalog, "org", data.domain, org), {
          session,
        });
      }
      await entries.updateOne(
        { scope: workspace, kind: "organization", key: "active" },
        {
          $set: {
            data: {
              name: data.name,
              color: data.color,
              domain: data.domain,
              limit: data.limit,
              cents: data.cents,
            },
          },
          $setOnInsert: { created: new Date() },
        },
        { session, upsert: true },
      );
    }),
  );
  return org;
}
organizations.post("/", async (c) =>
  c.json(await provision(await c.req.json())),
);
organizations.get("/", async (c) => {
  const month = z
    .string()
    .regex(/^\d{4}-(0[1-9]|1[0-2])$/)
    .parse(c.req.query("month") ?? new Date().toISOString().slice(0, 7));
  const list = await entries
    .find({ scope: catalog, kind: "org" })
    .sort({ key: 1 })
    .toArray();
  return c.json(
    await Promise.all(
      list.map(async ({ data }) => {
        const bill = (await get(data.workspace, "org-meter", month))?.data;
        const members = await accounts
          .find(
            { workspace: data.workspace },
            { projection: { _id: 0, login: 1, active: 1, role: 1 } },
          )
          .toArray();
        return {
          ...data,
          members,
          month,
          requests: bill?.requests ?? 0,
          total: bill?.total ?? 0,
        };
      }),
    ),
  );
});
type Config = NonNullable<Org["sso"]>;
export async function identity(
  cfg: Config,
  token: string,
  keys: JSONWebKeySet,
  nonce: string,
) {
  const { payload: p } = await jwtVerify(token, createLocalJWKSet(keys), {
    algorithms: ["RS256", "ES256"],
    issuer: cfg.issuer,
    audience: cfg.clientId,
    requiredClaims: ["exp", "iat", "sub", "nonce"],
    maxTokenAge: 300,
  });
  if (
    p.nonce !== nonce ||
    ((p.azp !== undefined || (Array.isArray(p.aud) && p.aud.length > 1)) &&
      p.azp !== cfg.clientId)
  )
    throw Error();
  const match = cfg.links.find((l) => l.subject === p.sub);
  if (!match) throw Error();
  return match.login;
}
async function request(url: string, init?: RequestInit) {
  const r = await pinned(url)(url, init);
  if (!r.ok || !r.body) throw Error();
  const reader = r.body.getReader(),
    chunks: Buffer[] = [];
  let n = 0;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    if ((n += value.byteLength) > 262144) {
      await reader.cancel();
      throw Error();
    }
    chunks.push(Buffer.from(value));
  }
  return JSON.parse(Buffer.concat(chunks).toString());
}
async function discover(key: string, read: typeof request) {
  const org = (await get(catalog, "org", domain.parse(key)))?.data as
    Org | undefined;
  if (!org?.sso) throw Error();
  const cfg = org.sso,
    base = new URL(cfg.issuer);
  const endpoint = z.url().refine((raw) => {
    const u = new URL(raw);
    return (
      u.origin === base.origin &&
      !u.username &&
      !u.password &&
      !u.search &&
      !u.hash
    );
  });
  const meta = z
    .object({
      issuer: z.literal(cfg.issuer),
      authorization_endpoint: endpoint,
      token_endpoint: endpoint,
      jwks_uri: endpoint,
    })
    .parse(
      await read(
        cfg.issuer.replace(/\/$/, "") + "/.well-known/openid-configuration",
      ),
    );
  return { org, cfg, meta };
}
const random = () => randomBytes(32).toString("base64url");
export function oidc(origin: string, redis: Bun.RedisClient, read = request) {
  const app = new Hono<Env>(),
    redirect_uri = new URL("/sso/callback", origin).href;
  const cookie = {
    path: "/sso/callback",
    httpOnly: true,
    secure: origin.startsWith("https:"),
    sameSite: "Lax" as const,
    maxAge: 300,
  };
  app.use("*", async (c, next) => {
    c.header("Cache-Control", "no-store");
    c.header("Referrer-Policy", "no-referrer");
    const key = "oidc-limit:" + Math.floor(Date.now() / 60000);
    if ((await redis.incr(key)) > 48) return c.body(null, 429);
    await redis.expire(key, 70);
    await next();
  });
  app.onError((_, c) => c.redirect("/chat?sso=failed"));
  app.get("/start", async (c) => {
    const { org, cfg, meta } = await discover(
      domain.parse(c.req.query("domain")),
      read,
    );
    const state = random(),
      verifier = random(),
      nonce = random(),
      key = random();
    await redis.send("SET", [
      "oidc:" + key,
      JSON.stringify({
        state,
        nonce,
        verifier,
        domain: org.domain,
        revision: org.revision,
      }),
      "EX",
      "300",
    ]);
    setCookie(c, "relay_oidc", key, cookie);
    const u = new URL(meta.authorization_endpoint);
    u.search = new URLSearchParams({
      response_type: "code",
      scope: "openid",
      client_id: cfg.clientId,
      redirect_uri,
      nonce,
      state,
      code_challenge_method: "S256",
      code_challenge: createHash("sha256").update(verifier).digest("base64url"),
    }).toString();
    return c.redirect(u.href);
  });
  app.get("/callback", async (c) => {
    const key = id.parse(getCookie(c, "relay_oidc"));
    deleteCookie(c, "relay_oidc", { path: cookie.path });
    const ticket = await redis.send("GETDEL", ["oidc:" + key]);
    if (typeof ticket !== "string") throw Error();
    const saved = JSON.parse(ticket);
    if (saved.state !== c.req.query("state")) throw Error();
    const code = z.string().min(1).max(4096).parse(c.req.query("code"));
    const { org, cfg, meta } = await discover(saved.domain, read);
    if (
      org.revision !== saved.revision ||
      (c.req.query("iss") && c.req.query("iss") !== cfg.issuer)
    )
      throw Error();
    const tokens = await read(meta.token_endpoint, {
      method: "POST",
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code,
        client_id: cfg.clientId,
        code_verifier: saved.verifier,
        redirect_uri,
      }),
    });
    const login = await identity(
      cfg,
      tokens.id_token,
      await read(meta.jwks_uri),
      saved.nonce,
    );
    const a = await accounts.findOne({
      workspace: org.workspace,
      login,
      active: true,
    });
    if (
      !a ||
      (await get(org.workspace + "/" + login, "otp", "auth"))?.data.factor ||
      (await get(catalog, "org", org.domain))?.data.revision !== org.revision
    )
      throw Error();
    await signedIn(c, org.workspace + "/" + login, a.epoch, a._id, "OIDC");
    return c.redirect("/chat");
  });
  return app;
}
