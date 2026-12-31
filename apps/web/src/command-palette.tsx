import { ScrollArea } from "@/components/ui/scroll-area";
import { useEffect } from "react";
import { api, type State } from "./ui";
import { normalized } from "../../../packages/core/search";
import type { Frame } from "./ops/fleet";
import { useRef, useState, type ReactNode } from "react";
import { motion } from "motion/react";
import { Command as Cmd, defaultFilter, useCommandState } from "cmdk";
import {
  ArrowDown,
  ArrowUp,
  CornerDownLeft,
  Search,
  SearchX,
  X,
} from "lucide-react";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandItem,
  CommandList,
} from "@/components/ai-elements/_ui/command";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogTitle,
} from "@/components/ai-elements/_ui/dialog";
import { useLang } from "./ui";
import "../styles/command-palette.css";

type Group = {
  name: string;
  items: {
    id: string;
    icon: ReactNode;
    title: string;
    keyword?: string;
    detail?: string;
    category?: string;
    open: () => void;
  }[];
};

function ResultCount() {
  const count = useCommandState((state) => state.filtered.count);
  const t = useLang();
  return (
    <small role="status">
      {t(count + (count === 1 ? " result" : " results"), count + " نتیجه")}
    </small>
  );
}

export function CommandPalette({
  groups: base,
  source,
  inspect,
  knowledge,
  close,
}: {
  groups: Group[];
  source?: State["profiles"][number];
  inspect: (device: string) => void;
  knowledge: () => void;
  close: () => void;
}) {
  const t = useLang();
  const [scope, setScope] = useState(0);
  const [query, setQuery] = useState("");
  const [ports, update] = useState<Group["items"]>([]),
    [hits, results] = useState<Group["items"]>([]);
  useEffect(() => {
    let active = true;
    if (source?.devices.length)
      api("ops/frames", {
        key: source.key,
        revision: source.revision,
        hours: 24,
        devices: source.devices.slice(0, 8),
      })
        .then((rows: Frame[]) => {
          if (active)
            update(
              rows
                .flatMap((r) =>
                  (r.frames.findLast((s) => s.ports)?.ports ?? []).map((p) => ({
                    id: "port-" + r.device + "/" + p.name,
                    icon: <Search />,
                    title: p.name,
                    detail: r.device,
                    keyword: p.type,
                    open: () => inspect(r.device),
                  })),
                )
                .slice(0, 500),
            );
        })
        .catch(() => {});
    return () => {
      active = false;
    };
  }, [source?.key, source?.revision]);
  useEffect(() => {
    results([]);
    if (!query.startsWith("?") || !query.slice(1).trim()) return;
    let active = true;
    const timer = setTimeout(
      () =>
        api("intelligence/search", { q: query.slice(1) })
          .then(
            (
              rows: {
                title: string;
                key: string;
                part: number;
                text: string;
              }[],
            ) => {
              if (active)
                results(
                  rows.map((h) => ({
                    id: "kb-" + h.key + "-" + h.part,
                    title: h.title,
                    detail: h.text.slice(0, 100),
                    icon: <Search />,
                    keyword: query,
                    open: knowledge,
                  })),
                );
            },
          )
          .catch(() => {}),
      450,
    );
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [query]);
  const groups = [
    ...base,
    { name: t("Interfaces", "رابط‌ها"), items: ports },
    { name: t("? Knowledge", "؟ دانش"), items: hits },
  ];
  const input = useRef<HTMLInputElement>(null);
  const [opener] = useState(() => document.activeElement);
  const label = t(
    "Find pages, routers or chats",
    "جست‌وجوی صفحه، روتر یا گفت‌وگو",
  );
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <DialogContent
        className="relay-commands"
        showCloseButton={false}
        aria-describedby={undefined}
        onCloseAutoFocus={(e) => {
          e.preventDefault();
          if (opener instanceof HTMLElement)
            opener.focus({ preventScroll: true });
        }}
      >
        <DialogTitle className="sr-only">
          {t("Commands", "فرمان‌ها")}
        </DialogTitle>
        {/* Reset cmdk's active option when the previous group leaves the list. */}
        <Command
          key={scope}
          label={label}
          loop
          onKeyDownCapture={(e) => {
            if (e.key === "Enter" && e.target instanceof HTMLButtonElement)
              e.stopPropagation();
          }}
          filter={(_, search, keywords) =>
            defaultFilter(
              normalized(keywords?.join(" ") ?? ""),
              normalized(search),
            )
          }
        >
          <div className="rc-search">
            <Search size={21} aria-hidden />
            <Cmd.Input
              autoFocus
              ref={input}
              dir="auto"
              value={query}
              onValueChange={setQuery}
              placeholder={label}
            />
            {query && (
              <button
                type="button"
                aria-label={t("Clear search", "پاک کردن جست‌وجو")}
                onClick={() => {
                  setQuery("");
                  input.current?.focus();
                }}
              >
                <X size={16} />
              </button>
            )}
            <DialogClose aria-label={t("Close", "بستن")}>
              <kbd>Esc</kbd>
            </DialogClose>
          </div>
          <ScrollArea axis="horizontal" className="rc-scopes-area"><div
            className="rc-scopes"
            role="group"
            aria-label={t("Filter results", "فیلتر نتایج")}
          >
            {[t("All", "همه"), ...groups.map((g) => g.name)].map((name, i) => (
              <button
                key={name}
                type="button"
                aria-pressed={scope === i}
                onClick={() => {
                  setScope(i);
                  input.current?.focus();
                }}
              >
                {scope === i && (
                  <motion.span
                    layoutId="command-scope"
                    transition={{ type: "spring", stiffness: 480, damping: 38 }}
                  />
                )}
                <span>{name}</span>
              </button>
            ))}
            <ResultCount />
          </div></ScrollArea>
          <CommandList>
            <CommandEmpty>
              <SearchX size={28} aria-hidden />
              <strong>{t("No matches", "نتیجه‌ای نیست")}</strong>
              {t(
                "Try another name or category.",
                "نام یا دستهٔ دیگری را امتحان کنید.",
              )}
            </CommandEmpty>
            {groups.map(
              ({ name, items }, i) =>
                (!scope || scope === i + 1) &&
                items.length > 0 && (
                  <CommandGroup
                    key={name}
                    heading={name}
                    className={i === 0 ? "rc-routers" : undefined}
                  >
                    {items.map(({ id, icon, title, detail, keyword, open, category }) => (
                      <CommandItem
                        key={id}
                        data-group={category}
                        value={id}
                        keywords={[title, detail ?? "", keyword ?? ""]}
                        onSelect={() => {
                          close();
                          open();
                        }}
                      >
                        <span className="rc-icon">{icon}</span>
                        <bdi>{title}</bdi>
                        {detail && <small dir="auto">{detail}</small>}
                        <CornerDownLeft
                          className="rc-return"
                          size={16}
                          aria-hidden
                        />
                      </CommandItem>
                    ))}
                  </CommandGroup>
                ),
            )}
          </CommandList>
          <div className="rc-keys" aria-hidden>
            <kbd>
              <ArrowUp />
            </kbd>
            <kbd>
              <ArrowDown />
            </kbd>
            {t("Navigate", "جابجایی")}
            <kbd>
              <CornerDownLeft />
            </kbd>
            {t("Open", "باز کردن")}
          </div>
        </Command>
      </DialogContent>
    </Dialog>
  );
}
