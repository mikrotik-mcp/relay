import { ScrollArea } from "@/components/ui/scroll-area";
import { FieldSelect } from "@/components/ui/field-select";
import { useRef, useLayoutEffect, useState, type ReactNode } from "react";
import {
  ChartColumn,
  AudioLines,
  CircleUserRound,
  Fingerprint,
  Files,
  Keyboard,
  Network,
  Plug,
  Brain,
  Sparkles,
  Palette,
  Search,
  Settings,
  Text,
  Users,
  ChevronRight,
  X,
  Server,
  SlidersHorizontal,
} from "lucide-react";
import { useLang, type State } from "./ui";
import type { Preferences } from "./preferences";
import "../styles/preferences.css";
import { reads } from "../../../packages/core/catalog";
import { useReadTitles } from "./metrics";

export function Option({
  title,
  hint,
  children,
}: {
  title: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <div className="pref-row">
      <div>
        <div>{title}</div>
        {hint && <p>{hint}</p>}
      </div>
      {children}
    </div>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="pref-group">
      <h3>{title}</h3>
      <div>{children}</div>
    </section>
  );
}

const colors = [
  "",
  "#dc8383",
  "#c98764",
  "#dcb669",
  "#72ba89",
  "#77a6de",
  "#c39aea",
  "#de94b3",
  "#f1d0bc",
  "#aaaabb",
];

