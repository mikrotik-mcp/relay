import { test, expect } from "bun:test";
import { synthesize } from "../../apps/api/speech";
import { neonModel, speechModel, neonVoice } from "../../packages/core/live";
import { connection, encrypt } from "../../packages/core/security";
import { entries, save, turns, uid } from "../../packages/db";

test("voice synthesis refuses unrelated turns, changed providers and unpriced capped usage before contacting Sotoon", async () => {
  const workspace = uid(),
    scope = workspace + "/" + uid(),
    run = uid(),
    key = uid();
  const invoke = (owner = scope) =>
    synthesize(owner, { run, text: "سلام" }, AbortSignal.timeout(3000));
  const provider = {
    name: "Sotoon",
    tools: true,
    adapter: "openai",
    model: neonModel,
    url: "https://gateway.example.com/v1",
    secret: await encrypt("fixture", scope + key),
  };
  const catalog = { revision: "v1", models: [neonModel, speechModel] };

  const { PROVIDER_URLS, SOTOON_URL } = process.env;
  try {
    await save(scope, "profile", key, { ...provider, revision: "v1" });
    await save(scope, "discovery", key, catalog);
    const read = async () => ({
      ...(await connection(scope, key)),
      discovery: catalog,
    });
    process.env.PROVIDER_URLS = provider.url;
    delete process.env.SOTOON_URL;
    expect(neonVoice(await read())).toBe(false);
    process.env.SOTOON_URL = provider.url + "/other";
    expect(neonVoice(await read())).toBe(false);
    process.env.SOTOON_URL = provider.url;
    process.env.PROVIDER_URLS = "";
    expect(neonVoice(await read())).toBe(false);
    process.env.PROVIDER_URLS = "https://example.org/v1," + provider.url;
    const saved = await read();
    expect(neonVoice(saved)).toBe(true);
    expect(neonVoice({ ...saved, tools: false })).toBe(false);
    expect(neonVoice({ ...saved, discovery: { models: [neonModel] } })).toBe(
      false,
    );
    await turns.insertOne({
      scope,
      key: run,
      chat: uid(),
      created: new Date(),
      parent: "",
      status: "done",
      input: "سلام",
      output: "سلام",
      config: {
        provider: key,
        model: neonModel,
        voice: false,
        revision: "old",
        voiceSession: uid(),
      },
    });
    expect((await invoke()).status).toBe(404);
    await turns.updateOne(
      { scope, key: run },
      { $set: { "config.voice": true } },
    );
    expect((await invoke(scope + "x")).status).toBe(404);
    expect((await invoke()).status).toBe(403);
    await save(workspace, "policy", "active", { cap: 5 });
    await turns.updateOne(
      { scope, key: run },
      { $set: { "config.revision": "v1" } },
    );
    expect((await invoke()).status).toBe(403);
    await expect(
      synthesize(
        scope,
        { run, text: "a".repeat(481) },
        AbortSignal.timeout(2000),
      ),
    ).rejects.toThrow();
    expect(await entries.countDocuments({ scope, kind: "usage" })).toBe(0);
  } finally {
    if (PROVIDER_URLS === undefined) delete process.env.PROVIDER_URLS;
    else process.env.PROVIDER_URLS = PROVIDER_URLS;
    if (SOTOON_URL === undefined) delete process.env.SOTOON_URL;
    else process.env.SOTOON_URL = SOTOON_URL;
    await turns.deleteMany({ scope });
    await entries.deleteMany({ scope: { $in: [scope, workspace] } });
  }
});
