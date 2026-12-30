import { AppIcon } from "./app-icon";
import { Popover } from "radix-ui";
import { useReadTitles } from "./metrics";
import { SegmentedControl } from "@/components/affect/segmented-control";
import { IconButton } from "@/components/affect/icon-button";
import { Tooltip } from "@/components/affect/tooltip";
import { Skeleton } from "@/components/affect/skeleton";
import { Spinner } from "@/components/affect/spinner";
import { Kbd } from "@/components/affect/kbd";
import {
  useLayoutEffect,
  useEffect,
  useRef,
  useState,
  type RefObject,
  type KeyboardEvent,
} from "react";
import {
  AtSign,
  ChevronDown,
  ChevronRight,
  Check,
  Layers,
  Router,
  Server,
  Wrench,
  X,
} from "lucide-react";
import { ScrollArea } from "@/components/ui/scroll-area";
import { api, useLang, type State } from "./ui";
import type { Mention } from "../../../packages/core/contracts";

type ServerProfile = State["profiles"][number];
type Tool = Mention["tools"][number];
type Catalog = Pick<Mention, "devices" | "tools" | "revision">;
export type MentionProps = {
  servers: ServerProfile[];
  current: string;
  device: string;
  groups: Mention[];
  update: (next: Mention[]) => void;
};
type Item = {
  server: ServerProfile;
  kind: "device" | "server" | "tool";
  label: string;
  tool?: Tool;
  active: boolean;
};
const icons = { device: Router, server: Server, tool: Wrench };
const terms: Partial<Record<Tool, string>> = {
  get_system_resources: "CPU RAM memory uptime حافظه پردازنده",
  monitor_interface_traffic: "rx tx traffic ترافیک",
  list_wireguard_peers: "vpn وایرگارد",
  analyze_ovpn_usage: "OpenVPN VPN traffic download upload حجم مصرف اوپن وی پی ان دانلود آپلود",
  list_routes: "ipv4 مسیریابی مسیر",
  list_ipv6_routes: "ipv6 مسیریابی مسیر",
  list_interfaces: "ports رابط پورت",
  get_system_health: "temperature دما سلامت",
};
export const readCount = (groups: Mention[]) =>
  groups.reduce(
    (n, g) => n + g.devices.length * Math.max(1, g.tools.length),
    0,
  );