function Display({ prefs, tab }: { prefs: Preferences; tab: string }) {
  const t = useLang();
  const { values: v, update, theme, setTheme, fa, setFa } = prefs;
  function toggle(
    title: string,
    hint: string,
    checked: boolean,
    set: (b: boolean) => void,
  ) {
    return (
      <Option title={title} hint={hint}>
        <button
          type="button"
          className="pref-switch"
          role="switch"
          aria-label={title}
          aria-checked={checked}
          onClick={() => set(!checked)}
        />
      </Option>
    );
  }
  const titles = useReadTitles();
  if (tab === "visualizations")
    return (
      <Group title={t("MikroTik read tools", "ابزارهای خواندنی میکروتیک")}>
        <p className="chart-hint">
          {t(
            "Show a chart or summary card in chat for each selected tool. This only changes the display in this browser. Results stay in run details.",
            "برای هر ابزار روشن، نمودار یا کارت خلاصه در چت نمایش داده می‌شود. این تنظیم فقط روی نمایش در همین مرورگر اثر دارد. نتیجه‌ها در جزئیات اجرا باقی می‌مانند.",
          )}
        </p>
        {reads.map((tool) => (
          <label className="pref-row chart-option" key={tool}>
            <span>
              {titles[tool]}
              <code dir="ltr">{tool}</code>
            </span>
            <button
              type="button"
              className="pref-switch"
              role="switch"
              aria-label={titles[tool] + " · " + tool}
              aria-checked={!v.hiddenCharts.includes(tool)}
              onClick={() =>
                update({
                  hiddenCharts: v.hiddenCharts.includes(tool)
                    ? v.hiddenCharts.filter((id) => id !== tool)
                    : [...v.hiddenCharts, tool],
                })
              }
            />
          </label>
        ))}
      </Group>
    );
  function select(
    title: string,
    hint: string,
    value: string,
    set: (next: string) => void,
    items: Record<string, string>,
  ) {
    return (
      <Option title={title} hint={hint}>
        <FieldSelect
          label={title}
          value={value}
          onChange={set}
          options={Object.entries(items)}
        />
      </Option>
    );
  }
  const send = t("Send shortcut", "میان‌بر ارسال");
  const shortcuts = {
    enter: t("Enter to send", "ارسال با Enter"),
    modifier: t("Ctrl / ⌘ + Enter", "Ctrl / ⌘ + Enter"),
  };
  const sendSelect = select(
    send,
    t(
      "Choose the keys that send a message on this device and browser.",
      "کلیدهای ارسال پیام در این مرورگر را انتخاب کنید.",
    ),
    v.send,
    (send) => update({ send }),
    shortcuts,
  );
  if (tab === "general")
    return (
      <>
        <Group title={t("Conversations", "گفت‌وگوها")}>
          {sendSelect}
          {select(
            t("Sort chats", "ترتیب گفت‌وگوها"),
            t(
              "Choose the order of conversations in the sidebar.",
              "ترتیب نمایش گفت‌وگوها در نوار کناری را انتخاب کنید.",
            ),
            v.sort,
            (sort) => update({ sort }),
            {
              recent: t("Recent activity", "آخرین فعالیت"),
              oldest: t("Oldest first", "قدیمی‌ترین ابتدا"),
            },
          )}
          {toggle(
            t("Show agent steps", "نمایش مراحل کار عامل"),
            t(
              "Open tool calls and results by default when viewing completed replies.",
              "فراخوانی ابزارها و نتایج هر پاسخ به‌طور پیش‌فرض باز باشند.",
            ),
            v.steps,
            (steps) => update({ steps }),
          )}
          {toggle(
            t("Show message previews", "نمایش پیش‌نمایش پیام‌ها"),
            t(
              "Show the latest prompt under each conversation title.",
              "آخرین پیام زیر عنوان هر گفت‌وگو نمایش داده شود.",
            ),
            v.previews,
            (previews) => update({ previews }),
          )}
          {toggle(
            t("Compact chat list", "فهرست فشردهٔ گفت‌وگوها"),
            t(
              "Use smaller avatars and less space between conversations.",
              "با آواتارهای کوچک‌تر، گفت‌وگوهای بیشتری در فهرست ببینید.",
            ),
            v.compact,
            (compact) => update({ compact }),
          )}
        </Group>
        <Group title={t("Motion", "حرکت")}>
          {toggle(
            t("Reduce motion", "کاهش حرکت"),
            t(
              "Limit animation and transitions in Relay. Your system preference also applies.",
              "حرکت‌ها و انیمیشن‌های رابط را محدود کنید. تنظیم سیستم هم رعایت می‌شود.",
            ),
            v.reduce,
            (reduce) => update({ reduce }),
          )}
          {toggle(
            t("Background blur", "محو کردن پس‌زمینه"),
            t(
              "Soften the workspace behind open panels.",
              "هنگام باز شدن پنل‌ها فضای پشت آن‌ها را محو کنید.",
            ),
            v.blur,
            (blur) => update({ blur }),
          )}
        </Group>
      </>
    );
  if (tab === "keyboard")
    return (
      <>
        <Group title={t("Shortcuts", "میان‌برها")}>{sendSelect}</Group>
        <Group title={t("Fixed shortcuts", "میان‌برهای ثابت")}>
          {[
            [t("New chat", "گفت‌وگوی جدید"), "Ctrl/⌘ ⇧ O"],
            [t("Search conversations", "جست‌وجوی گفت‌وگوها"), "Ctrl/⌘ K"],
            [t("Toggle sidebar", "باز و بسته کردن نوار کناری"), "Ctrl/⌘ B"],
            [t("Focus message box", "تمرکز روی کادر پیام"), "/"],
            [t("New line", "خط جدید"), "Shift Enter"],
          ].map(([label, keys]) => (
            <Option title={label} key={keys}>
              <div dir="ltr">
                {keys.split(" ").map((k) => (
                  <kbd key={k}>{k}</kbd>
                ))}
              </div>
            </Option>
          ))}
        </Group>
      </>
    );
  const normal = t("Normal", "معمولی");
  return (
    <>
      <Group title={t("Colors", "رنگ‌ها")}>
        {select(
          t("Theme", "پوسته"),
          t(
            "Light or dark colors. System follows the setting of your device.",
            "با انتخاب «سیستم»، پوسته با تنظیمات دستگاه هماهنگ می‌شود.",
          ),
          theme,
          setTheme,
          {
            system: t("System", "سیستم"),
            light: t("Light", "روشن"),
            dark: t("Dark", "تیره"),
          },
        )}
        <Option
          title={t("Chat color", "رنگ پیام‌ها")}
          hint={t(
            "Choose the color of your outgoing messages.",
            "رنگ پیام‌های خودتان را انتخاب کنید.",
          )}
        >
          <div className="swatches" dir="ltr">
            {colors.map((accent, i) => (
              <button
                type="button"
                key={accent}
                aria-label={
                  [
                    t("Default", "پیش‌فرض"),
                    t("Red", "قرمز"),
                    t("Orange", "نارنجی"),
                    t("Gold", "طلایی"),
                    t("Green", "سبز"),
                    t("Blue", "آبی"),
                    t("Purple", "بنفش"),
                    t("Pink", "صورتی"),
                    t("Peach", "هلویی"),
                    t("Gray", "خاکستری"),
                  ][i]
                }
                aria-pressed={accent === v.accent}
                onClick={() => update({ accent })}
              >
                <i style={{ background: accent || undefined }} />
              </button>
            ))}
          </div>
        </Option>
        {select(
          t("Your bubbles", "حباب پیام‌های شما"),
          t(
            "Use the full chat color or a softer tint.",
            "رنگ انتخابی را پررنگ یا ملایم نمایش دهید.",
          ),
          v.bubbles,
          (bubbles) => update({ bubbles }),
          { solid: t("Solid", "پررنگ"), tint: t("Tint", "ملایم") },
        )}
        {select(
          t("Chat background", "پس‌زمینهٔ گفت‌وگو"),
          t(
            "Set the background behind messages.",
            "پس‌زمینهٔ صفحهٔ گفت‌وگو را انتخاب کنید.",
          ),
          v.backdrop,
          (backdrop) => update({ backdrop }),
          {
            default: t("Default", "پیش‌فرض"),
            warm: t("Warm", "گرم"),
            cool: t("Cool", "سرد"),
          },
        )}
      </Group>
      <Group title={t("Language and text", "زبان و متن")}>
        {select(
          t("Language", "زبان"),
          t(
            "The language of menus and settings in Relay.",
            "زبان منوها و تنظیمات Relay را انتخاب کنید.",
          ),
          fa ? "fa" : "en",
          (lang) => setFa(lang === "fa"),
          { en: "English", fa: "فارسی" },
        )}
        {select(
          t("Interface font", "قلم رابط کاربری"),
          t(
            "The font of menus, chats and settings.",
            "قلم منوها، گفت‌وگوها و تنظیمات را انتخاب کنید.",
          ),
          v.font,
          (font) => update({ font }),
          { default: "Inter / Estedad", system: t("System", "سیستم") },
        )}
        {select(
          t("Code font", "قلم کد"),
          t(
            "The font used for code and command output.",
            "قلم کد و خروجی دستورها را انتخاب کنید.",
          ),
          v.code,
          (code) => update({ code }),
          { system: t("System mono", "تک‌عرض سیستم"), courier: "Courier" },
        )}
        {select(
          t("Chat text size", "اندازهٔ متن پیام"),
          t(
            "The size of text in conversations.",
            "اندازهٔ متن گفت‌وگوها را انتخاب کنید.",
          ),
          v.size,
          (size) => update({ size }),
          { small: t("Small", "کوچک"), normal, large: t("Large", "بزرگ") },
        )}
        {select(
          t("Chat line spacing", "فاصلهٔ خطوط پیام"),
          t(
            "The space between lines in messages.",
            "فاصلهٔ میان سطرهای پیام را انتخاب کنید.",
          ),
          v.spacing,
          (spacing) => update({ spacing }),
          { tight: t("Compact", "فشرده"), normal, loose: t("Relaxed", "باز") },
        )}
      </Group>
    </>
  );
}

