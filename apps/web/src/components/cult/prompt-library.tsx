// Adapted from Cult UI (MIT), nolly-studio/cult-ui @ d71b1428. See LICENSE.md.
import { useState, type ComponentProps } from "react";
import { Popover } from "radix-ui";
import { Library, ArrowUpRight } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  Command,
  CommandList,
  CommandItem,
  CommandInput,
  CommandEmpty,
} from "@/components/ai-elements/_ui/command";
import { useLang } from "../../ui";
export interface Prompt {
  /** Unique identifier for the prompt */
  id: string;
  /** Display title for the prompt */
  title: string;
  /** Short description shown in the list */
  description: string;
  /** The actual prompt content to insert/copy */
  prompt: string;
  /** Optional category for grouping */
  category?: string;
  /** Whether this is a user-created prompt */
  isCustom?: boolean;
}

export type PromptLibrarySearchProps = ComponentProps<typeof CommandInput>;

/**
 * Search input for filtering prompts.
 */
export function PromptLibrarySearch({
  placeholder = "Search prompts...",
  className,
  ...props
}: PromptLibrarySearchProps) {
  return (
    <CommandInput
      className={cn(className)}
      data-slot="prompt-library-search"
      placeholder={placeholder}
      {...props}
    />
  );
}

// ============================================================================
// List Component
// ============================================================================

export type PromptLibraryListProps = ComponentProps<typeof CommandList>;

/**
 * Scrollable list container for prompts.
 */
export function PromptLibraryList({
  className,
  children,
  ...props
}: PromptLibraryListProps) {
  return (
    <CommandList
      className={cn("max-h-64", className)}
      data-slot="prompt-library-list"
      {...props}
    >
      {children}
    </CommandList>
  );
}

// ============================================================================
// Empty Component
// ============================================================================

export type PromptLibraryItemTitleProps = ComponentProps<"span">;

/**
 * Title text for a prompt item.
 */
export function PromptLibraryItemTitle({
  className,
  ...props
}: PromptLibraryItemTitleProps) {
  return (
    <span
      className={cn("text-foreground text-xs font-medium", className)}
      data-slot="prompt-library-item-title"
      {...props}
    />
  );
}

// ============================================================================
// Item Description Component
// ============================================================================

export type PromptLibraryItemDescriptionProps = ComponentProps<"span">;

/**
 * Description text for a prompt item.
 */
export function PromptLibraryItemDescription({
  className,
  ...props
}: PromptLibraryItemDescriptionProps) {
  return (
    <span
      className={cn("text-muted-foreground line-clamp-2 text-xs", className)}
      data-slot="prompt-library-item-description"
      {...props}
    />
  );
}

// ============================================================================
// Hover Card Component
// ============================================================================

export function PromptLibrary({ onInsert }: { onInsert: (v: string) => void }) {
  const t = useLang();
  const [open, setOpen] = useState(false);
  const [lastSelectedId, setLastSelectedId] = useState("");
  const templates = [
    [
      t("Interface traffic", "ترافیک رابط‌ها"),
      t("Rank receive and transmit rates", "مقایسهٔ نرخ دریافت و ارسال"),
      "monitor_interface_traffic",
    ],
    [
      t("Memory & CPU", "حافظه و پردازنده"),
      t(
        "Check memory pressure and uptime",
        "مصرف RAM و زمان کارکرد را بررسی کن",
      ),
      "get_system_resources",
    ],
    [
      t("VPN health", "وضعیت VPN"),
      t(
        "Summarize recent handshakes and active sessions",
        "دست‌دهی‌های اخیر و نشست‌های فعال را خلاصه کن",
      ),
      "list_wireguard_peers, get_ipsec_active_peers, get_ppp_active",
    ],
    [
      t("Routing", "مسیریابی"),
      t(
        "Compare active and inactive IPv4 and IPv6 routes",
        "مسیرهای فعال و غیرفعال IPv4 و IPv6 را مقایسه کن",
      ),
      "list_routes, list_ipv6_routes",
    ],
    [
      t("Interface counters", "شمارنده‌های رابط‌ها"),
      t(
        "Report transferred bytes by interface",
        "حجم انتقال هر رابط را گزارش کن",
      ),
      "get_interface_stats",
    ],
    [
      t("DHCP leases", "اجاره‌های DHCP"),
      t(
        "Compare bound and disabled leases",
        "اجاره‌های فعال و غیرفعال را مقایسه کن",
      ),
      "list_dhcp_leases",
    ],
    [
      t("Hardware sensors", "سنسورهای سخت‌افزار"),
      t(
        "Report available readings and units",
        "مقادیر گزارش‌شده را همراه با واحد فهرست کن",
      ),
      "get_system_health",
    ],
    [
      t("Configuration drift", "اختلاف تنظیمات"),
      t("Compare with the saved baseline", "با پیکربندی مبنا مقایسه کن"),
      "config_check_drift",
    ],
  ];
  const prompts: Prompt[] = templates.map(([title, description, id]) => ({
    title,
    description,
    id,
    prompt:
      t("Read only. ", "فقط خواندن. ") +
      title +
      " — " +
      description +
      " (" +
      id +
      ")",
  }));
  const selectPrompt = (prompt: Prompt) => {
    setLastSelectedId(prompt.id);
    onInsert(prompt.prompt);
    setOpen(false);
  };
  const label = t("Prompt library", "کتابخانهٔ پرامپت");
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger
        type="button"
        aria-label={label}
        title={label}
        className="library-trigger"
      >
        <Library />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          className="prompt-library"
          aria-label={label}
          sideOffset={10}
          collisionPadding={14}
          align="start"
          side="top"
          onCloseAutoFocus={(e) => {
            e.preventDefault();
            document
              .querySelector<HTMLTextAreaElement>(".prompt textarea")
              ?.focus({ preventScroll: true });
          }}
        >
          <Command data-slot="prompt-library-content" label={label}>
            <PromptLibrarySearch
              aria-label={label}
              placeholder={t("Search prompts…", "جست‌وجوی پرامپت…")}
            />
            <PromptLibraryList>
              <CommandEmpty>
                {t("No matching prompts", "پرامپتی پیدا نشد")}
              </CommandEmpty>
              {prompts.map((prompt) => (
                <CommandItem
                  key={prompt.id}
                  data-slot="prompt-library-item"
                  data-state={
                    lastSelectedId === prompt.id ? "selected" : "idle"
                  }
                  onSelect={() => selectPrompt(prompt)}
                  value={prompt.title}
                  keywords={[
                    prompt.description,
                    prompt.id,
                    ...(prompt.id === "get_system_resources"
                      ? ["CPU", "RAM", "uptime"]
                      : []),
                  ]}
                >
                  <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <PromptLibraryItemTitle>
                      {prompt.title}
                    </PromptLibraryItemTitle>
                    <PromptLibraryItemDescription>
                      {prompt.description}
                    </PromptLibraryItemDescription>
                  </div>
                  <ArrowUpRight />
                </CommandItem>
              ))}
            </PromptLibraryList>
          </Command>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
