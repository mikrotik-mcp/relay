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
  groups,
  close,
}: {
  groups: Group[];
  close: () => void;
}) {
  const t = useLang();
  const [scope, setScope] = useState(0);
  const [query, setQuery] = useState("");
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
            defaultFilter(keywords?.join(" ") ?? "", search)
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
          <div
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
          </div>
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
                    {items.map(({ id, icon, title, detail, keyword, open }) => (
                      <CommandItem
                        key={id}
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
