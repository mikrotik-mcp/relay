import { expect, test } from "bun:test";
import { pendingFrame, presentReply } from "../../packages/core/reply";

const intro = "در حال بررسی مستندات هستم.";
const invoke = (query: string) => `<atem:invoke name="memory_knowledge">
<atem:parameter name="query">${query}</atem:parameter>
</atem:invoke>`;
const call = (
  query: string,
) => `<|start|>assistant to=memory_knowledge<|message|><atem:function_calls>
${invoke(query)}
</atem:function_calls>`;

test("legacy tool text is not an answer or evidence", () => {
  const text =
    intro +
    "\n\n" +
    call("routing mark") +
    call("FastTrack") +
    call("routing mark");
  expect(presentReply(text)).toEqual({
    output: intro,
    interrupted: true,
    suggestedQueries: ["routing mark", "FastTrack"],
  });
  expect(
    presentReply(call("[x](https://example.test)")).suggestedQueries,
  ).toEqual([]);
  expect(presentReply(call("x").repeat(2)).output).toBe("");
  expect(
    presentReply(
      Array.from({ length: 10 }, (_, i) => call("term " + i)).join(""),
    ).suggestedQueries,
  ).toHaveLength(8);
});

test("hold split markers and preserve legitimate prose after a frame", () => {
  const tag = call("test");
  for (let n = 1; n <= tag.length; n++)
    expect(pendingFrame(intro + tag.slice(0, n))).toBe(true);
  expect(presentReply(tag + "<|end|>").interrupted).toBe(true);
  expect(presentReply(intro + "<|start|>assistant to=").output).toBe(intro);
  expect(pendingFrame("x < y")).toBe(false);
  expect(
    presentReply(intro + "<atem:function_calls>\n<atem:invoke").interrupted,
  ).toBe(true);
  expect(presentReply(tag + "\n**پاسخ**")).toEqual({ output: "**پاسخ**" });
  expect(presentReply(invoke("term") + "final")).toEqual({ output: "final" });
});

test("leave literal Markdown code examples and ordinary messages intact", () => {
  for (const output of [
    intro,
    "use `<atem:invoke>` here",
    "~~~xml\n" + call("example") + "\n~~~",
    "```\n" + call("example") + "\n```",
  ])
    expect(presentReply(output)).toEqual({ output });
});
