import type { Mention, Profile } from "./contracts";

// A model-facing alias must identify exactly one (connection, router) pair.
export async function targetsFor(
  groups: Mention[],
  lookup: (key: string) => Promise<Profile>,
) {
  const targets: Array<
    Omit<Mention, "devices"> & { device: string; alias: string; source: string }
  > = [];
  let budget = 0;
  const seen = new Set<string>();
  for (const group of groups) {
    const { mcp, revision, devices, tools } = group;
    budget += devices.length * Math.max(1, tools.length);
    if (
      budget > 8 ||
      seen.has(mcp) ||
      new Set(devices).size !== devices.length ||
      new Set(tools).size !== tools.length
    )
      throw Error("mention limit");
    seen.add(mcp);
    const p = await lookup(mcp);
    if (p.adapter !== "mcp" || revision !== p.revision)
      throw Error("stale MCP");
    for (const device of devices) {
      if (!p.devices.includes(device)) throw Error("device");
      targets.push({
        mcp,
        revision,
        device,
        tools,
        source: p.name,
        alias: groups.length === 1 ? device : "router-" + (targets.length + 1),
      });
    }
  }
  const duplicates = new Set(
    targets
      .filter((x) =>
        targets.some((y) => y.mcp !== x.mcp && y.source === x.source),
      )
      .map((x) => x.source),
  );
  return targets.map((x) =>
    duplicates.has(x.source)
      ? { ...x, source: x.source + " · " + x.mcp.slice(0, 8) }
      : x,
  );
}
