import { expect, test } from "bun:test";
import { profile } from "../../packages/core/contracts";
import {
  localEmbeddings,
  hostReport,
} from "../../packages/core/local-providers";
import {
  lookupReference,
  referenceInput,
  referencePages,
} from "../../packages/core/routeros-reference";
import { generationSettings } from "../../packages/core/runner";

test("LM Studio compatibility follows the profile, never the address or display name", () => {
  const local = {
    ...profile.parse({
      name: "My gateway",
      runtime: "lmstudio",
      url: "http://localhost:1234/v1",
      adapter: "responses",
      model: "meta/muse-glimmer-1.5",
      tools: true,
    }),
    key: "local",
    revision: "one",
  };
  for (const url of [
    local.url,
    "http://[::1]:9072/api/",
    "http://models:3456/proxy/v2",
    "https://gateway.example/team",
  ]) {
    expect(
      generationSettings({ ...local, url }, 4096, false).providerOptions,
    ).toEqual({ openai: { store: false } });
    expect(
      generationSettings(
        { ...local, url, name: "LM Studio", runtime: undefined },
        4096,
        false,
      ).providerOptions,
    ).toBeUndefined();
  }
  expect(
    localEmbeddings({ ...local, url: "http://localhost:9393/other/path" }),
  ).toBe(true);
  expect(
    localEmbeddings({ ...local, url: "https://remote.example/models" }),
  ).toBe(false);
});

test("host discovery accepts arbitrary listening ports and keeps old reports compatible", () => {
  const report = { programs: ["lmstudio"], codex: "missing" };
  expect(hostReport.parse(report).lmStudioPort).toBeUndefined();
  expect(
    hostReport.parse({ ...report, lmStudioPort: 48972 }).lmStudioPort,
  ).toBe(48972);
  for (const port of [0, 1.5, 65536, "8123/path"])
    expect(
      hostReport.safeParse({ ...report, lmStudioPort: port }).success,
    ).toBe(false);
});

const id = "rosetta:92bc5a6ef743ae97:20701";
test("reference queries cannot select arbitrary nodes, argument values or credentials", () => {
  const known = new Set([id]);
  expect(referenceInput("/system resource", known)).toEqual({
    query: "/system resource",
    limit: 30,
  });
  expect(
    referenceInput(" /test/read  recent, visible، grouped ", known),
  ).toEqual({ query: "/test/read recent visible grouped", limit: 30 });
  expect(referenceInput(id, known)).toEqual({ node: id, limit: 30 });
  for (const q of [
    id + "1",
    "address=10.10.10.1",
    "password hunter2",
    "/test/read recent,password=hidden",
    "192.0.2.10",
    "x".repeat(161),
    "print; reboot",
  ])
    expect(referenceInput(q, known)).toBeNull();
});

test("bound both Rosetta searches and page expansion and keep only manual links", () => {
  const page = {
    id,
    title: "WireGuard",
    url: "https://manual.mikrotik.com/docs/wireguard/",
    excerpt: "PrivateKey = sample\n" + "x".repeat(4100),
  };
  const matches = Array(8).fill(page);
  const hits = referencePages({ matches });
  expect(hits).toHaveLength(4);
  expect(hits[0].excerpt).toHaveLength(360);
  expect(hits[0].url).toBe(page.url);
  const pages = referencePages({
    focus: { ...page, url: "https://manual.mikrotik.com.bad.example/" },
    links: [{ ...page, url: null }, ...matches],
  });
  expect(pages).toHaveLength(4);
  expect(pages[0].excerpt).toHaveLength(3500);
  expect(pages[0].excerpt).not.toContain("sample");
  expect(pages[0].url).toBeUndefined();
  expect(pages[1].url).toBeUndefined();
  expect(referencePages({ matches: [] })).toEqual([]);
  expect(() => referencePages({ matches: [{ id: "fake" }] })).toThrow();
});

