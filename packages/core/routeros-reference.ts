import { decode } from "@toon-format/toon";
import { z } from "zod";
import type { Profile } from "./contracts";
import { toolCatalog, withMcpClient } from "./mcp-client";
import { clean } from "./security";

const cliPath = /\/[\w.-]+(?:\/[\w.-]+)+/;
const node = /^rosetta:[a-f0-9]{16}:\d{1,12}$/;
const hit = z.object({
  id: z.string().regex(node),
  kind: z
    .string()
    .regex(/^[\w-]{1,32}$/)
    .optional(),
  title: z.string(),
  excerpt: z.string(),
  url: z.string().nullish(),
});
const result = z.object({
  matches: z.array(hit).default([]),
  links: z.array(hit).default([]),
  focus: hit.nullish(),
});

export function referenceInput(query: string, known: Set<string>) {
  query = query.replace(/[ ,،]+/g, " ").trim();
  if (node.test(query))
    return known.has(query) ? { node: query, limit: 30 } : null;
  // Only short topic names and CLI paths may leave Relay. No argument values.
  if (
    !/^[\p{L}\p{M}\d /_.-]{2,160}$/u.test(query) ||
    /\b(?:password|private.key|secret|token|bearer|psk|api.key|authorization)\b|(?:\d+\.){3}\d+|[\w-]{36,}/i.test(
      query,
    )
  )
    return null;
  return { query, limit: 30 };
}

type Lookup = NonNullable<ReturnType<typeof referenceInput>>;
type Hit = z.infer<typeof hit>;

// The graph may rank isolated fields above the sections explaining their use.
function rank(query: string, matches: Hit[]) {
  const lower = query.toLowerCase();
  const terms = [...new Set(lower.match(/[\p{L}\d]+/gu))];
  const path = lower.match(cliPath)?.[0];
  const suffix = path && lower.slice(path.length).trim();
  const score = ({ title, excerpt, kind }: Hit) => {
    const heading = title.toLowerCase();
    const body = excerpt.toLowerCase();
    const words = new Set((heading + " " + body).match(/[\p{L}\d]+/gu));
    // A sibling menu may demonstrate the filter syntax. Keep it alongside
    // the exact command, labelled with its own path and source.
    const example =
      path &&
      suffix &&
      body
        .split("\n")
        .some(
          (line) =>
            line.includes("/" + path.split("/").at(-1) + " ") &&
            line.includes(" " + suffix),
        );
    return (
      (example ? 12 : 0) +
      (heading === lower || heading === path ? 50 : 0) +
      (path && body.includes(path) ? 10 : 0) +
      (heading.includes(lower) ? 5 : 0) +
      (kind === "callout" ? 5 : kind === "section" ? 3 : 0) +
      terms.filter((term) => words.has(term)).length * 4
    );
  };
  return matches
    .map((page) => ({ page, score: score(page) }))
    .sort((a, b) => b.score - a.score)
    .map((x) => x.page);
}

export function referencePages(raw: unknown, query = "") {
  return selectPages(result.parse(raw), query);
}

function selectPages(
  { focus, matches, links }: z.infer<typeof result>,
  query = "",
) {
  const options =
    focus?.kind === "command"
      ? links
          .filter(
            (l) =>
              l.kind === "command" && l.title.startsWith(focus.title + "/"),
          )
          .map((l) => l.title.slice(focus.title.length + 1))
          .filter((v) => /^[\w.-]{1,60}$/.test(v))
          .slice(0, 30)
      : [];
  const selected = focus
    ? [focus, ...links.filter((l) => !!l.excerpt || !!l.url).slice(0, 3)]
    : (query ? rank(query, matches) : matches).slice(0, 4);
  return selected.map(({ id, title, excerpt, url, kind }) => ({
    id,
    kind,
    ...(id === focus?.id && options.length ? { options } : {}),
    title: clean(title).slice(0, 120),
    excerpt: clean(
      excerpt.replace(
        /\b(?:private[-_ ]?key|pre[-_ ]?shared[-_ ]?key|password)\s*=\s*\S+/gi,
        "[redacted]",
      ),
    ).slice(0, focus?.id === id ? 3500 : query ? 650 : 360),
    url:
      url &&
      /^https:\/\/(?:manual|help|wiki)\.mikrotik\.com\/[\w./%-]*$/.test(url)
        ? url
        : undefined,
  }));
}

