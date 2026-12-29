import { passkeyProvider } from "./passkey-provider";
import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
  type AuthenticationResponseJSON,
  type RegistrationResponseJSON,
} from "@simplewebauthn/server";
import { Hono, type Context } from "hono";
import { setCookie } from "hono/cookie";
import { ObjectId } from "mongodb";
import { z } from "zod";
import { accounts, entries, entry, uid } from "../../packages/db";
import { active } from "../../packages/core/runner";
import { decrypt, encrypt, scopeOf } from "../../packages/core/security";

type Env = { Variables: { scope: string; role: string } };
const password = z.string().min(1).max(200);
const name = z.string().trim().min(1).max(60);
const credentialID = z.string().regex(/^[A-Za-z0-9_-]{1,1400}$/);
const proof = z.object({
  ticket: z.uuid(),
  response: z
    .object({ id: credentialID, type: z.literal("public-key") })
    .passthrough(),
});

// WebAuthn RP IDs span ports. A picker hint lets a returning browser narrow
// the list without exposing credential IDs to anyone who knows a username.
const hintAudience = "passkey-picker:" + process.env.ORIGIN;
export async function pickerHint(owner: ObjectId) {
  const expires = Date.now() + 30 * 86_400_000;
  return encrypt(JSON.stringify({ owner, expires }), hintAudience);
}

async function hintedOwner(hint: unknown) {
  if (typeof hint !== "string" || hint.length > 1024) return;
  try {
    const { owner, expires } = JSON.parse(await decrypt(hint, hintAudience));
    if (expires > Date.now() && ObjectId.isValid(owner))
      return new ObjectId(owner);
  } catch {
    // A changed installation or master key falls back to discoverable login.
  }
}

export async function signedIn(
  c: Context<Env>,
  scope: string,
  epoch: number,
  owner: ObjectId,
  method = "passkey",
) {
  const sid = uid(),
    expires = Date.now() + 43200000;
  await entries.insertOne(
    entry(scope, "login-session", sid, {
      method,
      epoch,
      expires,
      agent: (c.req.header("user-agent") ?? "").slice(0, 128),
    }),
  );
  await entries.deleteMany({
    scope,
    kind: "login-session",
    "data.expires": { $lt: Date.now() - 30 * 86400000 },
  });
  setCookie(
    c,
    "relay",
    await encrypt(JSON.stringify({ scope, epoch, expires, sid }), "session"),
    {
      httpOnly: true,
      secure: process.env.ORIGIN!.startsWith("https:"),
      sameSite: "Strict",
      path: "/",
      maxAge: 43200,
    },
  );
  return c.json({ ok: true, passkeyHint: await pickerHint(owner) });
}