export function PreferencesPanel({
  state,
  tab,
  setTab,
  preferences,
  children,
}: {
  state: State;
  tab: string;
  setTab: (tab: string) => void;
  preferences: Preferences;
  children: ReactNode;
}) {
  const t = useLang();
  const [query, search] = useState("");
  const body = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    body.current?.scrollTo(0, 0);
  }, [tab]);
  useLayoutEffect(() => {
    const current = body.current?.closest(".settings")?.querySelector(
      ".pref-list [aria-current]",
    );
    if (!current || query) return;
    const reveal = () =>
      current.scrollIntoView({ block: "nearest", inline: "nearest" });
    reveal();
    window.addEventListener("resize", reveal);
    return () => window.removeEventListener("resize", reveal);
  }, [tab, query, preferences.fa]);
  const groups = [
    {
      name: "",
      items: [
        [
          "general",
          Settings,
          t("General", "عمومی"),
          "conversations send sort previews compact steps motion blur گفت‌وگو ارسال ترتیب مراحل حرکت فشرده پیش‌نمایش",
        ],
        [
          "appearance",
          Palette,
          t("Appearance", "ظاهر"),
          "theme chat color bubble font language background spacing size زبان پوسته رنگ قلم اندازه متن حباب پس‌زمینه",
        ],
        [
          "visualizations",
          ChartColumn,
          t("Chat visualizations", "نمودارهای چت"),
          "charts mcp tools read mikrotik metrics نمایش ابزار میکروتیک نمودار " +
            reads.join(" "),
        ],
        [
          "speech",
          AudioLines,
          t("Voice", "گفتار"),
          "speech transcription dictation audio telegram tinyasr language microphone tts صدا میکروفون زبان مدل",
        ],
        [
          "keyboard",
          Keyboard,
          t("Keyboard", "صفحه‌کلید"),
          "shortcut send keys میان‌بر کلید ارسال",
        ],
      ],
    },
    {
      name: t("Account", "حساب کاربری"),
      items: [
        [
          "profile",
          CircleUserRound,
          t("Profile", "پروفایل"),
          "role login نام کاربری نقش",
        ],
        [
          "passkeys",
          Fingerprint,
          t("Passkeys", "کلیدهای عبور"),
          "security fingerprint face id webauthn sign in autofill ورود امنیت اثر انگشت",
        ],
        [
          "instructions",
          Text,
          t("Instructions", "دستورها"),
          "personal defaults prompt دستورهای شخصی",
        ],
        [
          "files",
          Files,
          t("Files", "فایل‌ها"),
          "upload download پیوست بارگذاری دانلود",
        ],
      ],
    },
    {
      name: t("This server", "این سرور"),
      items: [
        [
          "providers",
          Sparkles,
          t("Providers", "ارائه‌دهندگان"),
          "provider token api chatgpt gemini openai claude sotoon سرویس مدل اتصال‌ها ستون",
        ],
        [
          "mcp",
          Network,
          t("MCP servers", "سرورهای MCP"),
          "mcp server router devices روتر سرور میکروتیک",
        ],
        [
          "intelligence",
          Brain,
          t("AI & knowledge", "هوش مصنوعی و دانش"),
          "model routing cache benchmark local AI Ollama RAG",
        ],
        [
          "integrations",
          Plug,
          t("Integrations", "یکپارچه‌سازی‌ها"),
          "Telegram Grafana Prometheus webhook NetBox Home Assistant Kuma push",
        ],
        [
          "server",
          SlidersHorizontal,
          t("Server configuration", "پیکربندی سرور"),
          "urls providers mcp issuer oauth stdio isolation push vosk live retention sotoon آدرس نگهداری ستون",
        ],
        [
          "workspace",
          Users,
          t("Workspace", "فضای کاری"),
          "policy limit members permissions user سقف اعضا دسترسی کاربر",
        ],
      ],
    },
  ] as const;
  const allowed = (id: string) =>
    id === "server"
      ? state.role === "admin" && state.login === "owner"
      : id === "intelligence"
        ? state.role !== "viewer"
        : !["workspace", "integrations"].includes(id) || state.role === "admin";
  const pages = groups
    .flatMap((g) => [...g.items])
    .filter(([id]) => allowed(id));
  const active = pages.find(([id]) => id === tab) ?? pages[0];
  const server = [
    "providers",
    "mcp",
    "integrations",
    "intelligence",
    "workspace",
    "server",
  ].includes(active[0]);
  const term = query.trim().toLowerCase();
  const found = pages.filter(([id, , name, words]) =>
    (id + " " + name + " " + words).toLowerCase().includes(term),
  );
  function choose(id: string) {
    search("");
    setTab(id);
  }
  return (
    <div className="settings">
      <div className="pref-menu">
        <h1>
          {server
            ? t("Relay server", "سرور Relay")
            : t("Your settings", "تنظیمات شما")}
        </h1>
        <div className="pref-search">
          <Search />
          <input
            placeholder={t("Search settings…", "جست‌وجو در تنظیمات…")}
            aria-label={t("Search settings", "جست‌وجو در تنظیمات")}
            value={query}
            onChange={(e) => search(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") search("");
              if (e.key === "Enter" && found.length) choose(found[0][0]);
            }}
          />
          {query && (
            <button
              aria-label={t("Clear search", "پاک کردن جست‌وجو")}
              onClick={() => search("")}
            >
              <X />
            </button>
          )}
        </div>
        <ScrollArea axis="both" className="pref-list-area"><div
          className="pref-list"
          role="navigation"
          aria-label={t("Settings sections", "بخش‌های تنظیمات")}
        >
          {groups.map((g) => {
            const items = found.filter((i) =>
              g.items.some((j) => j[0] === i[0]),
            );
            return items.length ? (
              <div key={g.name}>
                {g.name && <small>{g.name}</small>}
                {items.map(([id, Icon, label]) => (
                  <button
                    key={id}
                    onClick={() => choose(id)}
                    aria-current={active[0] === id ? "page" : undefined}
                  >
                    <Icon />
                    {label}
                  </button>
                ))}
              </div>
            ) : null;
          })}
          {!found.length && (
            <p role="status">{t("No settings found", "تنظیمی پیدا نشد")}</p>
          )}
        </div></ScrollArea>
        <button
          className="pref-server"
          onClick={() => choose(server ? "general" : "providers")}
        >
          {server ? <CircleUserRound /> : <Server />}
          {server
            ? t("Your settings", "تنظیمات شما")
            : t("Relay server settings", "تنظیمات سرور Relay")}
          <ChevronRight />
        </button>
      </div>
      <ScrollArea viewport={{ref:body}} className="pref-scroll">
        <div className="pref-content">
          <h2>{active[2]}</h2>
          {["general", "appearance", "keyboard", "visualizations"].includes(
            active[0],
          ) && <Display prefs={preferences} tab={active[0]} />}
          {active[0] === "profile" && (
            <Group title={t("Account", "حساب کاربری")}>
              <Option title={t("Username", "نام کاربری")}>
                <bdi>{state.login}</bdi>
              </Option>
              <Option title={t("Role", "نقش")}>
                <bdi>{state.role}</bdi>
              </Option>
            </Group>
          )}
          {children}
        </div>
      </ScrollArea>
    </div>
  );
}
