import { test, expect } from "bun:test";
import { bindBoard, blueprint } from "../../packages/core/board-tools";
test("sharing strips names, ports, text and credentials, with deterministic rebinding", () => {
  const servers = ["a", "b"].map((key) => ({
    key,
    devices: ["private"],
    revision: "secret",
  }));
  const tiles = bindBoard("resources", servers);
  expect(tiles.length).toBe(4);
  const plan = blueprint([
    ...tiles,
    { ...tiles[0], port: "private" },
    { ...tiles[0], kind: "note", text: "private" },
  ]);
  expect(plan).toHaveLength(4);
  expect(JSON.stringify(plan)).not.toMatch(/secret|private/);
  expect(bindBoard(plan, servers)[3].mcp).toBe("b");
  expect(bindBoard(plan, servers.slice(1))).toEqual([]);
});
