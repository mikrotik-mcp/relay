import { lazy, memo, Suspense } from "react";
import {
  KeyRound,
  LockKeyhole,
  RadioTower,
  Router,
  ShieldCheck,
} from "lucide-react";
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
import { FieldCheckbox } from "@/components/ui/field-checkbox";
import { Elapsed } from "./elapsed";
import { durationTokens, parseDuration, durationContext } from "./duration";

const Formula = lazy(() => import("./formula"));

function rowIcon(column: string, value: string) {
  if (/^(router|device|روتر|دستگاه)$/i.test(column)) return "router";
  if (/^wireguard$/i.test(value)) return "wireguard";
  if (/^ppp(oe)?$/i.test(value)) return "ppp";
  if (/^ipsec$/i.test(value)) return "ipsec";
  if (/^vpn$/i.test(column)) return "vpn";
}

const rowIcons = {
  router: Router,
  wireguard: KeyRound,
  ppp: RadioTower,
  ipsec: LockKeyhole,
  vpn: ShieldCheck,
};

// Decorate only plain values. Preserve links, code, math and duration controls.
function tableValue(value: string) {
  const percent = /^(\d{1,3}(?:[.٫]\d+)?[%٪])(?=\s|$)/.exec(
    value.replace(/[۰-۹]/g, (digit) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit))),
  )?.[1];
  if (percent) {
    const level = Number(percent.slice(0, -1).replace("٫", "."));
    if (level <= 100)
      return (
        <>
          <span className="reply-percent">
            {value.slice(0, percent.length)}
            <span aria-hidden="true">
              <i style={{ width: level + "%" }} />
            </span>
          </span>
          {value.slice(percent.length)}
        </>
      );
  }
  const number = /^[\d۰-۹]+(?=\s+\p{L}|$)/u.exec(value)?.[0];
  return number ? (
    <>
      <strong className="reply-number">{number}</strong>
      {value.slice(number.length)}
    </>
  ) : (
    value
  );
}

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
          cell.data = {
            hProperties: {
              "data-column": title,
              "data-symbol": i === 0 ? rowIcon(title.trim(), value) : undefined,
            },
          };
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
  input: ({ checked }) => <FieldCheckbox checked={!!checked} disabled />,
  p: ({ children }) => <p dir="auto">{children}</p>,
  li: ({ children, className }) => (
    <li dir="auto" className={className}>
      <div className="reply-row">
        <div>{children}</div>
      </div>
    </li>
  ),
  td: ({ node, children, ...props }) => {
    const Icon =
      rowIcons[node?.properties["data-symbol"] as keyof typeof rowIcons];
    return (
      <td {...props}>
        <bdi>
          {Icon && <Icon aria-hidden="true" size={16} />}
          {typeof children === "string" ? tableValue(children) : children}
        </bdi>
      </td>
    );
  },
  th: ({ children }) => (
    <th scope="col">
      <bdi>{children}</bdi>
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