// The reference library is independent of router inventory and private device notes.
export async function readReference(
  profile: Profile,
  args: Lookup,
  signal: AbortSignal,
) {
  const timeout = AbortSignal.any([signal, AbortSignal.timeout(18000)]);
  return withMcpClient(profile, timeout, async (client) => {
    const tools = await toolCatalog(client, timeout);
    const name = "memory_knowledge";
    if (!tools.has(name) && !tools.has("invoke_tool"))
      throw Error("unsupported");
    return lookupReference(args, timeout, async (request) => {
      const response = await client.callTool(
        tools.has(name)
          ? { name, arguments: request }
          : { name: "invoke_tool", arguments: { name, arguments: request } },
        undefined,
        { signal: timeout, timeout: 15000 },
      );
      if (response.isError) throw Error("unavailable");
      if (response.structuredContent) return response.structuredContent;
      const text = z
        .array(z.object({ type: z.string(), text: z.string().optional() }))
        .parse(response.content)
        .map((c) => (c.type === "text" ? c.text : ""))
        .join("\n")
        .replace(/\n+Tool call ID:[^]*$/, "")
        .trim();
      if (text.length > 64000) throw Error("size");
      return text.startsWith("{") ? JSON.parse(text) : decode(text);
    });
  });
}

export async function lookupReference(
  args: Lookup,
  signal: AbortSignal,
  fetch: (request: Lookup) => Promise<unknown>,
) {
  const fetchPages = async (request: Lookup) => {
    signal.throwIfAborted();
    return result.parse(await fetch(request));
  };
  const raw = await fetchPages(args);
  if ("node" in args) return selectPages(raw);
  // RouterOS accepts space-separated paths. Join only a prefix attested by
  // a returned manual example, never treat every trailing filter as a path.
  let query = args.query;
  if (query.startsWith("/") && query.includes(" ")) {
    const normalized = query.replaceAll(" ", "/");
    const paths = raw.matches.flatMap(
      ({ title, excerpt }) =>
        (title + " " + excerpt).match(new RegExp(cliPath, "g")) ?? [],
    );
    const prefix = paths
      .filter((p) => normalized.startsWith(p + "/") || p === normalized)
      .sort((a, b) => b.length - a.length)[0];
    if (prefix) query = prefix + query.slice(prefix.length);
  }
  const path = query.match(cliPath)?.[0];
  // A qualified search often returns examples but omits the command node.
  if (path && path !== query && !raw.matches.some((m) => m.title === path)) {
    const exact = await fetchPages({ query: path, limit: 4 }).catch(() => null);
    const command = exact?.matches.find(
      (m) => m.title === path && m.kind === "command",
    );
    if (command) raw.matches.unshift(command);
    if (exact && !raw.matches.some((m) => m.excerpt.includes(path))) {
      const menu = path.slice(0, path.lastIndexOf("/"));
      const related = exact.matches.filter(
        (m) => m.title.startsWith(menu + " · ") && m.url,
      );
      raw.matches.push(...related);
    }
  }
  if (!path || !query.startsWith(path)) return selectPages(raw, query);
  const menu = path.slice(0, path.lastIndexOf("/"));
  const verb = path.slice(path.lastIndexOf("/"));
  const command = raw.matches.find(
    (m) => m.title === path && m.kind === "command",
  );
  let confirmed;
  if (command) {
    const detail = await fetchPages({ node: command.id, limit: 30 }).catch(
      () => null,
    );
    if (detail?.focus?.id === command.id) {
      confirmed = selectPages(detail)[0];
      // Extra prose can bury examples in a keyword search. Retry just the
      // leading condition, retaining an option and its operand together.
      const terms = query
        .slice(path.length)
        .trim()
        .split(" ")
        .filter((t) => t.length > 1);
      const n = confirmed.options?.includes(terms[0]) ? 2 : 1;
      if (terms.length > n) {
        const short = [path, ...terms.slice(0, n)].join(" ");
        const focused = await fetchPages({ query: short, limit: 30 }).catch(
          () => null,
        );
        if (focused?.matches.some((m) => m.excerpt.includes(path))) {
          query = short;
          const ids = new Set(raw.matches.map((m) => m.id));
          raw.matches.push(...focused.matches.filter((m) => !ids.has(m.id)));
        }
      }
    }
  }
  raw.matches = raw.matches.filter(
    (m) =>
      m.title === path ||
      m.title.startsWith(path + " · ") ||
      m.title.startsWith(menu + " · ") ||
      m.excerpt.includes(path) ||
      m.excerpt.includes(verb + " "),
  );
  const pages = selectPages(raw, query);
  if (confirmed && pages[0]?.id === confirmed.id) pages[0] = confirmed;
  signal.throwIfAborted();
  return pages;
}
