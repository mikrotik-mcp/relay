import { z } from "zod";
import { alias, id, label } from "./contracts";
import { active } from "./runner";
import { clean, connection } from "./security";
import { openSession } from "./mcp";
import { entries, entry, get, uid } from "../db";

export async function incidents(scope: string, input: unknown) {
  const { mcp, device, query } = z
    .strictObject({ mcp: id, device: alias, query: label.transform(clean) })
    .parse(input);
  const profile = await connection(scope, mcp);
  async function allowed() {
    const user = await active(scope);
    if (
      user.role !== "admin" ||
      !(await get(user.workspace, "policy", "active"))?.data.memory ||
      !profile.devices.includes(device) ||
      (await connection(scope, mcp)).revision !== profile.revision
    )
      throw Error("denied");
  }
  await allowed();
  const client = await openSession(profile, AbortSignal.timeout(30000));
  try {
    const read = async (
      name: "memory_find_similar_incidents" | "memory_get_evidence",
      args: object,
    ) => {
      await allowed();
      const r = await client.operation(
        name,
        device,
        { ...args },
        "Historical incident review",
      );
      return r.structured ?? JSON.parse(r.text);
    };
    const { cases } = z
      .object({
        cases: z
          .array(
            z.object({ match: id, errors: z.number().int().nonnegative() }),
          )
          .max(4),
      })
      .parse(
        await read("memory_find_similar_incidents", {
          entityName: device,
          query,
          limit: 4,
          includeShared: false,
        }),
      );
    const history = [];
    for (const item of cases) {
      const { action } = z
        .object({
          action: z.object({
            id: z.literal(item.match),
            device: z.literal(device),
            tool: id,
            ts: z.iso.datetime(),
            outcome: z.enum(["ok", "error"]),
          }),
        })
        .parse(await read("memory_get_evidence", { call_id: item.match }));
      history.push({ ...action, errors: item.errors });
    }
    await entries.insertOne(
      entry(scope, "audit", uid(), {
        tool: "memory_find_similar_incidents",
        device,
        mcp,
        calls: history.map((x) => x.id),
      }),
    );
    return history;
  } finally {
    await client.close();
  }
}
