import { z } from "zod";
import { alias, id, noteDraft, type Mention } from "./contracts";
import { active } from "./runner";
import { clean, connection, safeNote } from "./security";
import { openSession } from "./mcp";
import { get, turns } from "../db";

const target = { mcp: id, revision: id, device: alias };
const request = z.discriminatedUnion("action", [
  z.strictObject({ ...target, action: z.literal("review") }),
  z.strictObject({
    ...target,
    action: z.literal("save"),
    confirmed: z.literal(true),
    note: noteDraft,
    run: id.optional(),
    suggestion: z.boolean().default(false),
  }),
]);

export async function deviceMemory(scope: string, input: unknown) {
  const req = request.parse(input);
  const { mcp, revision, device } = req;
  async function allowed() {
    const user = await active(scope);
    if (
      user.role !== "admin" ||
      !(await get(user.workspace, "policy", "active"))?.data.memory
    )
      throw Error("denied");
    const profile = await connection(scope, mcp);
    if (
      profile.adapter !== "mcp" ||
      profile.revision !== revision ||
      !profile.devices.includes(device)
    )
      throw Error("scope");
    return profile;
  }
  const profile = await allowed();
  if (req.action === "save") {
    if (!safeNote(req.note.content) || (req.suggestion && !req.run))
      throw Error("invalid note");
    if (req.run) {
      const row = await turns.findOne({ scope, key: req.run, status: "done" });
      const groups: Mention[] =
        row?.config.mentions ??
        (row ? [{ ...row.config, revision: row.config.mcpRevision }] : []);
      if (
        !row ||
        (req.suggestion && !row.config.memoryDraft) ||
        (row.config.devices.length > 0 &&
          !groups.some(
            (g) =>
              g.mcp === mcp &&
              (!g.revision || g.revision === revision) &&
              g.devices.includes(device),
          ))
      )
        throw Error("scope");
    }
  }
  const client = await openSession(profile, AbortSignal.timeout(30000));
  try {
    const bound = z.object({
      entityName: z.literal(device),
      scope: z.literal("device"),
    });
    bound.parse(await client.memory("memory_get_scope", device));
    const note = bound.extend({
      id: z.number().int().positive(),
      status: z.literal("active"),
      kind: z.string().max(40),
      content: z.string().max(8000),
      createdAt: z.number().int().nonnegative(),
    });
    await allowed();
    if (req.action === "review") {
      const page = z.object({ items: z.array(note).max(10) }).parse(
        await client.memory("memory_review", device, {
          scope: "device",
          state: "active",
          limit: 10,
        }),
      );
      return {
        items: page.items.map(({ id, kind, content, createdAt }) => ({
          id,
          kind: clean(kind),
          content: clean(content),
          createdAt,
        })),
      };
    }
    const saved = note
      .extend({
        retired: z.array(z.unknown()).default([]),
        possibleConflicts: z.array(z.unknown()).default([]),
      })
      .parse(
        await client.memory("memory_remember", device, {
          ...req.note,
          source: req.run
            ? "Relay " + (req.suggestion ? "suggestion " : "answer ") + req.run
            : "Relay user note",
        }),
      );
    if (saved.content !== req.note.content || saved.kind !== req.note.kind)
      throw Error("unconfirmed");
    const receipt = {
      id: saved.id,
      mcp,
      revision,
      device,
      suggestion: req.suggestion,
      retired: saved.retired.length,
      conflicts: saved.possibleConflicts.length,
    };
    if (req.run)
      await turns.updateOne(
        { scope, key: req.run },
        { $addToSet: { "config.memoryReceipts": receipt } },
      );
    return receipt;
  } finally {
    await client.close();
  }
}