export function passkeys(origin: string, redis: Bun.RedisClient) {
  const app = new Hono<Env>();
  const rpID = new URL(origin).hostname;
  // The unique (scope, kind, key) index prevents another account claiming an existing credential.
  const scope = "webauthn:" + rpID;
  const kind = "passkey";
  const mine = (owner: ObjectId) => ({
    scope,
    kind,
    "data.owner": owner.toHexString(),
  });
  const expected = {
    expectedOrigin: origin,
    expectedRPID: rpID,
    requireUserVerification: true,
  };
  const enrollment = (user: Awaited<ReturnType<typeof active>>) =>
    "register:" + user._id + ":" + user.epoch;
  async function issue<T extends { challenge: string }>(
    purpose: string,
    options: T,
    ttl: number,
    owner?: ObjectId,
  ) {
    const ticket = uid();
    await redis.set(
      [scope, purpose, ticket].join(":"),
      JSON.stringify({ challenge: options.challenge, owner }),
      "EX",
      ttl,
    );
    return { ticket, options };
  }
  async function consume(
    purpose: string,
    ticket: string,
  ): Promise<{ challenge: string; owner?: string } | null> {
    const stored = (await redis.send("GETDEL", [
      [scope, purpose, ticket].join(":"),
    ])) as string | null;
    if (!stored) return null;
    // Tickets issued immediately before an upgrade contain only the challenge.
    return stored.startsWith("{") ? JSON.parse(stored) : { challenge: stored };
  }

  app.post("/login/passkey/options", async (c) => {
    const body = await c.req.json<{ hint?: unknown }>().catch(() => null);
    const owner = await hintedOwner(body?.hint);
    const keys = owner
      ? await entries.find(mine(owner)).project({ key: 1 }).toArray()
      : [];
    const options = await generateAuthenticationOptions({
      rpID,
      userVerification: "required",
      allowCredentials: keys.map(({ key }) => ({ id: key })),
    });
    return c.json(
      await issue("login", options, 600, keys.length ? owner : undefined),
    );
  });
  app.post("/login/passkey", async (c) => {
    const { ticket, response } = proof.parse(await c.req.json());
    const pending = await consume("login", ticket);
    if (!pending) return c.body(null, 401);
    const record = await entries.findOne({ scope, kind, key: response.id });
    if (!record) return c.body(null, 401);
    const { owner, publicKey, counter } = record.data;
    const assertion = response as unknown as AuthenticationResponseJSON;
    // A named credential can omit userHandle only on an account-bound ticket.
    const handle = assertion.response?.userHandle;
    if (pending.owner && pending.owner !== owner) return c.body(null, 401);
    if (
      handle == null
        ? !pending.owner
        : handle !== Buffer.from(owner).toString("base64url")
    )
      return c.body(null, 401);
    const result = await verifyAuthenticationResponse({
      ...expected,
      expectedChallenge: pending.challenge,
      response: assertion,
      credential: {
        id: record.key,
        publicKey: new Uint8Array(Buffer.from(publicKey, "base64url")),
        counter,
      },
    }).catch(() => null);
    if (!result?.verified) return c.body(null, 401);
    const account = await accounts.findOne({
      _id: new ObjectId(owner),
      active: true,
    });
    if (!account) return c.body(null, 401);
    const { newCounter, credentialBackedUp } = result.authenticationInfo;
    const updated = await entries.updateOne(
      { _id: record._id, "data.counter": counter },
      {
        $set: {
          "data.counter": newCounter,
          "data.backedUp": credentialBackedUp,
          "data.lastUsed": new Date(),
        },
      },
    );
    if (!updated.matchedCount) return c.body(null, 401);
    return signedIn(
      c,
      scopeOf({ workspace: account.workspace, login: account.login }),
      account.epoch,
      account._id,
    );
  });

  app.get("/passkeys", async (c) => {
    const user = await active(c.get("scope"));
    const rows = await entries
      .find(mine(user._id))
      .sort({ created: -1 })
      .toArray();
    return c.json(
      rows.map(({ _id, created, data }) => ({
        id: _id.toHexString(),
        name: data.name,
        aaguid: data.aaguid,
        provider: passkeyProvider(data.aaguid),
        created,
        lastUsed: data.lastUsed,
        backedUp: data.backedUp,
        multiDevice: data.multiDevice,
      })),
    );
  });
  app.post("/passkeys/options", async (c) => {
    const user = await active(c.get("scope"));
    const body = z.strictObject({ password }).parse(await c.req.json());
    if (!(await Bun.password.verify(body.password, user.hash)))
      return c.body(null, 403);
    const existing = await entries
      .find(mine(user._id))
      .project({ key: 1 })
      .toArray();
    const options = await generateRegistrationOptions({
      rpID,
      rpName: "Relay",
      userID: new Uint8Array(Buffer.from(user._id.toHexString())),
      userName: user.login,
      userDisplayName: "Relay · " + user.login,
      authenticatorSelection: {
        residentKey: "required",
        userVerification: "required",
      },
      excludeCredentials: existing.map((row) => ({ id: row.key })),
    });
    return c.json(await issue(enrollment(user), options, 180));
  });
  app.post("/passkeys", async (c) => {
    const user = await active(c.get("scope"));
    const {
      ticket,
      response,
      name: label,
    } = proof.extend({ name }).parse(await c.req.json());
    const pending = await consume(enrollment(user), ticket);
    if (!pending) return c.body(null, 400);
    const result = await verifyRegistrationResponse({
      ...expected,
      expectedChallenge: pending.challenge,
      response: response as unknown as RegistrationResponseJSON,
    }).catch(() => null);
    if (!result?.verified) return c.body(null, 400);
    const { aaguid, credential, credentialBackedUp, credentialDeviceType } =
      result.registrationInfo;
    if (credential.id !== response.id) return c.body(null, 400);
    await entries.insertOne(
      entry(scope, kind, credential.id, {
        owner: user._id.toHexString(),
        name: label,
        aaguid,
        publicKey: Buffer.from(credential.publicKey).toString("base64url"),
        counter: credential.counter,
        backedUp: credentialBackedUp,
        multiDevice: credentialDeviceType === "multiDevice",
      }),
    );
    return c.json({ ok: true, passkeyHint: await pickerHint(user._id) });
  });
  app.patch("/passkeys/:id", async (c) => {
    const user = await active(c.get("scope"));
    const body = z.strictObject({ name }).parse(await c.req.json());
    const result = await entries.updateOne(
      { ...mine(user._id), _id: new ObjectId(c.req.param("id")) },
      { $set: { "data.name": body.name } },
    );
    return result.matchedCount ? c.json({ ok: true }) : c.body(null, 404);
  });
  app.delete("/passkeys/:id", async (c) => {
    const user = await active(c.get("scope"));
    const body = z.strictObject({ password }).parse(await c.req.json());
    if (!(await Bun.password.verify(body.password, user.hash)))
      return c.body(null, 403);
    const result = await entries.deleteOne({
      ...mine(user._id),
      _id: new ObjectId(c.req.param("id")),
    });
    return result.deletedCount ? c.json({ ok: true }) : c.body(null, 404);
  });
  return app;
}
