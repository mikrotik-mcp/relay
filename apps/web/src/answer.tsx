import { lazy, memo, Suspense } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import remarkBreaks from "remark-breaks";
import {
  findAndReplace,
  type RegExpMatchObject,
} from "mdast-util-find-and-replace";
import type { Root, PhrasingContent } from "mdast";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Elapsed } from "./elapsed";
import { durationTokens, parseDuration, durationContext } from "./duration";

const Formula = lazy(() => import("./formula"));

function heading(items: PhrasingContent[]): string {
  return items
    .map((item) =>
      "value" in item
        ? item.value
        : "children" in item
          ? heading(item.children)
          : "",
    )
    .join("");
}

// Work on Markdown text nodes so source code, URLs and LaTeX keep their exact bytes.
function readings() {
  return (root: Root) => {
    for (const table of root.children) {
      if (table.type !== "table") continue;
      const [first, ...rows] = table.children;
      const headers = first.children.map((cell) => heading(cell.children));
      for (const row of rows)
        row.children.forEach((cell, i) => {
          const title = headers[i];
          if (!title) return;
          const value = heading(cell.children).trim();
          if (
            /uptime|duration|زمان کارکرد|زمان روشن بودن|مدت زمان|آپ‌تایم/i.test(
              title,
            ) &&
            parseDuration(value, true)
          ) {
            cell.children = [
              { type: "inlineCode", value, data: { hName: "time" } },
            ];
          }
          cell.data = { hProperties: { "data-column": title } };
        });
    }
    findAndReplace(
      root,
      [
        durationTokens,
        (raw: string, match: RegExpMatchObject) => {
          if (!parseDuration(raw, durationContext(match.input, match.index)))
            return false;
          return { type: "inlineCode", value: raw, data: { hName: "time" } };
        },
      ],
      { ignore: ["link", "linkReference"] },
    );
  };
}

const components: Components = {
  p: ({ children }) => <p dir="auto">{children}</p>,
  li: ({ children, className }) => (
    <li dir="auto" className={className}>
      <div className="reply-row">
        <div>{children}</div>
      </div>
    </li>
  ),
  td: ({ node: _node, children, ...props }) => (
    <td {...props} dir="auto">
      <bdi>{children}</bdi>
    </td>
  ),
  th: ({ children }) => (
    <th scope="col" dir="auto">
      {children}
    </th>
  ),
  time: ({ children }) => <Elapsed raw={String(children)} context />,
  pre: ({ node, children }) => {
    const code = node?.children[0];
    if (
      code?.type === "element" &&
      String(code.properties.className).includes("math-display")
    )
      return <>{children}</>;
    return (
      <ScrollArea axis="horizontal" dir="ltr">
        <pre>{children}</pre>
      </ScrollArea>
    );
  },
  table: ({ children }) => (
    <ScrollArea className="reply-table" axis="horizontal">
      <table>{children}</table>
    </ScrollArea>
  ),
  img: () => null,
  a: ({ children }) => <span>{children}</span>,
};

export const Answer = memo(function Answer({
  children,
  breaks = false,
}: {
  children: string;
  breaks?: boolean;
}) {
  return (
    <ReactMarkdown
      skipHtml
      remarkPlugins={
        breaks
          ? [remarkGfm, remarkMath, readings, remarkBreaks]
          : [remarkGfm, remarkMath, readings]
      }
      components={{
        ...components,
        code: ({ node, children: body, className }) => {
          const value = String(body);
          const offset = node?.position?.start.offset;
          if (
            className === "language-math math-inline" ||
            className === "language-math math-display"
          ) {
            const display =
              className.endsWith("display") ||
              (offset !== undefined && children.startsWith("$$", offset));
            if (!display && /^\d[\s\S]*\s$/.test(value))
              return "$" + value + "$";
            if (value.length > 4096) return <code>{value}</code>;
            return (
              <Suspense fallback={<code>{value}</code>}>
                <Formula tex={value} display={display} />
              </Suspense>
            );
          }
          if (!className && parseDuration(value))
            return <Elapsed raw={value} />;
          return <code className={className}>{body}</code>;
        },
      }}
    >
      {children}
    </ReactMarkdown>
  );
});
