import { expect, test } from "bun:test";
import { skillFile, parseSkill } from "../../packages/core/skill-file";
test("skill import previews text only and rejects unsupported tool requests", () => {
  const file = skillFile(
    { name: "نام", instruction: "**test**", tools: ["list_routes"] },
    4,
  );
  expect(parseSkill(file).version).toBe("4");
  expect(parseSkill(file).name).toBe("نام");
  expect(() => parseSkill(file.replace("list_routes", "apply_plan"))).toThrow();
});
