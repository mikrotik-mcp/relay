import { test, expect, spyOn } from "bun:test";
import {
  accounts,
  entries,
  entry,
  events,
  turns,
  uid,
} from "../../packages/db";
import * as security from "../../packages/core/security";
import { turn } from "../../packages/core/contracts";
import { start } from "../../packages/core/runner";
import { stats } from "../fixture";

test("mentions keep equal aliases on separate MCP sessions, reject stale or unapproved reads and never propose", async () => {
  const workspace = uid(),
    login = uid(),
    scope = workspace + "/" + login,
    chat = uid();
  const connection = security.connection;
  const second = await connection(scope, "lab");
  const lookup = spyOn(security, "connection").mockImplementation(
    async (s, k) =>
      k === "second"
        ? {
            ...second,
            name: "Second MCP",
            url: second.url.replace("/core", "/full"),
          }
        : connection(s, k),
  );
  const group = {
    mcp: "lab",
    revision: "demo1",
    devices: ["lab-edge"],
    tools: ["get_system_resources"],
  };
  const config = {
    key: uid(),
    provider: "demo",
    input: "compare",
    mentions: [group, { ...group, mcp: "second" }],
  };
  try {
    await accounts.insertOne({
      workspace,
      login,
      role: "operator",
      active: true,
      hash: "!",
      epoch: 0,
    });
    await entries.insertOne(entry(scope, "chat", chat, { title: "Mentions" }));
    const writes = stats.writes;
    for (const invalid of [
      { change: true },
      { devices: ["lab-west"] },
      { mentions: [group, group] },
      { mentions: [{ ...group, devices: ["unknown"] }] },
      { mentions: [{ ...group, revision: "old" }] },
    ]) {
      await expect(
        start(scope, chat, turn.parse({ ...config, ...invalid })),
      ).rejects.toThrow();
    }
    expect(() =>
      turn.parse({
        ...config,
        mentions: [{ ...group, tools: ["set_system_identity"] }],
      }),
    ).toThrow();
    const withSkill = turn.parse({ ...config, skill: "vitals" });
    await expect(start(scope, chat, withSkill)).rejects.toThrow(
      "unavailable skill",
    );
    await entries.insertOne(entry(scope, "skill", "vitals", { enabled: true }));
    await expect(
      start(scope, chat, { ...withSkill, change: true }),
    ).rejects.toThrow();
    const key = await start(scope, chat, withSkill);
    for (let i = 0; i < 80; i++) {
      if ((await turns.findOne({ scope, key }))?.status !== "running") break;
      await Bun.sleep(100);
    }
    expect((await turns.findOne({ scope, key }))?.status).toBe("done");
    expect((await turns.findOne({ scope, key }))?.config.skill.id).toBe(
      "vitals",
    );
    const observations = await events
      .find({ scope, run: key, "data.type": "evidence" })
      .sort({ seq: 1 })
      .toArray();
    expect(
      observations.map((x) => [x.data.mcp, x.data.device, x.data.source]),
    ).toEqual([
      ["lab", "lab-edge", "Lab MCP"],
      ["second", "lab-edge", "Second MCP"],
    ]);
    expect(new Set(observations.map((x) => x.data.modelCall)).size).toBe(2);
    expect(stats.writes).toBe(writes);
  } finally {
    lookup.mockRestore();
    await accounts.deleteMany({ workspace });
    await Promise.all([
      entries.deleteMany({ scope }),
      events.deleteMany({ scope }),
      turns.deleteMany({ scope }),
    ]);
  }
}, 15000);