test("rank relevant manual passages and examples above loosely related fields", () => {
  const unrelated = {
    id,
    title: "/alpha/settings · enabled",
    kind: "field",
    excerpt: "Enabled by default",
  };
  const page = {
    ...unrelated,
    kind: "section",
    title: "Console · Work safely",
    excerpt: "If session protection is enabled, changes can be undone.",
  };
  const example = {
    ...page,
    title: "Manual · Query",
    excerpt: "/alpha/beta/show filter enabled",
  };
  const matches = [...Array(10).fill(unrelated), page, example];
  expect(referencePages({ matches }, "session protection")[0].title).toBe(
    page.title,
  );
  expect(referencePages({ matches }, "/alpha/beta/show enabled")[0].title).toBe(
    example.title,
  );
  expect(referencePages({ matches }, "enabled")).toHaveLength(4);
});

test("command options come only from the selected graph node's immediate children", () => {
  const focus = { id, kind: "command", title: "/alpha/beta/show", excerpt: "" };
  const links = [
    { ...focus, title: focus.title + "/new-option" },
    { ...focus, title: focus.title + "/nested/child" },
    { ...focus, title: focus.title + "/x=unsafe" },
    { ...focus, title: focus.title + "/other", kind: "field" },
    { ...focus, title: "/alpha/beta/remove/other" },
  ];
  expect(referencePages({ focus, links })[0].options).toEqual(["new-option"]);
  expect(referencePages({ focus, links: [] })[0].options).toBeUndefined();
});

test("qualified searches retain examples and expand only a matching command", async () => {
  const title = "/sample/items/read";
  const request = referenceInput("/sample items read matching", new Set())!;
  const command = { id, kind: "command", title, excerpt: "" };
  const example = {
    id: id + "1",
    kind: "section",
    title: "Manual",
    excerpt: title + " matching",
  };
  const seen: string[] = [];
  const pages = await lookupReference(
    request,
    new AbortController().signal,
    async (args) => {
      seen.push(args.query ?? args.node!);
      if (args.query === request.query) return { matches: [example] };
      if (args.query === title) return { matches: [command] };
      return {
        focus: command,
        links: [{ ...command, id: id + "2", title: title + "/matching" }],
      };
    },
  );
  expect(seen).toEqual([request.query!, title, id]);
  expect(pages[0].options).toEqual(["matching"]);
  expect(pages[1].excerpt).toBe(example.excerpt);
  const stopped = new AbortController();
  stopped.abort();
  await expect(
    lookupReference(request, stopped.signal, async () => {
      seen.push("unexpected");
    }),
  ).rejects.toThrow();
  expect(seen).toHaveLength(3);
});

test("filter examples survive unrelated fields without changing their source", async () => {
  const request = referenceInput("/test/items/display recent", new Set())!;
  const related = {
    id,
    kind: "section",
    title: "Other menu",
    url: "https://manual.mikrotik.com/docs/other/",
    excerpt: "/other/items/display matching recent",
  };
  const page = {
    ...related,
    title: "Test",
    excerpt: "/test/items/display verbose",
  };
  const matches = [
    { ...page, title: "Unrelated", excerpt: "test items display recent" },
    ...Array(5).fill(page),
    related,
  ];
  const pages = await lookupReference(
    request,
    new AbortController().signal,
    async (args) => {
      if (args.query !== request.query) throw Error("No expansion");
      return { matches };
    },
  );
  expect(pages.find((p) => p.title === related.title)?.url).toBe(related.url);
  expect(pages.some((p) => p.title === "Unrelated")).toBe(false);
});

test("a verbose filter uses graph options to narrow an example search", async () => {
  const title = "/sample/items/read";
  const request = referenceInput(
    title + " matching new items only",
    new Set(),
  )!;
  const command = { id, kind: "command", title, excerpt: "" };
  const option = { ...command, id: id + "1", title: title + "/matching" };
  const example = {
    id: id + "2",
    kind: "section",
    title: "Manual",
    excerpt: title + " matching new",
  };
  const calls: string[] = [];
  const pages = await lookupReference(
    request,
    new AbortController().signal,
    async (args) => {
      calls.push(args.query ?? args.node!);
      if (args.query === title) return { matches: [command] };
      if (args.node === id) return { focus: command, links: [option] };
      return { matches: args.query === example.excerpt ? [example] : [] };
    },
  );
  expect(calls).toEqual([request.query!, title, id, example.excerpt]);
  expect(pages.map((p) => p.title)).toEqual([title, example.title]);
  expect(pages[0].options).toEqual(["matching"]);
});
