import { test, expect, spyOn } from "bun:test";
import {
  accounts,
  entry,
  entries,
  turns,
  events,
  uid,
} from "../../packages/db";
import { turn } from "../../packages/core/contracts";
import { start } from "../../packages/core/runner";
import * as security from "../../packages/core/security";
import { stats } from "../fixture";

test("personal skills are account scoped and sent as a user instruction only for the selected read", async () => {
  const workspace = uid(),
    login = uid(),
    scope = workspace + "/" + login,
    other = workspace + "/" + uid(),
    chat = uid(),
    id = "custom-" + uid();
  const definition = {
    name: "My check",
    instruction: "Use exactly one table of readings.",
    tools: ["get_system_resources"],
  };
  const data = { enabled: true, version: 2, definition };
  const input = turn.parse({
    key: uid(),
    input: "Check memory",
    skill: id,
    provider: "demo",
    mcp: "lab",
    devices: ["lab-edge"],
  });
  const transport = security.transport;
  let roles: string[] = [];
  const mock = spyOn(security, "transport").mockImplementation((profile) => {
    const send = transport(profile);
    if (profile.key !== "demo") return send;
    return Object.assign(
      async (url: RequestInfo | URL, init?: RequestInit) => {
        const { messages } = JSON.parse(String(init?.body)) as {
          messages: { role: string; content: unknown }[];
        };
        roles.push(
          ...messages
            .filter((m) =>
              JSON.stringify(m.content).includes(definition.instruction),
            )
            .map((m) => m.role),
        );
        return send(url, init);
      },
      { preconnect: fetch.preconnect },
    );
  });
  try {
    await accounts.insertOne({
      workspace,
      login,
      role: "operator",
      active: true,
      hash: "!",
      epoch: 0,
    });
    await entries.insertMany([
      entry(scope, "chat", chat, { title: "Personal" }),
      entry(other, "skill", id, data),
    ]);
    await expect(start(scope, chat, input)).rejects.toThrow(
      "unavailable skill",
    );
    await entries.insertOne(
      entry(scope, "skill", id, { ...data, enabled: false }),
    );
    await expect(start(scope, chat, input)).rejects.toThrow(
      "unavailable skill",
    );
    await entries.updateOne(
      { scope, kind: "skill", key: id },
      { $set: { "data.enabled": true } },
    );
    await expect(
      start(scope, chat, { ...input, change: true }),
    ).rejects.toThrow("unavailable skill");
    const writes = stats.writes;
    const key = await start(scope, chat, input);
    for (let i = 0; i < 80; i++) {
      if ((await turns.findOne({ scope, key }))?.status !== "running") break;
      await Bun.sleep(100);
    }
    const row = await turns.findOne({ scope, key });
    expect(row?.status).toBe("done");
    expect(row?.config.skill).toMatchObject({
      ...definition,
      id,
      version: 2,
      group: "custom",
    });
    expect(row?.input).toBe(input.input);
    expect(roles).toEqual(["user"]);
    expect(stats.writes).toBe(writes);
  } finally {
    mock.mockRestore();
    await Promise.all([
      accounts.deleteMany({ workspace }),
      entries.deleteMany({ scope: { $in: [scope, other] } }),
      turns.deleteMany({ scope }),
      events.deleteMany({ scope }),
    ]);
  }
}, 15000);
