import { test, expect } from "bun:test";
import { evaluateReply, supportedTools } from "../../packages/core/learning";
test("phrase checks ignore digit form, suggestions include only supported reads", () => {
  expect(evaluateReply("۱۲ Mbps", "12|mbps|wan").missing).toEqual(["wan"]);
  expect(supportedTools(["apply_plan", "list_routes", "list_routes"])).toEqual([
    "list_routes",
  ]);
});
