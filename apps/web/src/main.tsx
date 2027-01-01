import { useUrlTab } from "./use-url-tab";
import "./browser-validation";
import { LiveCenter } from "./live-center";
import { LiveSession, restoreLiveSession, clearLiveSession } from "./live-state";
import { Radio as LiveIcon, Reply } from "lucide-react";
import { ChatPulse } from "./pulse";
import {Rating} from "./ops/learning"
import {OperationsDesk,operationCatalog} from "./ops/desk";
import {ListChecks} from "lucide-react";
import { DropdownMenu } from "radix-ui";
import { CommandPalette } from "./command-palette";
import { Command as CommandIcon, PanelsRightBottom } from "lucide-react";
import {
  choices,
  tuning,
  ids,
  preferred,
  visibleProviders,
  type Selection,
} from "./provider-choice";
import { Avatar } from "@/components/affect/avatar";
import { Kbd } from "@/components/affect/kbd";
import { MessageActions } from "@/components/affect/message-actions";
import { claims } from "./studio-model";
import { EmptyState } from "@/components/affect/empty-state";
import { GhostedChat } from "@/components/affect/ghosted-chat";
import { SignIn, signOut } from "./sign-in";
import { ShimmerText } from "@/components/affect/shimmer-loader";
import { MentionTags, readCount } from "./mentions";
import { neonModel } from "../../../packages/core/live";
import type { Mention } from "../../../packages/core/contracts";
import { Direction } from "radix-ui";
import { motion, MotionConfig, useReducedMotion } from "motion/react";
import { peers, peerIndex, peerImage } from "./peers";
import { Chassis, CpuReading } from "./visuals";
import {
  Blocks,
  PanelsTopLeft,
  SlidersHorizontal as ComposeIcon,
  PanelRight,
  Maximize2,
  Minimize2,
  X,
  Search,
  Cable,
  ArrowRight,
  History,
  Check,
} from "lucide-react";
import { usePreferences } from "./preferences";
import Governance from "./governance";
import { PlanRail, usePlan } from "./plan";
import { Voice } from "./voice";
import { lazy, Suspense } from "react";
import { createRoot } from "react-dom/client";
import { useEffect, useState, useRef } from "react";
import {
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
  useNavigate,
  useRouterState,
} from "@tanstack/react-router";
import { useHotkey } from "@tanstack/react-hotkeys";
import {
  Activity,
  Archive,
  LayoutDashboard,
  FolderPlus,
  Pin,
  Text,
  Sparkles,
  Globe,
  Menu,
  Bot,
  ArrowLeft,
  Moon,
  PanelLeft,
  PenLine,
  Plus,
  Router,
  Settings2,
  ShieldCheck,
  Sun,
  Trash2,
  Workflow,
  ShieldAlert,
  LogOut,
  Download,
} from "lucide-react";
import { Answer } from "./answer";
import { InterruptedReply } from "./interrupted-reply";
import { Elapsed, Reading } from "./elapsed";
import { PromptComposer } from "@/components/cult/prompt-composer";
import { PromptLibrary } from "@/components/cult/prompt-library";
import {
  Message,
  MessageContent,
  MessageScroller,
} from "@/components/beui/components/agents/message";
import { AISidebar } from "@/components/beui/components/agents/ai-sidebar";
import { StreamingResponse } from "@/components/beui/components/agents/streaming-response";
import { ToolApproval } from "@/components/beui/components/agents/tool-approval";
import { Models } from "./model-picker";
import { Trace } from "./trace";
import {
  api,
  Button as B,
  Input,
  Lang,
  FieldPrompts,
  useFieldPrompt,
  Pick,
  download,
  type Chat,
  type State,
  type Row,
  type Plan,
} from "./ui";

import { Dashboard, Welcome } from "./dashboard";
import { McpStart } from "./mcp-start";
import { EvidenceCharts } from "./metrics";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  BookmarkPlus,
  BookMarked,
  Store,
  ChevronRight as AppChevron,
} from "lucide-react";
import { MemoryDialog, MemoryActions, type Memo } from "./chat-memory";
import "./index.css";
import "../styles/network.css";
import "../styles/scroll.css";
import "../styles/cult.css";
import "../styles/mentions.css";
import "../styles/skills.css";
import "../styles/shell.css";
import "../styles/providers.css";
import "../styles/chat-memory.css";

function Peer({ id = "" }: { id?: string }) {
  const n = peerIndex(id);
  return <img alt="" className="peer" data-peer={n % 7} src={peerImage(n)} />;
}