function ToolStack({
  tools,
  label,
  remove,
}: {
  tools: Tool[];
  label: string;
  remove?: (tool: Tool) => void;
}) {
  const t = useLang();
  const titles = useReadTitles();
  const count = t(
    tools.length + " tools",
    tools.length.toLocaleString("fa") + " ابزار",
  );
  const title = count + " · " + label;
  return (
    <Popover.Root>
      <Popover.Trigger
        type="button"
        className="tool-stack"
        aria-label={title}
        dir={t("ltr", "rtl")}
      >
        <Layers />
        {count}
        <ChevronDown />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          className="tool-stack-panel"
          aria-label={title}
          dir={t("ltr", "rtl")}
          side={remove ? "top" : "bottom"}
          sideOffset={7}
          collisionPadding={10}
          hideWhenDetached
        >
          <div className="tool-stack-heading">
            <Layers />
            <strong>{count}</strong>
            <bdi>{label}</bdi>
            <Popover.Close aria-label={t("Close", "بستن")}>
              <X />
            </Popover.Close>
          </div>
          <ScrollArea>
            <ul>
              {tools.map((tool) => (
                <li key={tool}>
                  <div>
                    {titles[tool] ?? tool}
                    <code dir="ltr">{tool}</code>
                  </div>
                  {remove && (
                    <button
                      type="button"
                      aria-label={t("Remove ", "حذف ") + tool + " · " + label}
                      onClick={() => remove(tool)}
                    >
                      <X />
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </ScrollArea>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

export function MentionTags({
  groups,
  servers,
  update,
}: Pick<MentionProps, "groups" | "servers"> & {
  update?: MentionProps["update"];
}) {
  const t = useLang();
  if (!groups.length) return null;
  return (
    <ScrollArea className="mention-tags">
      <div className="mention-wrap">
        {groups.map((g) => {
          const profile = servers.find(
            (p) => p.key === g.mcp && p.revision === g.revision,
          );
          const label =
            profile?.name ?? t("Connection changed", "اتصال تغییر کرده");
          const replace = (next: Mention) =>
            update?.(
              groups
                .map((x) => (x === g ? next : x))
                .filter((x) => x.devices.length || x.tools.length),
            );
          return (
            <div
              key={g.mcp}
              className="mention-group"
              data-invalid={!profile || !g.devices.length}
            >
              <span className="mention-source">
                {profile ? <AppIcon server={profile} /> : <Server />}
                <bdi>{label}</bdi>
              </span>
              {(["devices", "tools"] as const).map((field) => {
                const remove = (name: string) =>
                  replace({
                    ...g,
                    [field]: g[field].filter((x) => x !== name),
                  });
                if (field === "tools" && g.tools.length >= 3)
                  return (
                    <ToolStack
                      key={field}
                      tools={g.tools}
                      label={label}
                      remove={update ? remove : undefined}
                    />
                  );
                return g[field].map((name) => (
                  <span className={"mention-chip " + field} key={field + name}>
                    {field === "devices" ? <Router /> : <Wrench />}
                    <bdi>{name}</bdi>
                    {update && (
                      <button
                        type="button"
                        aria-label={t("Remove ", "حذف ") + name + " · " + label}
                        onClick={() => remove(name)}
                      >
                        <X />
                      </button>
                    )}
                  </span>
                ));
              })}
              {update && (
                <button
                  type="button"
                  aria-label={t("Remove MCP ", "حذف اتصال ") + label}
                  onClick={() => update(groups.filter((x) => x !== g))}
                >
                  <X />
                </button>
              )}
            </div>
          );
        })}
      </div>
    </ScrollArea>
  );
}

export function useMentionPicker(
  { servers, groups, current, device, update }: MentionProps,
  ref: RefObject<HTMLTextAreaElement | null>,
  value: string,
  change: (text: string) => void,
) {
  const t = useLang();
  const [token, setToken] = useState<{
    start: number;
    end: number;
    query: string;
  }>();
  const [filter, scope] = useState("");
  const [kind, tab] = useState<"all" | Item["kind"]>("all");
  const [index, highlight] = useState(0);
  const [catalog, setCatalog] = useState<Record<string, Catalog | null>>({});
  const caret = useRef<number | null>(null);
  useLayoutEffect(() => {
    if (caret.current === null) return;
    ref.current?.focus({ preventScroll: true });
    ref.current?.setSelectionRange(caret.current, caret.current);
    caret.current = null;
  });
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (token && value.slice(token.start, token.end) !== "@" + token.query)
      setToken(undefined);
  }, [value, token]);
  const open = !!token;
  const preferred = groups.at(-1)?.mcp || current;
  const visible = servers
    .filter((s) => !filter || s.key === filter)
    .sort((a, b) => Number(b.key === preferred) - Number(a.key === preferred));
  const query = token?.query.toLowerCase() ?? "";
  const waiting = (s: ServerProfile) =>
    catalog[s.key] !== null && catalog[s.key]?.revision !== s.revision;
  const loading = visible.some(waiting);
  const sources = visible.map((s) => s.key + ":" + s.revision).join(",");
  useEffect(() => {
    if (!open) return;
    let live = true;
    for (const p of visible) {
      if (catalog[p.key]?.revision === p.revision) continue;
      api("devices/" + p.key + "/mentions")
        .then((r: Catalog) => {
          if (live)
            setCatalog((prev) => ({
              ...prev,
              [p.key]: r.revision === p.revision ? r : null,
            }));
        })
        .catch(() => {
          if (live) setCatalog((prev) => ({ ...prev, [p.key]: null }));
        });
    }
    const outside = (e: PointerEvent) => {
      if (!ref.current?.form?.contains(e.target as Node)) setToken(undefined);
    };
    document.addEventListener("pointerdown", outside);
    return () => {
      live = false;
      document.removeEventListener("pointerdown", outside);
    };
  }, [open, sources]);
  function detect(text: string, end: number) {
    const match = text.slice(0, end).match(/(?:^|[\s(،,])@([^\s@]*)$/u);
    if (!match) {
      setToken(undefined);
      return;
    }
    if (!token) {
      scope("");
      tab("all");
    }
    setToken({ start: end - match[1].length - 1, end, query: match[1] });
    highlight(0);
  }
  const rows: Item[] = [];
  if (open)
    for (const server of visible) {
      const group = groups.find((g) => g.mcp === server.key);
      const options = catalog[server.key];
      if (!options || options.revision !== server.revision) continue;
      const add = (item: Item) => {
        if (kind !== "all" && item.kind !== kind) return;
        const keys = [
          item.label,
          server.name,
          item.tool ? terms[item.tool] : "",
        ]
          .join(" ")
          .toLowerCase();
        if (keys.includes(query)) rows.push(item);
      };
      for (const d of options.devices)
        add({
          server,
          kind: "device",
          label: d,
          active: !!group?.devices.includes(d),
        });
      if (options.devices.length)
        add({
          server,
          kind: "server",
          label: server.name,
          active: options.devices.every((d) => group?.devices.includes(d)),
        });
      for (const tool of options.tools)
        add({
          server,
          kind: "tool",
          label: tool,
          tool,
          active: !!group?.tools.includes(tool),
        });
    }
  rows.sort(
    (a, b) =>
      Number(b.label.toLowerCase().startsWith(query)) -
        Number(a.label.toLowerCase().startsWith(query)) ||
      Number(a.kind === "tool") - Number(b.kind === "tool"),
  );
  const active = visible.some((p) => p.key === preferred && waiting(p))
    ? -1
    : Math.min(index, rows.length - 1);
  useEffect(() => {
    if (open)
      list.current
        ?.querySelector("[data-current=true]")
        ?.scrollIntoView({ block: "nearest" });
  }, [active, kind, filter, query, open]);
  function choose(item: Item) {
    if (!token) return;
    const { server, tool, label, active } = item;
    const previous = groups.find(
      (g) => g.mcp === server.key && g.revision === server.revision,
    );
    const allowed = catalog[server.key]!.devices;
    const next: Mention = {
      mcp: server.key,
      revision: server.revision,
      devices: previous?.devices ?? [],
      tools: previous?.tools ?? [],
    };
    if (tool) {
      if (!previous && current === server.key && allowed.includes(device))
        next.devices = [device];
      next.tools = active
        ? next.tools.filter((x) => x !== tool)
        : [...next.tools, tool];
    } else if (item.kind === "server") next.devices = active ? [] : allowed;
    else
      next.devices = active
        ? next.devices.filter((x) => x !== label)
        : [...next.devices, label];
    const rest = groups.filter((g) => g.mcp !== server.key);
    update(next.devices.length || next.tools.length ? [...rest, next] : rest);
    change(value.slice(0, token.start) + value.slice(token.end));
    setToken(undefined);
    caret.current = token.start;
  }
  function keyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (!token || e.nativeEvent.isComposing) return false;
    if (e.key === "Escape") {
      close();
    } else if (
      (e.key === "Enter" && !e.shiftKey) ||
      (e.key === "Tab" && !e.shiftKey && active >= 0)
    ) {
      if (active >= 0) choose(rows[active]);
    } else if ((e.key === "ArrowDown" || e.key === "ArrowUp") && rows.length)
      highlight(
        (active + (e.key === "ArrowUp" ? -1 : 1) + rows.length) % rows.length,
      );
    else return false;
    e.preventDefault();
    e.stopPropagation();
    return true;
  }
  const title = t("Mention router, MCP or tool", "منشن روتر، MCP یا ابزار");
  function close() {
    if (token && !token.query) {
      change(value.slice(0, token.start) + value.slice(token.end));
      caret.current = token.start;
    }
    setToken(undefined);
  }
  const button = (
    <Tooltip content={title} disabled={open}>
      <button
        type="button"
        className="mention-trigger"
        aria-label={title}
        aria-expanded={open}
        onClick={() => {
          const el = ref.current!;
          el.focus({ preventScroll: true });
          if (token) {
            close();
            return;
          }
          const before = value.slice(0, el.selectionStart);
          const prefix = before + (/\S$/.test(before) ? " @" : "@");
          const next = prefix + value.slice(el.selectionEnd);
          change(next);
          detect(next, prefix.length);
          caret.current = prefix.length;
        }}
      >
        <AtSign />
      </button>
    </Tooltip>
  );
  const popup = token && (
    <div
      className="mention-picker"
      onMouseDown={(e) => e.preventDefault()}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.preventDefault();
          e.stopPropagation();
          close();
          ref.current?.focus({ preventScroll: true });
        }
      }}
    >
      <div className="mention-tabs">
        <SegmentedControl<"all" | Item["kind"]>
          aria-label={title}
          fullWidth
          size="sm"
          options={[
            { value: "all", label: t("All", "همه") },
            { value: "device", label: t("Routers", "روترها") },
            { value: "server", label: "MCP" },
            { value: "tool", label: t("Tools", "ابزارها") },
          ]}
          value={kind}
          onChange={(k) => {
            tab(k);
            highlight(0);
          }}
        />
        <IconButton
          size="sm"
          type="button"
          className="mention-close"
          label={t("Close", "بستن")}
          onClick={close}
          icon={<X />}
        />
      </div>
      {filter && (
        <button
          type="button"
          className="mention-scope"
          onClick={() => {
            scope("");
            highlight(0);
          }}
        >
          <Server />
          {visible[0]?.name}
          <X />
        </button>
      )}
      <ScrollArea
        className="mention-list"
        viewport={{
          ref: list,
          role: "listbox",
          id: "mention-list",
          "aria-label": title,
        }}
      >
        {rows.map((row, i) => {
          const Icon = icons[row.kind],
            p = row.server;
          return (
            <div
              className="mention-row"
              data-current={i === active}
              key={[p.key, row.kind, row.label].join("/")}
            >
              <button
                id={"mention-" + i}
                role="option"
                aria-selected={row.active}
                type="button"
                onClick={() => choose(row)}
              >
                {row.kind === "server" ? <AppIcon server={p} /> : <Icon />}
                <bdi>{row.label}</bdi>
                <small>
                  {row.kind === "server"
                    ? t("All routers", "همهٔ روترها") +
                      " · " +
                      catalog[p.key]!.devices.length
                    : p.name}
                </small>
                {row.active && <Check />}
              </button>
              {row.kind === "server" && (
                <button
                  className="browse"
                  type="button"
                  aria-label={t("Browse ", "مرور ") + p.name}
                  onClick={() => {
                    scope(p.key);
                    tab("device");
                    highlight(0);
                    change(
                      value.slice(0, token.start + 1) + value.slice(token.end),
                    );
                    setToken({ ...token, end: token.start + 1, query: "" });
                    caret.current = token.start + 1;
                  }}
                >
                  <ChevronRight />
                </button>
              )}
            </div>
          );
        })}
        {loading && (
          <div className="mention-load">
            <Skeleton height={30} radius={9} />
            <p role="status">
              <Spinner />{" "}
              {t("Checking MCP access…", "در حال بررسی دسترسی MCP…")}
            </p>
          </div>
        )}
        {visible
          .filter((p) => catalog[p.key] === null)
          .map((p) => (
            <p key={p.key}>
              {p.name} · {t("Unavailable", "در دسترس نیست")}
            </p>
          ))}
        {!loading && !rows.length && (
          <p>
            {servers.length
              ? t("No matches", "موردی پیدا نشد")
              : t("Connect an MCP in Settings", "یک MCP در تنظیمات وصل کنید")}
          </p>
        )}
      </ScrollArea>
      <div className="mention-hint">
        <Kbd keys={["↑", "↓"]} />
        {t("Navigate", "حرکت")}
        <Kbd keys="enter" />
        {t("Select", "انتخاب")}
        <Kbd keys="esc" />
        {t("Close", "بستن")}
      </div>
    </div>
  );
  return { open, active, button, popup, detect, keyDown };
}