function ActivePeer({ id }: { id: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const reduced = useReducedMotion();
  useEffect(() => {
    const host = ref.current;
    if (!host || reduced) return;
    const bot = document.createElement("mochi-bot");
    for (const [name, value] of Object.entries(peers[peerIndex(id)]))
      bot.setAttribute(name, value);
    bot.setAttribute("size", "64");
    bot.setAttribute("fps", "18");
    host.append(bot);
    // Keep the still visible until the first frame, including on devices without WebGL.
    void import("mochiz-world").catch(() => bot.remove());
    return () => bot.remove();
  }, [id, reduced]);
  return (
    <span ref={ref} className="active-peer" aria-hidden inert>
      <Peer id={id} />
    </span>
  );
}
const Reports = lazy(async () => ({
  default: (await import("./reports")).Reports,
}));
const Compose = lazy(() => import("./workspace/compose"));
const Network = lazy(() => import("./history"));
const Studio = lazy(() => import("./studio"));
const Workspace = lazy(() => import("./workspace"));
const Skills = lazy(async () => ({
  default: (await import("./skills")).Skills,
}));
const Apps = lazy(() => import("./apps").then((m) => ({ default: m.Apps })));
const Usage = lazy(() => import("./usage"));
const Settings = lazy(async () => ({
  default: (await import("./settings")).Settings,
}));
const root = createRootRoute({
  component: App,
  validateSearch: (search): Record<string, unknown> => search,
});
const page = createRoute({
  getParentRoute: () => root,
  path: "/$section/{-$id}/{-$branch}",
});
const home = createRoute({ getParentRoute: () => root, path: "/" });
const router = createRouter({ routeTree: root.addChildren([home, page]) });
declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
function Interface({
  fa,
  reduce,
  children,
}: {
  fa: boolean;
  reduce: boolean;
  children: React.ReactNode;
}) {
  return (
    <MotionConfig reducedMotion={reduce ? "always" : "user"}>
      <Direction.Provider dir={fa ? "rtl" : "ltr"}>
        {children}
      </Direction.Provider>
    </MotionConfig>
  );
}

type ReplyTarget = NonNullable<Row["config"]["replyTo"]>;

function Quote({ target, preview, label }: {
  target: ReplyTarget; preview: string; label: string;
}) {
  const excerpt = preview
    .replace(/^\s*(?:#{1,6}|>|[-*+])\s+/gm, "")
    .replace(/!?\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/\*\*|__|`+/g, "")
    .replace(/\s+/g, " ").trim();
  return (
    <button className="chat-quote" type="button" title={excerpt} onClick={() => {
      const source = document.getElementById(target.role + "-" + target.key);
      source?.scrollIntoView({ block: "center" });
      source?.focus({ preventScroll: true });
    }}>
      <Reply size={15} />
      <span><strong>{label}</strong><bdi dir="auto">{excerpt}</bdi></span>
    </button>
  );
}

function App() {
  const ask = useFieldPrompt();
  const navigate = useNavigate();
  const route = useRouterState({ select: (s) => s.location });
  const path = route.pathname;
  const [, section = "chat", key = "", branch = ""] = path.split("/");
  const chat = section === "chat" ? key : "";
  const preferences = usePreferences();
  const { fa, setFa: F, dark, setTheme, values: display } = preferences;
  const settings = section === "settings";
  useEffect(() => {
    if (settings && key === "connections")
      void navigate({
        to: "/$section/{-$id}/{-$branch}",
        params: { section: "settings", id: "providers" },
        replace: true,
      });
  }, [settings, key, navigate]);
  const [sidebarWidth, resizeSidebar] = useState(
    Number(localStorage.getItem("relay:sidebar-width")) || 0,
  );
  function setWidth(value: number) {
    const next = Math.round(
      Math.max(235, Math.min(value, innerWidth * 0.4, 500)),
    );
    resizeSidebar(next);
    localStorage.setItem("relay:sidebar-width", String(next));
  }
  const previousPage = useRef({ to: "/chat", search: {}, hash: "" });
  useEffect(() => {
    if (!settings) previousPage.current = { to: path, search: route.search, hash: route.hash };
  }, [path, settings, route]);
  const closeSettings = () => void navigate(previousPage.current);
  const t = (en: string, ir: string) => (fa ? ir : en);
  const date = (s: string) =>
    new Date(s).toLocaleString(fa ? "fa-IR" : "en-GB", {
      dateStyle: "short",
      timeStyle: "short",
    });
  const [state, S] = useState<State | null>(),
    [error, E] = useState(""),
    [side, Side] = useState(innerWidth > 760),
    [query, Q] = useState(""),
    [folder, setFolder] = useUrlTab("all", ["all", "archive"], "chats");
  const arch = folder === "archive";
  const linked = !!(state?.subscription?.online && state.subscription.enabled);
  const plan = usePlan(linked);
  useEffect(() => {
    const models = plan.data?.models;
    if (!linked || !models?.length) return;
    S(
      (current) =>
        current && {
          ...current,
          profiles: current.profiles.map((p) =>
            p.key === "local-codex" ? { ...p, models, model: models[0].id } : p,
          ),
        },
    );
  }, [plan.data, linked]);
  const [wide, setWide] = useState(innerWidth >= 1250);
  const [mobile, setMobile] = useState(innerWidth < 761);
  useEffect(() => {
    const mq = matchMedia("(max-width:760px)");
    function resize() {
      setMobile(mq.matches);
      Side(!mq.matches);
    }
    mq.addEventListener("change", resize);
    return () => mq.removeEventListener("change", resize);
  }, []);
  const toggle = useRef<HTMLButtonElement>(null);
  const [panel, setPanel] = useState<false | "open" | "expanded">(false);
  const drawer = useRef<HTMLDialogElement>(null);
  function closePanel() {
    drawer.current?.close();
    setPanel(false);
    toggle.current?.focus();
  }
  useEffect(() => {
    const mq = matchMedia("(min-width: 1250px)");
    function resize() {
      setWide(mq.matches);
      if (!mq.matches) setPanel(false);
    }
    mq.addEventListener("change", resize);
    return () => mq.removeEventListener("change", resize);
  }, []);
  useEffect(() => {
    if (section !== "chat" || !panel) return;
    if (!wide && !drawer.current?.open) drawer.current?.showModal();
  }, [wide, panel, section, state?.login]);
  const [rows, R] = useState<Row[]>([]),
    [text, T] = useState(""),
    [replying, setReplying] = useState<ReplyTarget>(),
    [dismissed, dismiss] = useState(""),
    [provider, P] = useState(""),
    [choice, setChoice] = useState(""),
    [mcp, M] = useState(""),
    [device, V] = useState(""),
    [change, C] = useState(false),
    [busy, U] = useState(false),
    [progress, G] = useState("");
  const draft = "relay:" + state?.login + ":" + chat;
  const [usageBar, setUsageBar] = useState<HTMLDivElement | null>(null);
  const [compose, openCompose] = useUrlTab("", ["", "open"], "compose", ["composeTab", "focusTab"]);
  const [memo, setMemo] = useState<Memo>();
  const allowNotes = state?.role === "admin" && state.policy.memory;
  const runIds = rows.map((row) => row.key);
  const [inspect, inspectRun] = useUrlTab("", runIds, "run", ["runTab", "reportFile", "callStatus"]);
  const [studio, showStudio] = useUrlTab("", ["new", ...runIds], "studio", ["studioTab"]);
  const [palette, showPalette] = useState(false);
  const [routerJump, jump] = useState(0);
  useHotkey("Mod+Shift+P", () => showPalette(true), { ignoreInputs: false });
  const [skill, setSkill] = useState("");
  function chooseSkill(id: string) {
    setSkill(id);
    if (id) {
      C(false);
      localStorage.setItem(draft + ":skill", id);
    } else localStorage.removeItem(draft + ":skill");
  }
  const enabled = state?.skills.filter((s) => s.enabled) ?? [];
  const [mentions, setMentions] = useState<Mention[]>([]);
  function updateMentions(next: Mention[]) {
    setMentions(next);
    if (next.length) {
      C(false);
      localStorage.setItem(draft + ":mentions", JSON.stringify(next));
    } else localStorage.removeItem(draft + ":mentions");
  }
  const [agentInput, AgentInput] = useState("");
  const [agentSource, sourceForAgent] = useState<Row[]>([]);
  const [files, Files] = useState<
    { key: string; name: string; image: boolean; preview: string }[]
  >([]);
  const picker = useRef<HTMLInputElement>(null);
  async function attach(file?: File) {
    if (provider === "local-codex") {
      E(
        t(
          "Select an API provider to attach files.",
          "برای پیوست فایل، یک ارائه‌دهندهٔ API انتخاب کنید.",
        ),
      );
      return;
    }
    if (!file || files.length >= 3 || file.size > 4000000) throw Error("size");
    const r = await fetch("/api/files", {
      method: "POST",
      headers: { "X-Relay": "1", "X-Name": encodeURIComponent(file.name) },
      body: file,
    });
    if (!r.ok) throw Error("format");
    const f = await r.json();
    Files((old) => [...old, f]);
  }
  const main = useRef<HTMLElement>(null);
  const [results, Results] = useState<State["chats"]>([]),
    [more, More] = useState(""),
    [older, Older] = useState(true);
  useEffect(() => {
    if (!state) return;
    let alive = true;
    const timeout = setTimeout(
      () =>
        api("history?kind=chat&q=" + encodeURIComponent(query))
          .then((r) => {
            if (alive) {
              Results(r.items);
              More(r.next);
            }
          })
          .catch(fail),
      query ? 250 : 0,
    );
    return () => {
      alive = false;
      clearTimeout(timeout);
    };
  }, [state, query]);
  const allChats = Array.from(
    new Map(
      [...(state?.chats ?? []), ...results].map((x) => [x.key, x]),
    ).values(),
  );
  const titleFor = (item: Chat) =>
    item.title ||
    (item.titleMode === "generating"
      ? t("Writing title…", "در حال ساخت عنوان…")
      : t("Untitled chat", "گفت‌وگوی بدون عنوان"));
  const recent = useRef("");
  useEffect(() => {
    if (section === "chat") recent.current = chat;
  }, [section, chat]);
  const current = allChats.find((x) => x.key === chat);
  async function previous(rows: Row[], id: string) {
    if (!rows.length) return [];
    return (await api("chats/" + id + "?before=" + rows[0].cursor)) as Row[];
  }
  const [prefs, setPrefs] = useState<Selection>(() => choices(""));
  const models = state ? visibleProviders(state, prefs) : [],
    servers =
      state?.profiles
        .filter((x) => x.adapter === "mcp")
        .map((p, _, list) =>
          list.some((x) => x.key !== p.key && x.name === p.name)
            ? { ...p, name: p.name + " · " + p.key.slice(0, 8) }
            : p,
        ) ?? [];
  const selected = models.find((x) => x.key === provider);
  const activeModel =
    choice && selected && ids(selected).includes(choice)
      ? choice
      : selected?.model;
  const devices = servers.find((x) => x.key === mcp)?.devices ?? [];
  const running = rows.find((x) => x.status === "running");
  function go(section = "chat", id?: string, branch?: string) {
    setReplying(undefined);
    if (innerWidth < 761) Side(false);
    if (!wide) setPanel(false);
    C(false);
    E("");
    void navigate({
      to: "/$section/{-$id}/{-$branch}",
      params: { section, id, branch },
    });
  }
  function fail(e: unknown) {
    if (e instanceof Error && e.message === "401") {
      clearLiveSession();
      S(null);
    }
    E(
      t(
        "Request failed. Check access and settings.",
        "درخواست انجام نشد. دسترسی و تنظیمات را بررسی کنید.",
      ),
    );
  }
  const cache = useRef<Awaited<ReturnType<typeof restoreLiveSession>> | null>(null);
  async function reload() {
    const { liveCacheKey, ...s }: State = await api("state");
    cache.current = await restoreLiveSession(s.login, s.role, liveCacheKey);
    S(s);
    const saved = choices(s.login);
    setPrefs(saved);
    const available = visibleProviders(s, saved);
    if (!provider || !available.some((x) => x.key === provider)) {
      const item = preferred(available, saved);
      P(item.key);
      setChoice(item.model);
    }
    const server = s.profiles.find((x) => x.adapter === "mcp");
    const currentServer = s.profiles.find(
      (x) => x.key === mcp && x.adapter === "mcp",
    );
    if (!currentServer) {
      M(server?.key ?? "");
      V(server?.key === "lab" ? "lab-edge" : "");
      C(false);
    } else if (device && !currentServer.devices.includes(device)) {
      V("");
      C(false);
    }
    if (path === "/") go("dashboard");
  }
  useEffect(() => {
    reload().catch(() => S(null));
    const handler = (event: PromiseRejectionEvent) => {
      event.preventDefault();
      fail(event.reason);
    };
    window.addEventListener("unhandledrejection", handler);
    return () => window.removeEventListener("unhandledrejection", handler);
  }, []);
  useEffect(() => {
    let live = true;
    Files([]);
    R([]);
    setReplying(undefined);
    Older(true);
    T(localStorage.getItem(draft) ?? "");
    setSkill(localStorage.getItem(draft + ":skill") ?? "");
    try {
      const cached = JSON.parse(
        localStorage.getItem(draft + ":mentions") ?? "[]",
      );
      setMentions(
        Array.isArray(cached)
          ? cached.filter(
              (g) =>
                typeof g?.mcp === "string" &&
                Array.isArray(g.devices) &&
                Array.isArray(g.tools) &&
                [...g.devices, ...g.tools].every((x) => typeof x === "string"),
            )
          : [],
      );
    } catch {
      setMentions([]);
    }
    G("");
    if (!chat && state && (prefs.key || settings || !selected)) {
      const item = preferred(models, prefs);
      P(item.key);
      setChoice(item.model);
    }
    if (chat && state)
      api("chats/" + chat)
        .then((x) => {
          if (live) {
            R(x);
            const anchor = location.hash.slice(1);
            if (anchor && x.some((r: Row) => r.key === anchor))
              requestAnimationFrame(() =>
                document
                  .getElementById(anchor)
                  ?.scrollIntoView({ block: "start" }),
              );
            const config = x.at(-1)?.config;
            if (config) {
              P(config.provider);
              setChoice(config.model ?? "");
              M(config.mentions?.[0]?.mcp ?? config.mcp);
              V(config.mentions?.[0]?.devices[0] ?? config.devices[0] ?? "");
            }
          }
        })
        .catch(fail);
    return () => {
      live = false;
    };
  }, [chat, state?.login]);
  useEffect(() => {
    if (!running) return;
    let active = true;
    const stream = new EventSource("/api/runs/" + running.key + "/events");
    let timeline: Row["timeline"] = [];
    let evidence: Row["evidence"] = [];
    stream.onmessage = async (e) => {
      const data = JSON.parse(e.data);
      if (data.type === "progress") {
        G(String(data.n));
        return;
      }
      if (data.type === "evidence") {
        evidence = [...evidence, data];
        G("");
      }
      if (
        [
          "phase",
          "call",
          "usage",
          "approval",
          "unavailable",
          "comparison",
        ].includes(data.type)
      )
        timeline = [...timeline, data];
      if (data.type === "approval") void reload().catch(fail);
      const snapshot = {
        timeline,
        evidence,
        ...(data.type === "text" ? { output: data.output } : {}),
      };
      if (data.type !== "end")
        R((old) =>
          old.map((x) => (x.key === running.key ? { ...x, ...snapshot } : x)),
        );
      if (data.type === "end") {
        stream.close();
        G("");
        const completed = await api("chats/" + chat);
        if (!active) return;
        R(completed);
        await reload();
      }
    };
    return () => {
      active = false;
      stream.close();
    };
  }, [running?.key, chat]);
  function draftText(v: string) {
    T(v);
    localStorage.setItem(draft, v);
  }
  function appendSpeech(value: string) {
    const current = localStorage.getItem(draft) ?? text;
    draftText((current.trim() ? current + " " : "") + value);
  }
  async function send(
    input: string,
    parent = branch || rows.at(-1)?.key || "",
    voice = false,
    utterance?: string,
    voiceSession?: string,
    groups = mentions,
    chosen = skill,
    replyTo: ReplyTarget | null = voice ? null : replying ?? null,
  ) {
    if (busy || running || !input.trim() || !provider) return;
    if (!selected) {
      E(
        t(
          "Reconnect the provider or select another model.",
          "اتصال را بررسی کنید یا مدل دیگری انتخاب کنید.",
        ),
      );
      return;
    }
    const activeSkill = enabled.find((s) => s.id === chosen);
    if (
      chosen &&
      (!activeSkill ||
        (!groups.length && !device) ||
        !selected.tools ||
        files.length ||
        change)
    ) {
      E(
        t(
          "Select an enabled skill, a router and a tool-enabled model in read-only mode without files.",
          "یک مهارت فعال، روتر و مدل دارای ابزار در حالت فقط خواندنی و بدون فایل انتخاب کنید.",
        ),
      );
      return;
    }
    if (groups.length) {
      if (!selected.tools || files.length || change) {
        E(
          t(
            "Mentions require a tool-enabled model, read-only mode and no attachments.",
            "برای منشن، یک مدل دارای ابزار و حالت فقط خواندنی را بدون پیوست انتخاب کنید.",
          ),
        );
        return;
      }
      if (
        readCount(
          groups.map((g) => ({
            ...g,
            tools: [...new Set([...g.tools, ...(activeSkill?.tools ?? [])])],
          })),
        ) > 8 ||
        groups.some(
          (g) =>
            !g.devices.length ||
            !servers.some(
              (p) =>
                p.key === g.mcp &&
                p.revision === g.revision &&
                g.devices.every((d) => p.devices.includes(d)),
            ),
        )
      ) {
        E(
          t(
            "Review the mentioned routers and tools before sending.",
            "روترها و ابزارهای منشن‌شده را پیش از ارسال بررسی کنید.",
          ),
        );
        return;
      }
    }
    if (provider === "local-codex" && files.length) {
      E(
        t(
          "Remove attachments before using ChatGPT Plan.",
          "پیش از استفاده از ChatGPT Plan پیوست‌ها را بردارید.",
        ),
      );
      return;
    }
    if (
      files.some((f) => f.image) &&
      !(
        selected.models?.find((m) => m.id === activeModel)?.images ??
        selected.vision
      )
    ) {
      E(t("Select a vision model", "مدل دارای بینایی انتخاب کنید"));
      return;
    }
    if (
      files.length &&
      !confirm(
        t("Send reviewed content to ", "ارسال محتوای بازبینی‌شده به ") +
          selected?.name +
          "?",
      )
    )
      return;
    U(true);
    E("");
    try {
      const target = chat || (await api("chats", {})).key;
      await api("chats/" + target + "/runs", {
        key: utterance ?? crypto.randomUUID(),
        skill: chosen || undefined,
        voiceSession,
        parent: chat ? parent : "",
        replyTo: chat && replyTo ? replyTo : undefined,
        input,
        provider,
        model: activeModel || undefined,
        plan: tuning(selected, activeModel ?? "", prefs)?.options,
        ...(groups.length
          ? { mentions: groups }
          : { mcp, devices: device ? [device] : [] }),
        files: files.map((f) => f.key),
        voice,
        change,
      });
      draftText("");
      setReplying(undefined);
      chooseSkill("");
      updateMentions([]);
      Files([]);
      C(false);
      if (!chat || branch) go("chat", target);
      R(await api("chats/" + target));
      await reload();
    } catch (e) {
      fail(e);
    } finally {
      U(false);
    }
  }
  async function mutate(url: string, data?: object, method?: string) {
    await api(url, data, method);
    await reload();
  }

  const focus = () => main.current?.querySelector<HTMLElement>(".op-find input, textarea")?.focus();
  useHotkey("Mod+Shift+O", () => go(), { ignoreInputs: true });
  useHotkey(
    "Mod+K",
    () => {
      if(section!=="chat"){showPalette(true);return}
      if (!wide && panel) closePanel();

      Side(true);
      setTimeout(
        () => document.querySelector<HTMLInputElement>("aside input")?.focus(),
        50,
      );
    },
    { ignoreInputs: true },
  );
  useHotkey(
    "Mod+B",
    () => {
      if (!wide && panel) closePanel();
      Side(!side);
    },
    { ignoreInputs: true },
  );
  useHotkey("/", focus, { ignoreInputs: true });
  useHotkey(
    "Escape",
    () => {
      if (innerWidth < 761) Side(false);
      if (panel && !wide) closePanel();
      E("");
    },
    { ignoreInputs: true },
  );
  const titling = allChats.some(
    (c) =>
      c.titleMode === "generating" &&
      Date.now() - (c.titleStarted ?? 0) < 90000,
  );
  useEffect(() => {
    if (!titling) return;
    const timer = setTimeout(() => void reload().catch(fail), 1800);
    return () => clearTimeout(timer);
  }, [state, titling, results]);
  const [approving, setApproving] = useState(false);
  const watching = state?.approvals.some((x) =>
    ["confirm", "dispatched", "checking", "waiting", "reviewed"].includes(
      x.status,
    ),
  );
  useEffect(() => {
    if (!state || !(approving || watching || section === "approvals")) return;
    const handle = setInterval(
      () => {
        if (!document.hidden) void reload().catch(fail);
      },
      approving ? 700 : 4000,
    );
    return () => clearInterval(handle);
  }, [approving, watching, section, state?.login]);
  const modes = (
    <>
      <B variant="ghost" onClick={() => F(!fa)}>
        <Globe />
        {t("فارسی", "EN")}
      </B>
      <B
        variant="ghost"
        aria-label={t("Theme", "تم")}
        onClick={() => setTheme(dark ? "light" : "dark")}
      >
        {dark ? <Sun /> : <Moon />}
      </B>
    </>
  );
  const notice = error && (
    <div role="alert" onClick={() => E("")}>
      {error}
    </div>
  );
  if (state === undefined)
    return (
      <div className="login">
        <ShimmerText>Relay</ShimmerText>
      </div>
    );
  if (!state)
    return (
      <Lang.Provider value={t}>
        <SignIn
          preferences={preferences}
          onSignedIn={async () => {
            E("");
            await reload();
          }}
        />
      </Lang.Provider>
    );
  const firstRun = !chat && section==="chat" && !state.demo && state.role==="admin" && !state.setup?.dismissed && (state.setup || (!state.chats.length && !state.profiles.length));
  const history = (query ? results : allChats)
    .filter((x) => !!x.archived === arch)
    .sort((a, b) =>
      display.sort === "oldest" ? a.updated - b.updated : b.updated - a.updated,
    );
  const links = [
    ["chat", Bot, t("Chat", "گفت‌وگو")],
    ["dashboard", LayoutDashboard, t("Overview", "نمای شبکه")],
    ["live", LiveIcon, t("Live network","شبکهٔ زنده")],
    ["network", History, t("Network history", "تاریخچهٔ شبکه")],
    ["board", PanelsRightBottom, t("Canvas", "بوم")],
    ["devices", Router, t("Devices", "روترها")],
    ["approvals", ShieldCheck, t("Approvals", "تأییدها")],
    [
      "agents",
      Workflow,
      t("Agents & schedules", "عامل‌ها و زمان‌بندی") +
        (state.notifications.some((n) => !n.seen) ? " •" : ""),
    ],
    ["skills", Blocks, t("Skills", "مهارت‌ها")],
    ["apps", Store, t("Apps", "برنامه‌ها")],
    ["operations", ListChecks, t("Operations","عملیات")],
    ["usage", Activity, t("Usage", "مصرف")],
    ["settings", Settings2, t("Settings", "تنظیمات")],
  ] as const;
  const navigation = links.map(([k, Icon, name]) => (
    <B
      variant="ghost"
      key={k}
      title={name}
      aria-label={name}
      className={
        k === section && !(settings && key === "providers") ? "active" : ""
      }
      aria-current={
        k === section && !(settings && key === "providers") ? "page" : undefined
      }
      onClick={() =>
        k === "chat"
          ? go("chat", allChats.find((c) => c.key === recent.current)?.key)
          : go(k)
      }
    >
      {k === section && !(settings && key === "providers") && (
        <motion.span
          aria-hidden
          layoutId="active-section"
          className="highlight"
          transition={{ duration: 0.32, ease: [0.22, 0.8, 0.2, 1] }}
        />
      )}
      <Icon />
      <span>{name}</span>
      {k === "agents" && state.notifications.some((n) => !n.seen) && (
        <i className="unseen" />
      )}
    </B>
  ));
  const rail = (
    <div
      className="rail"
      role="navigation"
      aria-label={t("Workspace", "فضای کاری")}
    >
      <ScrollArea className="routes-area"><div className="routes">
        <B
          variant="ghost"
          title={t("Commands · ⌘⇧P", "فرمان‌ها · ⌘⇧P")}
          aria-label={t("Commands", "فرمان‌ها")}
          onClick={() => showPalette(true)}
        >
          <CommandIcon />
        </B>
        {navigation.slice(0, -1)}
        <B
          variant="ghost"
          title={t("Providers", "ارائه‌دهندگان")}
          aria-label={t("Providers", "ارائه‌دهندگان")}
          className={
            settings && key === "providers"
              ? "provider-shortcut active"
              : "provider-shortcut"
          }
          aria-current={settings && key === "providers" ? "page" : undefined}
          onClick={() => go("settings", "providers")}
        >
          <Sparkles />
        </B>
      </div></ScrollArea>
      <div className="utilities">
        {linked && <PlanRail plan={plan} usage={() => go("usage")} />}
        {modes}
        {navigation.at(-1)}
        <div title={state.login} className="account">
          <Avatar size={32} name={state.login} color="#8256de" />
          <B
            variant="ghost"
            aria-label={t("Sign out", "خروج")}
            title={t("Sign out of this session", "خروج از این نشست")}
            onClick={() => signOut("current").catch(fail)}
          >
            <LogOut />
          </B>
        </div>
      </div>
    </div>
  );
  function savePrefs(next: Selection) {
    if (!state) return;
    localStorage.setItem(
      "relay:" + state.login + ":providers",
      JSON.stringify(next),
    );
    setPrefs(next);
  }
  const modelMenu = selected && (
    <Models
      providers={models}
      prefs={prefs}
      updatePrefs={savePrefs}
      manage={() => go("settings", "providers")}
      account={plan.data?.email.split("@")[0]}
      selected={selected}
      model={activeModel ?? ""}
      disabled={!!running || busy}
      select={(k, v) => {
        P(k);
        setChoice(v);
        C(false);
      }}
    />
  );
  const Page = settings ? "div" : ScrollArea;
  const historyVisible = side && (section === "chat" || mobile);
  const head = branch || rows.at(-1)?.key || current?.head;
  const visible: Row[] = [];
  let node = rows.find((x) => x.key === head) ?? rows.at(-1);
  while (node && visible.length < rows.length) {
    visible.unshift(node);
    const parent = node.parent;
    node = rows.find((x) => x.key === parent);
  }
  const last = visible.at(-1);
  const source = replying && rows.find((r) => r.key === replying.key);
  const hint = last && last.key === head && last.status === "done" &&
    !last.interrupted && last.key !== dismissed && !replying && !change &&
    !skill && !files.length && !mentions.length ? last.suggestion : undefined;
  const replyLabel = (ref: ReplyTarget) => ref.role === "user"
    ? t("Your question", "پرسش شما") : t("Relay’s answer", "پاسخ Relay");
  function replyToMessage(key: string, role: ReplyTarget["role"]) {
    setReplying({ key, role });
    main.current?.querySelector<HTMLTextAreaElement>(".composer textarea")?.focus();
  }
  const latest = visible
    .flatMap((row) =>
      row.evidence.filter((e) => (e.mcp ?? row.config.mcp) === mcp),
    )
    .findLast((e) => e.device === device);
  const studioPane = ((section === "chat" && studio) || section === "board") && (
    <Suspense fallback={null}>
      <Studio
        key={studio || "board/" + key}
        {...{ servers, models, mcp, device, rows }}
        modelMenu={modelMenu}
        generator={
          selected && activeModel && selected.tools
            ? {
                provider: selected.key,
                revision: selected.revision,
                model: activeModel,
                plan: tuning(selected, activeModel, prefs)?.options,
              }
            : undefined
        }
        row={rows.find((r) => r.key === studio)}
        standalone={section === "board"}
        fromDashboard={section === "board" && key === "create"}
        readonly={state.role === "viewer"}
        close={() =>
          section === "board" && key === "create"
            ? go("dashboard")
            : section === "board"
              ? go("chat", recent.current || undefined)
              : showStudio("")
        }
        jump={(r) => {
          showStudio("");
          P(r.config.provider);
          setChoice(r.config.model ?? "");
          M(r.config.mentions?.[0]?.mcp ?? r.config.mcp);
          V(r.config.mentions?.[0]?.devices[0] ?? r.config.devices[0] ?? "");
          C(false);
          go("chat", chat, r.key);
          focus();
        }}
        draft={(v) => {
          draftText(text.trim() ? text + "\n" + v : v);
          showStudio("");
          C(false);
          focus();
        }}
      />
    </Suspense>
  );

  function selectDevice(d: string) {
    V(d);
    C(false);
    if (!wide && panel) closePanel();
  }
  const expanded = panel === "expanded";
  const resources = latest?.value.match(
    /^CPU (?<cpu>\d{1,3}%) · uptime (?<uptime>[\w:.-]+)(?: · RAM used (?<memory>.+) \((?<percent>[\d.]+%)\))?$/,
  )?.groups;
  const context = (
    <>
      <div className="context-bar row">
        <h2 id="scope">
          <Cable />
          {t("Network context", "شبکهٔ گفت‌وگو")}
        </h2>
        <B
          variant="ghost"
          aria-label={
            expanded
              ? t("Restore panel", "بازگرداندن اندازهٔ پنل")
              : t("Maximize panel", "بزرگ کردن پنل")
          }
          onClick={() => setPanel(expanded ? "open" : "expanded")}
        >
          {expanded ? <Minimize2 /> : <Maximize2 />}
        </B>
        <B
          variant="ghost"
          aria-label={t("Close context", "بستن پنل")}
          onClick={closePanel}
        >
          <X />
        </B>
      </div>
      <ScrollArea className="context-area">
        <div className="context-inner">
          {servers.length ? (
            <Pick
              label="MCP"
              value={mcp}
              options={servers.map((s) => [s.key, s.name])}
              set={(k) => {
                M(k);
                V("");
                C(false);
              }}
            />
          ) : (
            <B onClick={() => go("settings", "mcp")}>
              {t("Set up MCP", "تنظیم MCP")}
            </B>
          )}
          <div className="subhead">
            {t("Routers", "روترها")}{" "}
            <span>{devices.length.toLocaleString(fa ? "fa" : "en")}</span>
          </div>
          <div className="nodes">
            {devices.map((d) => (
              <B
                key={d}
                variant="ghost"
                aria-pressed={device === d}
                onClick={() => selectDevice(d)}
              >
                <Router />
                <bdi>{d}</bdi>
                {device === d && (
                  <motion.span layoutId="target">
                    <Check />
                  </motion.span>
                )}
              </B>
            ))}
            {!devices.length && (
              <small>
                {t("No routers configured", "روتری تعریف نشده است")}
              </small>
            )}
          </div>
          <B className="inspect" variant="ghost" onClick={() => go("devices")}>
            {t("Inspect devices", "بررسی روترها")}
            <ArrowRight />
          </B>
          <div
            className="snapshot"
            key={latest?.ref || device}
            aria-live="polite"
          >
            <div className="row">
              <History />
              {t("Latest evidence", "آخرین شواهد")}
            </div>
            {visible.length > 0 && !latest && <Chassis route={device} />}
            {latest ? (
              <>
                <div className="snapshot-meta">
                  <bdi>{latest.device}</bdi>
                  <time dateTime={latest.at}>{date(latest.at)}</time>
                </div>
                {resources ? (
                  <div className="resources">
                    <div className="resource-load">
                      <div role="img" aria-label={"CPU " + resources.cpu}>
                        <CpuReading value={latest.value} />
                      </div>
                      {resources.memory && (
                        <div className="resource-memory">
                          <small>{t("Memory", "حافظه")}</small>
                          <strong dir="ltr">{resources.percent}</strong>
                          <small dir="ltr">{resources.memory}</small>
                        </div>
                      )}
                    </div>
                    <div className="resource-uptime">
                      <small>{t("Uptime", "مدت روشن‌بودن")}</small>
                      <Elapsed raw={resources.uptime} context />
                    </div>
                  </div>
                ) : (
                  <pre>
                    <Reading text={latest.value} />
                  </pre>
                )}
                <code>{latest.tool}</code>
              </>
            ) : (
              <p>
                {device
                  ? t(
                      "Router checks in this conversation will appear here.",
                      "نتیجهٔ بررسی‌های این روتر در گفت‌وگو اینجا نمایش داده می‌شود.",
                    )
                  : t(
                      "Select a router to see its checks in this chat.",
                      "برای دیدن بررسی‌های این گفت‌وگو روتر را انتخاب کنید.",
                    )}
              </p>
            )}
          </div>
        </div>
      </ScrollArea>
    </>
  );
  const statusName = (s: string) =>
    fa
      ? ((
          {
            done: "انجام شد",
            failed: "ناموفق",
            stale: "منقضی یا تغییر یافته",
            waiting: "منتظر تأیید بالادستی",
            reviewed: "تأیید نفر دوم",
            confirm: "تأیید درخواست سرور",
            expired: "منقضی",
            verified: "راستی‌آزمایی شد",
            unknown: "نامشخص",
            proposed: "پیشنهاد",
            cancelled: "لغو شد",
            denied: "غیرمجاز",
            dispatched: "ارسال شد",
            checking: "بررسی",
            rejected: "رد شد",
            review: "منتظر تأیید",
          } as Record<string, string>
        )[s] ?? s)
      : s;
  async function decide(a: Plan, approve: boolean) {
    if (approving) return;
    setApproving(true);
    try {
      await mutate("approvals/" + a.key + "/decision", { approve });
      if (chat) R(await api("chats/" + chat));
    } finally {
      setApproving(false);
    }
  }
  const review = (a: Plan) => (
    <section key={a.key} className="review">
      <ToolApproval
        className="plan approval"
        defaultOpen={a.status === "proposed"}
        status={
          a.status === "proposed"
            ? approving
              ? "approving"
              : "pending"
            : a.status === "verified"
              ? "complete"
              : a.status === "reviewed"
                ? "approved"
                : ["failed", "unknown", "stale"].includes(a.status)
                  ? "error"
                  : ["denied", "rejected", "expired", "cancelled"].includes(
                        a.status,
                      )
                    ? "denied"
                    : "running"
        }
        title={
          <>
            <bdi>{a.device}</bdi> ·{" "}
            {t("Change router identity", "تغییر نام روتر")}
          </>
        }
        tool={a.tool}
        description={
          <>
            <span className="identity-diff">
              <span>
                <small>{t("Before", "نام قبلی")}</small>
                <bdi>{a.before}</bdi>
              </span>
              <ArrowRight />
              <span>
                <small>{t("Proposed", "نام پیشنهادی")}</small>
                <bdi>{a.name}</bdi>
              </span>
            </span>
            {t(
              "The identity is verified after writing. Restoring it requires another approved change.",
              "نام پس از ثبت بررسی می‌شود. بازگردانی به تأیید دیگری نیاز دارد.",
            )}
          </>
        }
        parameters={[
          {
            id: "args",
            label: t("Arguments", "پارامترها"),
            value: <ScrollArea axis="both" className="max-h-[300px]" dir="ltr"><pre>{JSON.stringify(a.args, null, 2)}</pre></ScrollArea>,
          },
          ...(a.status === "proposed"
            ? [
                {
                  id: "expires",
                  label: t("Expires", "انقضا"),
                  value: date(new Date(a.expires).toISOString()),
                },
              ]
            : []),
        ]}
        labels={{
          approve: t("Approve change", "تأیید تغییر"),
          deny: t("Reject", "رد"),
          details: t("View details", "جزئیات"),
          status:
            approving && a.status === "proposed"
              ? t("Submitting", "در حال ثبت")
              : statusName(a.status),
        }}
        onApprove={() => void decide(a, true)}
        onDeny={() => void decide(a, false)}
      />
      {a.observation && (
        <p>
          {date(a.observation.at)} · <Reading text={a.observation.value} />
        </p>
      )}
      {a.request && (
        <p>
          <bdi>{a.request}</bdi> ·{" "}
          {a.localReview
            ? t(
                "Independent Relay approval required.",
                "تأیید کاربر دوم در Relay لازم است.",
              )
            : t(
                "Verify this request in the MCP dashboard before continuing.",
                "پیش از ادامه، همین درخواست را در داشبورد MCP بررسی کنید.",
              )}
        </p>
      )}
      {a.owner && (
        <>
          <strong>
            {t("Independent review", "بازبینی مستقل")} · {a.owner}
          </strong>
          <div className="row">
            {[false, true].map((approve) => (
              <B
                key={String(approve)}
                onClick={() =>
                  mutate("approvals/" + a.key + "/review", {
                    approve,
                    request: a.request,
                  })
                }
              >
                {approve
                  ? t("Dashboard approval checked", "تأیید داشبورد بررسی شد")
                  : t("Reject", "رد")}
              </B>
            ))}
          </div>
        </>
      )}
      {a.status === "confirm" && a.challenge && (
        <div className="row">
          {[false, true].map((approve) => (
            <B
              key={String(approve)}
              onClick={() =>
                mutate("approvals/" + a.key + "/confirmation", {
                  approve,
                  challenge: a.challenge,
                })
              }
            >
              {approve
                ? t("Confirm upstream action", "تأیید عملیات سرور")
                : t("Decline", "رد")}
            </B>
          ))}
        </div>
      )}
      {a.status === "reviewed" && (
        <B
          disabled={approving}
          onClick={async () => {
            setApproving(true);
            try {
              await mutate("approvals/" + a.key + "/resume", {});
            } finally {
              setApproving(false);
            }
          }}
        >
          {t(
            "Continue approved request once",
            "ادامه درخواست تأییدشده برای یک بار",
          )}
        </B>
      )}
      {a.status === "unknown" && (
        <B onClick={() => mutate("approvals/" + a.key + "/reconcile", {})}>
          {t("Read current identity", "خواندن نام کنونی")}
        </B>
      )}
    </section>
  );
  return (
    <Lang.Provider value={t}>
      <LiveSession.Provider value={cache.current}>
      <Interface fa={fa} reduce={display.reduce}>
        {palette && (
          <CommandPalette
            source={servers.find(s=>s.key===mcp)}
            inspect={d=>{selectDevice(d);go("operations","explorer")}}
            knowledge={()=>go("settings","intelligence")}
            close={() => showPalette(false)}
            groups={[
              {
                name: t("Routers", "روترها"),
                items: servers.flatMap((s) =>
                  s.devices.map((d) => ({
                    id: s.key + " " + d,
                    icon: <Router />,
                    title: d,
                    detail: s.name,
                    open: () => {
                      M(s.key);
                      selectDevice(d);
                      jump((n) => n + 1);
                      go("network");
                    },
                  })),
                ),
              },
              {
                name: t("Pages", "صفحه‌ها"),
                items: links.map(([k, Icon, name]) => ({
                  id: k,
                  keyword: k,
                  icon: <Icon />,
                  title: name,
                  open: () => go(k),
                })),
              },
              {
                name: t("Chats", "گفت‌وگوها"),
                items: allChats.map((c) => ({
                  id: c.key,
                  icon: <Peer id={c.key} />,
                  title: titleFor(c),keyword:c.preview,
                  detail: new Date(c.updated).toLocaleDateString(fa ? "fa-IR" : "en-GB", {day:"numeric",month:"short"}),
                  open: () => go("chat", c.key),
                })),
              },
              {
                name: t("Operations", "عملیات"),
                items: operationCatalog(t, { go, state }).flatMap((group) =>
                  group.items.flatMap(({ id, Icon, label, keywords, open, restricted }) =>
                    !open || restricted ? [] : [{
                      id: "ops-" + id,
                      icon: <Icon />,
                      title: label,
                      keyword: keywords,
                      detail: group.label,
                      category: group.key,
                      open,
                    }],
                  ),
                ),
              },
              {name:t("Skills","مهارت‌ها"),items:state.skills.map(s=>({id:"skill-"+s.id,icon:<ListChecks/>,title:t(s.name,s.fa),keyword:[s.name,s.fa,...s.tools].join(" "),detail:s.enabled?t("Use in chat","استفاده در چت"):t("Open catalog","فهرست"),open:()=>{if(s.enabled){chooseSkill(s.id);go("chat")}else go("skills")}}))},
            ]}
          />
        )}
        {allowNotes && memo && (
          <MemoryDialog
            memo={memo}
            servers={servers}
            mcp={mcp}
            device={device}
            close={() => setMemo(undefined)}
            saved={(receipt) =>
              R((old) =>
                old.map((r) =>
                  r.key === memo.row?.key
                    ? {
                        ...r,
                        config: {
                          ...r.config,
                          memoryReceipts: [
                            ...(r.config.memoryReceipts ?? []).filter(
                              (x) =>
                                x.id !== receipt.id ||
                                x.mcp !== receipt.mcp ||
                                x.device !== receipt.device ||
                                x.suggestion !== receipt.suggestion,
                            ),
                            receipt,
                          ],
                        },
                      }
                    : r,
                ),
              )
            }
          />
        )}
        <div
          className="shell"
          style={
            sidebarWidth
              ? ({
                  "--sidebar-width": sidebarWidth + "px",
                } as React.CSSProperties)
              : undefined
          }
          data-section={section}
          data-preview={display.previews}
          data-compact={display.compact}
          data-tint={display.accent && display.bubbles}
          data-backdrop={display.backdrop}
          data-size={display.size}
          data-spacing={display.spacing}
        >
          {!mobile && rail}
          {historyVisible && (
            <>
              <div className="veil" onClick={() => Side(false)} />
              <aside
                aria-label={t("Navigation", "منو")}
                onKeyDown={(e) => {
                  if (e.key === "Escape" && mobile) Side(false);
                }}
              >
                {mobile && rail}
                <div className="side-inner">
                  <div className="history-head">
                    {!mobile && (
                      <>
                        <B
                          variant="ghost"
                          aria-label={t("Back", "قبلی")}
                          onClick={() => router.history.back()}
                        >
                          <ArrowLeft />
                        </B>
                        <B
                          variant="ghost"
                          aria-label={t("Forward", "بعدی")}
                          onClick={() => router.history.forward()}
                        >
                          <ArrowRight />
                        </B>
                      </>
                    )}
                    <B
                      variant="ghost"
                      autoFocus={mobile}
                      aria-label={t("Hide sidebar", "بستن منو")}
                      onClick={() => Side(false)}
                    >
                      <PanelLeft />
                    </B>
                  </div>
                  <div className="history-actions">
                    <div className="search">
                      <Search />
                      <Input
                        aria-label={t("Search", "جست‌وجو")}
                        placeholder={t("Search chats", "جست‌وجو")}
                        value={query}
                        onChange={Q}
                      />
                      <Kbd keys={["mod", "K"]} />
                    </div>
                    <B
                      className="new"
                      aria-label={t("New chat", "گفت‌وگوی جدید")}
                      title={t("New chat", "گفت‌وگوی جدید")}
                      onClick={() => {
                        Q("");
                        setFolder("all");
                        go();
                      }}
                    >
                      <Plus />
                    </B>
                  </div>
                  <div className="history-filter">
                    <B
                      variant="ghost"
                      aria-pressed={!arch}
                      onClick={() => setFolder("all")}
                    >
                      {t("All", "همه")}
                    </B>
                    <B
                      variant="ghost"
                      aria-pressed={arch}
                      onClick={() => setFolder("archive")}
                    >
                      <Archive />
                      {t("Archive", "بایگانی")}
                    </B>
                    <B
                      variant="ghost"
                      aria-label={t("Folder", "پوشه")}
                      onClick={async () => {
                        const name = await ask(t("New folder", "پوشهٔ جدید"));
                        if (name) return mutate("folders", { name });
                      }}
                    >
                      <FolderPlus />
                    </B>
                  </div>
                  <ScrollArea className="history-area">
                    <nav>
                      {!history.length && (
                        <small className="empty-list">
                          {!query && (
                            <GhostedChat
                              className="empty-chat"
                              label={t("No conversations", "بدون گفت‌وگو")}
                            />
                          )}
                          {query
                            ? t("No matches", "نتیجه‌ای نیست")
                            : t(
                                "No conversations yet",
                                "هنوز گفت‌وگویی ندارید",
                              )}
                        </small>
                      )}
                      {[
                        { key: "pin", name: t("Pinned", "سنجاق‌شده") },
                        ...state.folders,
                        ...Array.from(
                          new Set(
                            history
                              .filter((x) => !x.folder && !x.pinned)
                              .map((x) =>
                                new Date(x.updated).toLocaleDateString(
                                  fa ? "fa-IR" : "en-GB",
                                ),
                              ),
                          ),
                          (name) => ({ key: "", name }),
                        ),
                      ].map((f) => {
                        const items = history.filter(
                          (x) =>
                            (x.pinned ? "pin" : x.folder || "") === f.key &&
                            (f.key ||
                              new Date(x.updated).toLocaleDateString(
                                fa ? "fa-IR" : "en-GB",
                              ) === f.name),
                        );
                        if (!items.length && (!f.key || f.key === "pin"))
                          return null;
                        return (
                          <div key={f.key || f.name}>
                            <div className="row">
                              <small>{f.name}</small>
                              {f.key && f.key !== "pin" && (
                                <B
                                  variant="ghost"
                                  aria-label={t("Remove folder", "حذف پوشه")}
                                  onClick={() =>
                                    mutate(
                                      "folders/" + f.key,
                                      undefined,
                                      "DELETE",
                                    )
                                  }
                                >
                                  <Trash2 />
                                </B>
                              )}
                            </div>
                            <AISidebar
                              activeId={chat}
                              items={items.map((x) => ({
                                kind: "file",
                                id: x.key,
                                label: titleFor(x),
                              }))}
                              onActiveChange={(id) => go("chat", id)}
                              renderIcon={({ id }) => {
                                const item = items.find((x) => x.key === id);
                                if (!item) return null;
                                return (
                                  <>
                                    {id === chat && !display.reduce ? (
                                      <ActivePeer id={id} />
                                    ) : (
                                      <Peer id={id} />
                                    )}
                                    <time>
                                      {new Date(
                                        item.updated,
                                      ).toLocaleTimeString(
                                        t("en-GB", "fa-IR"),
                                        {
                                          hour: "2-digit",
                                          minute: "2-digit",
                                        },
                                      )}
                                    </time>
                                    <span dir="auto" className="preview">
                                      {item.preview ||
                                        (item.head
                                          ? t("Conversation", "گفت‌وگو")
                                          : t("New chat", "گفت‌وگوی جدید"))}
                                    </span>
                                  </>
                                );
                              }}
                              onRename={(x, title) =>
                                mutate("chats/" + x.id, { title }, "PATCH")
                              }
                              renderMenu={({ id }, actions) => (
                                <div
                                  className="conversation-actions"
                                  onClick={(e) => e.stopPropagation()}
                                  onKeyDown={(e) => e.stopPropagation()}
                                >
                                  <B variant="ghost" onClick={actions.rename}>
                                    <PenLine />
                                    {t("Rename", "تغییر عنوان")}
                                  </B>
                                  <B
                                    variant="ghost"
                                    onClick={() => {
                                      actions.close();
                                      go("manage", id);
                                    }}
                                  >
                                    <Settings2 />
                                    {t("Manage chat", "مدیریت چت")}
                                  </B>
                                </div>
                              )}
                            />
                          </div>
                        );
                      })}
                      {more && (
                        <B
                          variant="ghost"
                          onClick={async () => {
                            const r = await api(
                              "history?kind=chat&before=" +
                                more +
                                "&q=" +
                                encodeURIComponent(query),
                            );
                            Results((v) => [...v, ...r.items]);
                            More(r.next);
                          }}
                        >
                          {t("Load older chats", "گفت‌وگوهای قدیمی‌تر")}
                        </B>
                      )}
                    </nav>
                  </ScrollArea>
                </div>
              </aside>
            </>
          )}
          {historyVisible && !mobile && (
            <div
              role="separator"
              aria-label={t("Resize sidebar", "تغییر عرض نوار کناری")}
              tabIndex={0}
              aria-orientation="vertical"
              aria-valuemin={235}
              aria-valuemax={500}
              aria-valuenow={
                sidebarWidth ||
                Math.round(Math.max(260, Math.min(381, innerWidth * 0.223)))
              }
              className="sidebar-resize"
              onKeyDown={(e) => {
                if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
                  e.preventDefault();
                  setWidth(
                    (e.currentTarget.previousElementSibling?.clientWidth ??
                      260) +
                      (e.key === "ArrowRight" ? 1 : -1) * (fa ? -16 : 16),
                  );
                }
              }}
              onDoubleClick={() => {
                resizeSidebar(0);
                localStorage.removeItem("relay:sidebar-width");
              }}
              onPointerDown={(e) =>
                e.currentTarget.setPointerCapture(e.pointerId)
              }
              onPointerMove={(e) => {
                if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                  const bounds =
                    e.currentTarget.previousElementSibling!.getBoundingClientRect();
                  setWidth(
                    fa ? bounds.right - e.clientX : e.clientX - bounds.left,
                  );
                }
              }}
            />
          )}
          <main ref={main} inert={mobile && side}>
            <header>
              {state.organization&&<strong title={state.organization.domain} className="truncate max-w-36"><span style={{color:state.organization.color}}>● </span>{state.organization.name}</strong>}
              {!historyVisible && (mobile || section === "chat") && (
                <B
                  variant="ghost"
                  aria-label={t("Menu", "منو")}
                  onClick={() => Side(true)}
                >
                  <Menu />
                </B>
              )}
              {!historyVisible && !mobile && section !== "chat" && (
                <>
                  <B
                    variant="ghost"
                    aria-label={t("Go back", "صفحهٔ قبل")}
                    onClick={() => router.history.back()}
                  >
                    <ArrowLeft />
                  </B>
                  <B
                    variant="ghost"
                    aria-label={t("Forward", "بعدی")}
                    onClick={() => router.history.forward()}
                  >
                    <ArrowRight />
                  </B>
                </>
              )}
              {settings && (
                <>
                  <B
                    className="close-settings"
                    variant="ghost"
                    aria-label={t("Close settings", "بستن تنظیمات")}
                    onClick={closeSettings}
                  >
                    <X />
                  </B>
                </>
              )}
              {section === "apps" && (
                <div className="apps-crumb">
                  <button onClick={() => go("apps")}>
                    {t("Apps", "برنامه‌ها")}
                  </button>
                  {key && (
                    <>
                      <AppChevron />
                      <bdi>
                        {key === "new"
                          ? t("Connect to a custom MCP", "اتصال به MCP سفارشی")
                          : state.apps?.find((a) => a.key === key)?.name}
                      </bdi>
                    </>
                  )}
                </div>
              )}
              {!settings && section !== "apps" && (
                <div className="location">
                  {section === "chat" && <Peer id={chat} />}
                  <span>
                    {section === "chat"
                      ? current
                        ? titleFor(current)
                        : t("New chat", "گفت‌وگوی جدید")
                      : (links.find(([k]) => k === section)?.[2] ??
                        t("Manage chat", "مدیریت چت"))}
                  </span>
                </div>
              )}
              {section === "chat" && !mobile && (
                <B
                  variant="ghost"
                  className="thread-new"
                  aria-label={t("New thread", "گفت‌وگوی تازه")}
                  onClick={() => go()}
                >
                  <Plus />
                </B>
              )}
              {["dashboard", "network", "live"].includes(section) && (
                <B variant="ghost" className="open-operations" onClick={() => go("operations")}>
                  <ListChecks />{t("All tools", "همهٔ ابزارها")}
                </B>
              )}
              {["dashboard", "network", "live"].includes(section) &&
                servers.length > 0 && (
                  <Pick
                    value={mcp}
                    options={servers.map((s) => [s.key, s.name])}
                    label="MCP"
                    set={(k) => {
                      M(k);
                      V("");
                      C(false);
                    }}
                  />
                )}
              {section === "chat" ? (
                <>
                  <Pick
                    value={device}
                    set={selectDevice}
                    options={[
                      ["", t("None", "بدون روتر")],
                      ...devices.map((d) => [d, d] as [string, string]),
                    ]}
                    label={t("Router", "روتر")}
                  />
                  <B
                    variant="ghost"
                    className={change ? "warn" : "read"}
                    disabled={
                      state.role === "viewer" ||
                      provider === "local-codex" ||
                      !!skill ||
                      !!mentions.length
                    }
                    onClick={() => C(!change)}
                  >
                    {change ? <ShieldAlert /> : <ShieldCheck />}
                    {change
                      ? t("Change", "تغییر")
                      : t("Read only", "فقط خواندن")}
                  </B>
                </>
              ) : null}
              {section === "usage" && <div className="usage-bar" ref={setUsageBar} />}
              {!settings && section !== "apps" && section !== "usage" && state.demo && (
                <small className="tag">
                  {mcp && mcp !== "lab"
                    ? provider === "demo"
                      ? t("Live MCP · Demo AI", "MCP واقعی · مدل دمو")
                      : t("Live MCP", "MCP واقعی")
                    : t("Local demo", "دموی محلی")}
                </small>
              )}
              {section === "chat" && !mobile && modelMenu}
              {section === "chat" && (
                <B
                  variant="ghost"
                  aria-label={t("Open studio", "استودیو")}
                  onClick={() => {
                    setPanel(false);
                    showStudio(studio ? "" : (visible.at(-1)?.key ?? "new"));
                  }}
                >
                  <PanelsRightBottom />
                </B>
              )}
              {current && (
                <B
                  variant="ghost"
                  aria-label={t("Manage chat", "مدیریت چت")}
                  onClick={() => go("manage", chat)}
                >
                  <Settings2 />
                </B>
              )}
              {section === "chat" && (
                <B
                  variant="ghost"
                  aria-label={t("Network context", "شبکهٔ گفت‌وگو")}
                  ref={toggle}
                  aria-expanded={!!panel}
                  onClick={() => {
                    showStudio("");
                    setPanel(panel ? false : "open");
                  }}
                >
                  <PanelRight />
                </B>
              )}
            </header>
            {notice}
            {section === "chat" || !section ? (
              <div className="chat-layout">
                <div className="conversation">
                  <MessageScroller
                    className="feed"
                    contentClassName="thread"
                    busy={!!running}
                    label={t("Conversation", "گفت‌وگو")}
                  >
                    {older && rows.length >= 150 && (
                      <B
                        variant="outline"
                        onClick={async () => {
                          const page = await previous(rows, chat);
                          Older(page.length === 150);
                          R((v) =>
                            v[0]?.key === rows[0].key ? [...page, ...v] : v,
                          );
                        }}
                      >
                        {t("Earlier messages", "پیام‌های قبلی")}
                      </B>
                    )}
                    {firstRun && <OperationsDesk target={(id,d)=>{M(id);selectDevice(d);go("chat")}} {...{state,go,reload,mcp,device}} tab="setup" first/>}
                    {!firstRun && !rows.length && (
                      <Welcome
                        key={mcp}
                        {...{ mcp, devices, device }}
                        select={selectDevice}
                        open={() => go("dashboard")}
                        prompt={(q) => {
                          draftText(q);
                          focus();
                        }}
                      />
                    )}
                    {visible.map((r) => {
                      const canRetry = !running && r.status !== "review";
                      const retry = () =>
                        void send(
                          r.input,
                          r.parent,
                          false,
                          undefined,
                          undefined,
                          r.config.mentions ??
                            (r.config.skill && r.config.mcp
                              ? [
                                  {
                                    mcp: r.config.mcp,
                                    devices: r.config.devices,
                                    revision:
                                      servers.find(
                                        (p) =>
                                          p.key === r.config.mcp,
                                      )?.revision ?? "",
                                    tools: [],
                                  },
                                ]
                              : []),
                          r.config.skill?.id ?? "",
                          r.config.replyTo ?? null,
                        );
                      const hasAnswer = !r.interrupted && !!r.output.trim();
                      const charts = display.hiddenCharts.length
                        ? r.evidence.filter(
                            (e) => !display.hiddenCharts.includes(e.tool),
                          )
                        : r.evidence;
                      const canUseMemory =
                        allowNotes && !r.interrupted && r.status === "done" && servers.length > 0;
                      return (
                        <article key={r.key} id={r.key}>
                          <time className="turn-time">{date(r.created)}</time>
                          <Message from="user">
                            <MessageContent>
                              <div className="question" dir="auto" id={"user-" + r.key} tabIndex={-1}>
                                {r.config.replyTo && r.config.quotePreview && (
                                  <Quote target={r.config.replyTo} label={replyLabel(r.config.replyTo)}
                                    preview={r.config.quotePreview} />
                                )}
                                {r.config.mentions && (
                                  <MentionTags
                                    groups={r.config.mentions}
                                    servers={servers}
                                  />
                                )}
                                {r.input}
                              </div>
                            </MessageContent>
                          </Message>
                          <div className="row meta">
                            {r.config.files?.map((k) => {
                              const f = state.files.find((x) => x.key === k);
                              return f ? (
                                <a
                                  key={k}
                                  href={"/api/files/" + k}
                                  download={f.name}
                                >
                                  {f.name}
                                </a>
                              ) : (
                                <small key={k}>
                                  {t("File removed", "فایل حذف شده")}
                                </small>
                              );
                            })}
                            {rows.filter((x) => x.parent === r.parent).length >
                              1 &&
                              rows
                                .filter((x) => x.parent === r.parent)
                                .map((x, i) => (
                                  <B
                                    key={x.key}
                                    variant={
                                      x.key === r.key ? "outline" : "ghost"
                                    }
                                    onClick={() => {
                                      let leaf = x.key;
                                      for (const child of rows)
                                        if (child.parent === leaf)
                                          leaf = child.key;
                                      go("chat", chat, leaf);
                                    }}
                                  >
                                    {i + 1}
                                  </B>
                                ))}
                            <MessageActions
                              label={t("Question actions", "عملیات پرسش")}
                              copyLabel={t("Copy question", "کپی پرسش")}
                              text={r.input}
                              actions={["copy"]}
                              onReply={() => replyToMessage(r.key, "user")}
                            />
                            <B
                              variant="ghost"
                              aria-label={t(
                                "Edit and branch",
                                "ویرایش و انشعاب",
                              )}
                              onClick={() => {
                                draftText(r.input);
                                chooseSkill(r.config.skill?.id ?? "");
                                updateMentions(r.config.mentions ?? []);
                                go("chat", chat, r.parent || "root");
                                setReplying(r.config.replyTo);
                                focus();
                              }}
                            >
                              <PenLine />
                            </B>
                            <B
                              variant="ghost"
                              aria-label={t(
                                "Create agent from here",
                                "ساخت عامل از اینجا",
                              )}
                              onClick={() => {
                                const chain: Row[] = [];
                                let item: Row | undefined = r;
                                while (item && !chain.includes(item)) {
                                  chain.unshift(item);
                                  const parent: string = item.parent;
                                  item = rows.find((x) => x.key === parent);
                                }
                                sourceForAgent(chain);
                                AgentInput(r.input.slice(0, 4000));
                                go("agents");
                              }}
                            >
                              <Workflow />
                            </B>
                          </div>
                          <Message from="assistant">
                            <MessageContent>
                              <div className="row">
                                <Peer id={chat} />
                                <strong>{state.organization?.name??"Relay"}</strong>
                                <B
                                  variant="ghost"
                                  className="inspect-run"
                                  onClick={() => inspectRun(r.key)}
                                >
                                  <PanelsTopLeft />
                                  {t("Inspect run", "بررسی اجرا")}
                                </B>
                                <B
                                  variant="ghost"
                                  className="open-studio"
                                  onClick={() => {
                                    setPanel(false);
                                    showStudio(r.key);
                                  }}
                                >
                                  <PanelsRightBottom />
                                  {t("Studio", "استودیو")}
                                </B>
                                <small role="status">
                                  {!["done", "running"].includes(r.status) &&
                                    statusName(r.status)}
                                </small>
                              </div>
                              {r.config.skill && (
                                <div>
                                  <span className="skill-used">
                                    <Blocks />
                                    {t(
                                      "Skill used",
                                      "مهارت استفاده‌شده",
                                    )} ·{" "}
                                    {t(r.config.skill.name, r.config.skill.fa)}{" "}
                                    · v{r.config.skill.version}
                                  </span>
                                </div>
                              )}
                              <Trace
                                row={r}
                                progress={progress}
                                expanded={display.steps}
                              />
                              <EvidenceCharts items={charts} run={r.key} />
                              <ChatPulse row={r} servers={servers} />
                              {r.interrupted && (
                                <InterruptedReply row={r} retry={canRetry ? retry : undefined} />
                              )}
                              {hasAnswer && (
                                <StreamingResponse
                                  status={
                                    r.status === "running"
                                      ? "streaming"
                                      : r.status === "failed"
                                        ? "error"
                                        : "complete"
                                  }
                                  showActions={false}
                                >
                                  <div className="answer" dir="auto" id={"assistant-" + r.key} tabIndex={-1}>
                                    <Answer
                                      charts={r.status === "done" ? charts : undefined}
                                    >
                                      {r.output}
                                    </Answer>
                                  </div>
                                </StreamingResponse>
                              )}
                              {hasAnswer &&
                                r.status === "done" &&
                                r.evidence.length > 0 && (
                                  <div className="matched-sources">
                                    {claims(r).map((line, i) => {
                                      const e = r.evidence[i];
                                      return (
                                        line && (
                                          <details key={e.ref}>
                                            <summary>
                                              <bdi>
                                                [{i + 1}] {e.device} · {e.tool}
                                              </bdi>
                                            </summary>
                                            <small>
                                              {t(
                                                "Matching value in the answer",
                                                "مقدار مشترک در پاسخ",
                                              )}
                                            </small>
                                            <div
                                              dir="auto"
                                              className="st-quote"
                                            >
                                              <Answer>{line}</Answer>
                                            </div>
                                            <p dir="auto">{e.value}</p>
                                            <small>
                                              {new Date(e.at).toLocaleString()}{" "}
                                              · {e.call ?? e.ref}
                                            </small>
                                          </details>
                                        )
                                      );
                                    })}
                                  </div>
                                )}
                              {hasAnswer && r.status==="done" && <Rating run={r.key}/>}
                              {canUseMemory && (
                                <MemoryActions row={r} open={setMemo} />
                              )}
                              {!r.interrupted && r.status !== "running" &&
                                (hasAnswer || canRetry) && (
                                  <MessageActions
                                    text={r.output}
                                    onReply={hasAnswer ? () => replyToMessage(r.key, "assistant") : undefined}
                                    extraAction={
                                      canUseMemory && hasAnswer
                                        ? {
                                            label: t(
                                              "Save answer to MCP",
                                              "ذخیرهٔ پاسخ در MCP",
                                            ),
                                            icon: <BookmarkPlus size={16} />,
                                            onClick: () => setMemo({ row: r }),
                                          }
                                        : undefined
                                    }
                                    label={t("Response actions", "عملیات پاسخ")}
                                    actions={[
                                      ...(hasAnswer ? ["copy" as const] : []),
                                      ...(canRetry
                                        ? ["regenerate" as const]
                                        : []),
                                    ]}
                                    onRegenerate={retry}
                                  />
                                )}
                              {state.approvals
                                .filter((a) => a.run === r.key)
                                .map(review)}
                            </MessageContent>
                          </Message>
                        </article>
                      );
                    })}
                  </MessageScroller>
                  <div
                    className="composer"
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      void attach(e.dataTransfer.files[0]);
                    }}
                    onPaste={(e) => {
                      if (e.clipboardData.files.length) {
                        e.preventDefault();
                        void attach(e.clipboardData.files[0]);
                      }
                    }}
                  >
                    <input
                      type="file"
                      hidden
                      ref={picker}
                      accept=".png,.jpg,.jpeg,.webp,.pdf,.txt,.csv,.log,.rsc"
                      onChange={(e) => {
                        void attach(e.target.files?.[0]);
                        e.target.value = "";
                      }}
                    />
                    {files.map((f) => (
                      <ScrollArea key={f.key} className="preview">
                        <a href={"/api/files/" + f.key} download>
                          {f.name}
                        </a>{" "}
                        → {selected?.name}{" "}
                        <B
                          variant="ghost"
                          aria-label={t("Remove file", "حذف فایل")}
                          onClick={async () => {
                            await api("files/" + f.key, undefined, "DELETE");
                            Files((old) => old.filter((x) => x.key !== f.key));
                          }}
                        >
                          <Trash2 />
                        </B>
                        {f.image ? (
                          <img src={"/api/files/" + f.key} alt={f.name} />
                        ) : (
                          <pre>{f.preview}</pre>
                        )}
                      </ScrollArea>
                    ))}
                    {!selected ? (
                      models.length ? (
                        <Pick
                          value=""
                          label={t(
                            "Select a new provider",
                            "سرویس جدید انتخاب کنید",
                          )}
                          set={(k) => {
                            P(k);
                            setChoice("");
                          }}
                          options={models.map((p) => [p.key, p.name])}
                        />
                      ) : (
                        <B onClick={() => go("settings", "providers")}>
                          {t("Set up a provider", "تنظیم سرویس مدل")}
                        </B>
                      )
                    ) : (
                      <>
                        {!selected.tools && (
                          <small>
                            {t(
                              "This model has no router tools.",
                              "ابزار روتر برای این مدل در دسترس نیست.",
                            )}
                          </small>
                        )}
                        {(enabled.length > 0 || skill) && (
                          <div className="skill-choice">
                            <Pick
                              label={t("Skill", "مهارت")}
                              value={skill}
                              set={chooseSkill}
                              options={[
                                ["", t("None", "بدون مهارت")],
                                ...enabled.map(
                                  (s) =>
                                    [s.id, t(s.name, s.fa)] as [string, string],
                                ),
                              ]}
                            />
                            {skill && !enabled.some((s) => s.id === skill) && (
                              <small>{t("Unavailable", "غیرفعال")}</small>
                            )}
                          </div>
                        )}
                        <PromptComposer
                          suggestion={hint}
                          dismissSuggestion={() => dismiss(last?.key ?? "")}
                          cancelReply={replying ? () => setReplying(undefined) : undefined}
                          quote={replying && source && (
                            <div className="composer-quote">
                              <Quote target={replying} label={replyLabel(replying)}
                                preview={(replying.role === "user" ? source.input : source.output).slice(0, 160)} />
                              <B type="button" size="icon" variant="ghost"
                                aria-label={t("Cancel reply", "لغو پاسخ")} onClick={() => {
                                  setReplying(undefined);
                                  focus();
                                }}><X /></B>
                            </div>
                          )}
                          modifierToSend={display.send === "modifier"}
                          mentions={{
                            servers,
                            groups: mentions,
                            update: updateMentions,
                            current: mcp,
                            device,
                          }}
                          leadingAction={
                            <>
                              <Voice
                                call={{
                                  state: {
                                    ...state,
                                    profiles: state.profiles.filter(
                                      (p) => !prefs.disabled.includes(p.key),
                                    ),
                                  },
                                  avatar: peerImage(peerIndex(chat)),
                                  servers,
                                  mcp,
                                  device,
                                  mentions,
                                  rows,
                                  busy: busy || !!running,
                                  sendAgent: async (
                                    input,
                                    key,
                                    voiceSession,
                                    profile,
                                    targets,
                                    preview,
                                  ) => {
                                    if (busy || running) throw Error("busy");
                                    U(true);
                                    try {
                                      const target =
                                        chat || (await api("chats", {})).key;
                                      await api("chats/" + target + "/runs", {
                                        key,
                                        voiceSession,
                                        voice: true,
                                        input,
                                        provider: profile,
                                        model: neonModel,
                                        parent: chat
                                          ? branch || rows.at(-1)?.key || ""
                                          : "",
                                        ...(preview
                                          ? {
                                              mcp: targets[0].mcp,
                                              devices: targets[0].devices,
                                              change: true,
                                            }
                                          : { mentions: targets }),
                                      });
                                      if (!chat || branch) go("chat", target);
                                      R(await api("chats/" + target));
                                      await reload();
                                    } finally {
                                      U(false);
                                    }
                                  },
                                  interruptAgent: (key) => {
                                    if (
                                      running?.key === key &&
                                      running.config.voice &&
                                      !running.timeline.some(
                                        (e) => e.type === "approval",
                                      ) &&
                                      !state.approvals.some(
                                        (a) => a.run === key,
                                      )
                                    )
                                      void api(
                                        "runs/" + key + "/cancel",
                                        {},
                                      ).catch(fail);
                                  },
                                  change:
                                    change &&
                                    !skill &&
                                    !mentions.length &&
                                    provider !== "local-codex",
                                  review: () => {
                                    go("devices", "changes");
                                    void reload().catch(fail);
                                  },
                                }}
                                login={state.login}
                                append={(v) => appendSpeech(v)}
                                demo={state.demo}
                                rows={rows}
                                busy={busy || !!running}
                                send={(v, k, s) =>
                                  void send(v, undefined, true, k, s)
                                }
                                interrupt={() => {
                                  // Speech may interrupt playback while the final review event is in flight.
                                  if (
                                    running?.config.voice &&
                                    !running.timeline.some(
                                      (e) => e.type === "approval",
                                    ) &&
                                    !state.approvals.some(
                                      (a) => a.run === running.key,
                                    )
                                  )
                                    void api(
                                      "runs/" + running.key + "/cancel",
                                      {},
                                    );
                                }}
                              />
                              <DropdownMenu.Root dir={fa ? "rtl" : "ltr"}>
                                <DropdownMenu.Trigger asChild>
                                  <B
                                    type="button"
                                    className="add-file"
                                    size="icon"
                                    variant="ghost"
                                    title={t("Add to prompt", "افزودن به پیام")}
                                    aria-label={t(
                                      "Add to prompt",
                                      "افزودن به پیام",
                                    )}
                                  >
                                    <Plus />
                                  </B>
                                </DropdownMenu.Trigger>
                                <DropdownMenu.Portal>
                                  <DropdownMenu.Content
                                    className="prompt-add"
                                    side="top"
                                    align="start"
                                    sideOffset={10}
                                    collisionPadding={10}
                                  >
                                    {allowNotes && (
                                      <DropdownMenu.Item
                                        disabled={!servers.length}
                                        onSelect={() => setMemo({})}
                                      >
                                        <BookMarked />
                                        {t("MCP Memory", "حافظهٔ MCP")}
                                      </DropdownMenu.Item>
                                    )}
                                    <DropdownMenu.Item
                                      disabled={provider === "local-codex"}
                                      onSelect={() => picker.current?.click()}
                                    >
                                      <Plus />
                                      {t("Attach files", "پیوست فایل‌ها")}
                                    </DropdownMenu.Item>
                                    <DropdownMenu.Item
                                      onSelect={() =>
                                        document
                                          .querySelector<HTMLButtonElement>(
                                            ".mention-trigger",
                                          )
                                          ?.click()
                                      }
                                    >
                                      <Router />
                                      {t(
                                        "Mention devices or tools",
                                        "منشن روتر یا ابزار",
                                      )}
                                    </DropdownMenu.Item>
                                    <DropdownMenu.Item
                                      onSelect={() => {
                                        const select =
                                          document.querySelector<HTMLButtonElement>(
                                            ".skill-choice button",
                                          );
                                        if (select) select.click();
                                        else go("skills");
                                      }}
                                    >
                                      <Blocks />
                                      {t("Use a skill", "استفاده از مهارت")}
                                    </DropdownMenu.Item>
                                    <DropdownMenu.Item
                                      onSelect={() => openCompose("open")}
                                    >
                                      <ComposeIcon />
                                      {t("Compose options", "گزینه‌های پیام")}
                                    </DropdownMenu.Item>
                                    <DropdownMenu.Separator />
                                    <DropdownMenu.Item onSelect={() => go()}>
                                      <Plus />
                                      {t("New chat", "گفت‌وگوی جدید")}
                                    </DropdownMenu.Item>
                                  </DropdownMenu.Content>
                                </DropdownMenu.Portal>
                              </DropdownMenu.Root>
                              <B
                                type="button"
                                className="kit-open"
                                variant="ghost"
                                size="icon"
                                aria-label={t(
                                  "Compose options",
                                  "گزینه‌های پیام",
                                )}
                                title={t("Compose options", "گزینه‌های پیام")}
                                onClick={() => openCompose("open")}
                              >
                                <ComposeIcon />
                              </B>
                              <PromptLibrary
                                onInsert={(v) =>
                                  draftText(text.trim() ? text + "\n" + v : v)
                                }
                              />
                              {mobile && modelMenu}
                            </>
                          }
                          className="prompt"
                          minRows={1}
                          placeholder={t("Message Relay…", "پیام به Relay…")}
                          aria-label={t("Message", "پیام")}
                          value={text}
                          onValueChange={draftText}
                          onSubmit={(v) =>
                            send(v, branch === "root" ? "" : undefined)
                          }
                          dir={text ? "auto" : t("ltr", "rtl")}
                          loading={!!running || busy}
                          onStop={() =>
                            running &&
                            void api("runs/" + running.key + "/cancel", {})
                          }
                        />
                        {change && (
                          <small>
                            {t(
                              "Check live data before acting. Changes require approval.",
                              "داده‌های زنده را بررسی کنید. هر تغییر نیاز به تأیید دارد.",
                            )}
                          </small>
                        )}
                      </>
                    )}
                  </div>
                </div>
                {studioPane}
                {panel &&
                  (wide ? (
                    <section
                      className="context"
                      data-expanded={expanded}
                      aria-labelledby="scope"
                    >
                      {context}
                    </section>
                  ) : (
                    <dialog
                      ref={drawer}
                      className="context"
                      data-expanded={expanded}
                      aria-labelledby="scope"
                      onCancel={closePanel}
                      onClick={(e) => {
                        if (
                          e.target === e.currentTarget &&
                          (e.clientX <
                            e.currentTarget.getBoundingClientRect().left ||
                            e.clientX >
                              e.currentTarget.getBoundingClientRect().right)
                        )
                          closePanel();
                      }}
                    >
                      {context}
                    </dialog>
                  ))}
              </div>
            ) : section === "board" ? (
              studioPane
            ) : section === "apps" ? (
              <Apps {...{ state, reload, go, branch }} id={key} />
            ) : ["dashboard", "network", "live"].includes(section) ? (
              <ScrollArea className="page dashboard-page">
                {!devices.length ? (
                  <McpStart {...{ state, reload, go }} />
                ) : section === "live" ? (
                  <LiveCenter menu={modelMenu} canAnalyzeLogs={state.role==="admin"} canWatch={!!selected?.tools} model={selected && activeModel && state.role!=="viewer" ? {provider:selected.key,monitorRevision:selected.revision,model:activeModel,plan:tuning(selected,activeModel,prefs)?.options}:undefined} draft={v=>{appendSpeech(v);C(false);go("chat")}} key={JSON.stringify([mcp,servers.find(s=>s.key===mcp)?.revision])} mcp={mcp} revision={servers.find(s=>s.key===mcp)!.revision} devices={devices} initial={device} setup={()=>go("apps",mcp)}/>
                ) : section === "network" ? (
                  <Network
                    key={mcp}
                    mcp={mcp}
                    providers={models.filter((p) => p.key !== "local-codex")}
                    role={state.role}
                    initial={device}
                    routerJump={routerJump}
                  />
                ) : (
                  <Dashboard
                    key={mcp}
                    {...{ devices, device, mcp }}
                    select={selectDevice}
                    createChart={() => go("board", "create")}
                    chat={() => go()}
                    inspect={() => go("devices")}
                  />
                )}
              </ScrollArea>
            ) : (
              <Page className="page" key={section === "operations" ? section + key : section}>
                <div className="workspace" data-page={section}>
                  {!settings && section !== "agents" && section !== "usage" && section !== "devices" && section !== "operations" && (
                    <h1>
                      {links.find((x) => x[0] === section)?.[2] ??
                        t("Conversation", "گفت‌وگو")}
                    </h1>
                  )}
                  {section==="operations" && <OperationsDesk target={(id,d)=>{M(id);selectDevice(d);go("chat")}} {...{state,go,reload,mcp,device}} tab={key} search={() => showPalette(true)} />}
                  {section === "approvals" && state.role !== "viewer" && (
                    <Governance {...{ state, mcp, device, reload }} />
                  )}
                  {section === "approvals" &&
                    (state.approvals.length + state.reviews.length ? (
                      [...state.reviews, ...state.approvals].map(review)
                    ) : (
                      <EmptyState
                        bare
                        icon={<ShieldCheck />}
                        title={t("No requests", "درخواستی نیست")}
                        text={t(
                          "Proposed changes will appear here for review.",
                          "تغییرات پیشنهادی برای بررسی اینجا نمایش داده می‌شوند.",
                        )}
                      />
                    ))}
                  {section === "manage" && (
                    <>
                      <B variant="ghost" onClick={() => go("chat", key)}>
                        <ArrowLeft />
                        {t("Back", "بازگشت")}
                      </B>
                      {allChats
                        .filter((c) => c.key === key)
                        .map((c) => (
                          <div key={key} className="stack manage-chat">
                            <h2>
                              <Peer id={key} />
                              <bdi>{titleFor(c)}</bdi>
                            </h2>
                            {c.titleMode === "failed" && (
                              <small role="status">
                                {t(
                                  "The model could not name this chat.",
                                  "مدل نتوانست برای این گفتگو عنوان بسازد.",
                                )}
                              </small>
                            )}
                            {c.head && (
                              <B
                                variant="ghost"
                                disabled={
                                  c.titleMode === "generating" &&
                                  Date.now() - (c.titleStarted ?? 0) < 90000
                                }
                                onClick={() =>
                                  mutate("chats/" + key + "/title", {})
                                }
                              >
                                <Sparkles />
                                {t(
                                  "Generate title with AI",
                                  "ساخت عنوان با هوش مصنوعی",
                                )}
                              </B>
                            )}
                            <B
                              variant="ghost"
                              onClick={async () => {
                                const history: Row[] = await api(
                                  "chats/" + key,
                                );
                                AgentInput(
                                  history.at(-1)?.input.slice(0, 4000) ?? "",
                                );
                                sourceForAgent(history);
                                go("agents");
                              }}
                            >
                              <Workflow />
                              {t(
                                "Review last prompt as agent",
                                "بازبینی آخرین درخواست برای ساخت عامل",
                              )}
                            </B>
                            {Object.entries({
                              pinned: c.pinned
                                ? t("Unpin", "برداشتن سنجاق")
                                : t("Pin", "سنجاق کردن"),
                              archived: c.archived
                                ? t("Unarchive", "خروج از بایگانی")
                                : t("Archive", "بایگانی"),
                            }).map(([field, name]) => (
                              <B
                                variant="ghost"
                                key={field}
                                onClick={() =>
                                  mutate(
                                    "chats/" + key,
                                    { [field]: !c[field as keyof typeof c] },
                                    "PATCH",
                                  )
                                }
                              >
                                {field === "pinned" ? <Pin /> : <Archive />}
                                {name}
                              </B>
                            ))}
                            <Pick
                              label={t("Move", "انتقال")}
                              value={c.folder || "none"}
                              set={(v) =>
                                mutate(
                                  "chats/" + key,
                                  { folder: v === "none" ? "" : v },
                                  "PATCH",
                                )
                              }
                              options={[
                                ["none", t("Recent", "اخیر")],
                                ...state.folders.map(
                                  (f) => [f.key, f.name] as [string, string],
                                ),
                              ]}
                            />
                            <B
                              variant="ghost"
                              onClick={async () => {
                                const title = await ask(
                                  t("Rename", "تغییر عنوان"),
                                  c.title,
                                );
                                if (title)
                                  return mutate(
                                    "chats/" + key,
                                    { title },
                                    "PATCH",
                                  );
                              }}
                            >
                              <PenLine />
                              {t("Rename", "تغییر عنوان")}
                            </B>
                            <B
                              variant="ghost"
                              onClick={async () => {
                                const instructions = await ask(
                                  t("Chat instructions", "دستورهای چت"),
                                  c.instructions,
                                );
                                if (instructions !== null)
                                  return mutate(
                                    "chats/" + key,
                                    { instructions },
                                    "PATCH",
                                  );
                              }}
                            >
                              <Text />
                              {t("Instructions", "دستورها")}
                            </B>
                            <div className="export-chat">
                              {["json", "md"].map((ext) => (
                                <B
                                  variant="ghost"
                                  key={ext}
                                  onClick={async () => {
                                    let data: Row[] = await api("chats/" + key);
                                    while (
                                      data.length &&
                                      data.length % 150 === 0
                                    ) {
                                      const page = await previous(data, key);
                                      if (!page.length) break;
                                      data = [...page, ...data];
                                    }
                                    download(
                                      "relay." + ext,
                                      ext === "json"
                                        ? JSON.stringify(data, null, 2)
                                        : data
                                            .map(
                                              (r) =>
                                                r.input + "\n\n" + r.output,
                                            )
                                            .join("\n\n"),
                                    );
                                  }}
                                >
                                  <Download />
                                  {ext}
                                </B>
                              ))}
                            </div>
                            <B
                              className="delete-chat"
                              variant="ghost"
                              onClick={async () => {
                                if (
                                  confirm(
                                    t(
                                      "Delete this conversation?",
                                      "گفت‌وگو حذف شود؟",
                                    ),
                                  )
                                ) {
                                  await mutate(
                                    "chats/" + key,
                                    undefined,
                                    "DELETE",
                                  );
                                  go();
                                }
                              }}
                            >
                              <Trash2 />
                              {t("Delete", "حذف")}
                            </B>
                          </div>
                        ))}
                    </>
                  )}
                  <Suspense
                    fallback={
                      <ShimmerText>
                        {t("Loading…", "در حال بارگذاری…")}
                      </ShimmerText>
                    }
                  >
                    {section === "skills" && (
                      <Skills
                        state={state}
                        reload={reload}
                        useSkill={(id) => {
                          chooseSkill(id);
                          go("chat");
                        }}
                      />
                    )}
                    {section === "agents" && (
                      <Reports
                        providers={models}
                        initialModel={activeModel}
                        manage={() => go("settings","providers")}
                        workflows={key === "workflows"}
                        initial={agentInput}
                        source={agentSource}
                        reload={reload}
                        {...{ provider, state, mcp, device }}
                        open={(id) => {
                          go("chat", id);
                          void reload();
                        }}
                      />
                    )}
                    {section === "usage" && <Usage {...{ state, plan, reload, usageBar }} />}
                    {["devices", "settings"].includes(section) && (
                      <Settings
                        key={section === "devices" ? mcp : section}
                        plan={plan}
                        {...{
                          section,
                          state,
                          reload,
                          mcp,
                          M,
                          V,
                          preferences,
                        }}
                        tab={
                          key === "connections" ? "providers" : key || "general"
                        }
                        detail={branch}
                        prefs={prefs}
                        updatePrefs={(v) => {
                          savePrefs(v);
                          const all = visibleProviders(state, v);
                          if (
                            !recent.current ||
                            !all.some(
                              (p) =>
                                p.key === provider &&
                                ids(p).includes(activeModel ?? ""),
                            )
                          ) {
                            const item = preferred(all, v);
                            P(item.key);
                            setChoice(item.model);
                          }
                        }}
                        setTab={(tab, id) => go("settings", tab, id)}
                        openApps={(id, branch) => go("apps", id, branch)}
                        changes={key === "changes" && state.role !== "viewer"}
                        setChanges={(active) =>
                          go("devices", active ? "changes" : undefined)
                        }
                      />
                    )}
                  </Suspense>
                </div>
              </Page>
            )}
          </main>
        </div>
      </Interface>
      {compose && section === "chat" && selected && (
        <Suspense fallback={null}>
          <Compose
            value={text}
            update={draftText}
            close={() => openCompose("")}
            send={(v) => void send(v, branch === "root" ? "" : undefined)}
            rows={rows}
            models={models}
            provider={provider}
            model={activeModel ?? ""}
            choose={(k, m) => {
              P(k);
              setChoice(m);
            }}
            skills={enabled}
            skill={skill}
            activate={chooseSkill}
            target={
              mentions.length
                ? mentions.flatMap((g) => g.devices).join(" · ")
                : device
            }
            files={files}
            remove={(key) => Files((prev) => prev.filter((f) => f.key !== key))}
            upload={attach}
            busy={busy || !!running}
            stop={() =>
              running && void api("runs/" + running.key + "/cancel", {})
            }
            voice={(live) =>
              document
                .querySelector<HTMLButtonElement>(
                  live ? ".composer .live-start" : ".composer .voice-start",
                )
                ?.click()
            }
          />
        </Suspense>
      )}
      {inspect && chat && (
        <Suspense fallback={null}>
          <Workspace
            {...{ rows, state, chat }}
            initial={inspect}
            setKey={inspectRun}
            close={() => inspectRun("")}
            append={(v) => draftText((text ? text + "\n" : "") + v)}
          />
        </Suspense>
      )}
      </LiveSession.Provider>
    </Lang.Provider>
  );
}
createRoot(document.getElementById("root")!).render(
  <MotionConfig reducedMotion="user">
    <FieldPrompts>
      <RouterProvider router={router} />
    </FieldPrompts>
  </MotionConfig>,
);
