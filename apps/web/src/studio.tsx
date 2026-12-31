import { ScrollArea } from "@/components/ui/scroll-area";
import { useUrlTab } from "./use-url-tab";
import { useEffect, useRef, useState } from "react";
import { FieldSelect } from "@/components/ui/field-select";
import { api, Button, useLang, type Row } from "./ui";
import { ToolArt } from "./ops/visuals";
import { Maximize2, Minimize2, PanelsRightBottom, X } from "lucide-react";
import { FieldCheckbox } from "@/components/ui/field-checkbox";
import { liveChannel } from "../../../packages/core/pulse";
import { BoardCanvas, TileBody, type Tile, type Board } from "./studio-board";
import { Branches, Council, Inspector } from "./studio-chat";
import type { Provider } from "./provider-choice";
import type { DashboardEvent } from "../../../packages/core/dashboard";
import type { PlanOptions } from "../../../packages/core/plan-models";
import { units, type Measure } from "../../../packages/core/history";
import MapPanel from "./twin";
import { names } from "./history";
import "../styles/studio.css";
import {
  bindBoard,
  blueprint,
  templates,
  type Blueprint,
} from "../../../packages/core/board-tools";

type View = "artifact" | "board" | "branch" | "sources" | "council" | "devices";
export default function Studio({
  servers,
  models,
  modelMenu,
  generator,
  mcp,
  device,
  rows,
  row,
  jump,
  draft,
  close,
  standalone = false,
  fromDashboard = false,
  readonly,
}: {
  servers: Provider[];
  models: Provider[];
  modelMenu: React.ReactNode;
  generator?: {
    provider: string;
    revision: string;
    model: string;
    plan?: PlanOptions;
  };
  mcp: string;
  device: string;
  rows: Row[];
  row?: Row;
  jump: (r: Row) => void;
  draft: (q: string) => void;
  close: () => void;
  standalone?: boolean;
  fromDashboard?: boolean;
  readonly: boolean;
}) {
  const t = useLang();
  const buttons: [View, string][] = [
    ["artifact", t("Create", "ساخت")],
    ["board", t("Canvas", "بوم")],
    ["devices", t("Devices", "روترها")],
  ];
  if (row)
    buttons.push(
      ["sources", t("Context", "زمینه")],
      ["branch", t("Branches", "شاخه‌ها")],
      ...(!readonly
        ? [["council", t("Council", "شورا")] as [View, string]]
        : []),
    );
  const [view, tab] = useUrlTab<View>(
      standalone && !fromDashboard ? "board" : row ? "sources" : "artifact",
      buttons.map(([id]) => id),
      standalone ? "tab" : "studioTab",
    ),
    [expanded, expand] = useState(false);
  const [board, load] = useState<Board>(),
    [error, fail] = useState(false),
    [busy, lock] = useState(false);
  const server = servers.find((s) => s.key === mcp) ?? servers[0];
  const [router, pick] = useState(
    server?.devices.includes(device) ? device : (server?.devices[0] ?? ""),
  );
  const [follow, setFollow] = useState(false);
  const [question, write] = useState(row?.input ?? "");
  function fresh(): Tile {
    const i = board?.tiles.length ?? 0;
    return {
      id: crypto.randomUUID(),
      title: t("Network chart", "نمودار شبکه"),
      kind: "chart",
      field: "cpu",
      hours: 24,
      mcp: server?.key,
      revision: server?.revision,
      device: router,
      x: (i % 2) * 530,
      y: Math.floor(i / 2) * 510,
      w: 510,
      h: 490,
    };
  }
  const [notice, explain] = useState("");
  const [sample, sampling] = useState(false),
    [version, refresh] = useState(0);
  const [status, report] = useState("");
  const [drafts, setDrafts] = useState<Tile[]>(() => [fresh()]);
  const [index, focus] = useState(0);
  const item = drafts[index];
  const previews = useRef<HTMLDivElement>(null);
  async function sampleNow() {
    if (sample || readonly || !item.mcp || !item.device) return;
    sampling(true);
    report("");
    try {
      const data = await api("metrics/" + item.mcp + "/sample", {
        device: item.device,
        revision: item.revision,
      });
      refresh((v) => v + 1);
      report(
        item.device +
          " · " +
          (data.errors.length
            ? t("Missing readings", "داده‌های ناقص") +
              " · " +
              data.errors.join(", ")
            : t("Sample recorded", "نمونه ثبت شد")),
      );
    } catch {
      report(
        item.device +
          " · " +
          t(
            "Could not take a sample. Check the connection or retry shortly.",
            "نمونه‌گیری انجام نشد. اتصال را بررسی کنید یا کمی بعد دوباره تلاش کنید.",
          ),
      );
    } finally {
      sampling(false);
    }
  }
  function edit(tile: Tile) {
    setCalls([]);
    setModel("");
    focus(0);
    setDrafts([tile]);
    explain("");
  }
  const request = useRef<AbortController | null>(null);
  const [generating, setGenerating] = useState(false);
  const [usedModel, setModel] = useState("");
  const [calls, setCalls] = useState<
    Extract<DashboardEvent, { type: "call" }>[]
  >([]);
  async function generate(input: string) {
    if (
      request.current ||
      !input.trim() ||
      !generator ||
      readonly ||
      !selected ||
      !item.device
    )
      return;
    const controller = new AbortController();
    request.current = controller;
    setGenerating(true);
    setCalls([]);
    explain("");
    report("");
    setModel("");
    const messages = {
      provider: t(
        "The selected model could not plan this dashboard. Check its connection, quota and tool support.",
        "مدل انتخاب‌شده نتوانست داشبورد را بسازد. اتصال، سهمیه و پشتیبانی از ابزار را بررسی کنید.",
      ),
      invalid: t(
        "The model requested invalid widgets, operations or routers. Try a more specific request.",
        "مدل ابزارک، عملیات یا روتر نامعتبر درخواست کرد. درخواست را دقیق‌تر بنویسید.",
      ),
      empty: t(
        "Ask for a read-only dashboard using available measurements.",
        "یک داشبورد فقط‌خواندنی با شاخص‌های موجود درخواست کنید.",
      ),
      unavailable: t(
        "No live result. Check the MCP connection and router access.",
        "دادهٔ زنده دریافت نشد. اتصال MCP و دسترسی روتر را بررسی کنید.",
      ),
    };
    try {
      const response = await fetch("/api/studio/generate", {
        method: "POST",
        headers: { "X-Relay": "1", "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          ...generator,
          mcp: selected.key,
          mcpRevision: selected.revision,
          device: item.device,
          prompt: input,
          lang: t("en", "fa"),
        }),
      });
      if (!response.ok || !response.body) throw Error();
      const reader = response.body
        .pipeThrough(new TextDecoderStream())
        .getReader();
      let pending = "";
      while (true) {
        const { done, value } = await reader.read();
        if (done) throw Error();
        const lines = (pending + value).split("\n");
        pending = lines.pop()!;
        for (const line of lines) {
          if (!line.trim()) continue;
          const event: DashboardEvent = JSON.parse(line);
          if (event.type === "error") {
            explain(messages[event.code]);
            return;
          }
          if (event.type === "model") setModel(event.model);
          if (event.type === "call")
            setCalls((old) => [
              ...old.filter(
                (x) =>
                  x.device !== event.device || x.operation !== event.operation,
              ),
              event,
            ]);
          if (event.type === "done") {
            const next = event.widgets.map(
              ({ title, field, kind, hours, port, device, ref }) => ({
                ...fresh(),
                live: follow && !!liveChannel(field),
                mcp: selected.key,
                revision: selected.revision,
                device,
                title,
                field: field === "snapshot" ? undefined : field,
                ref,
                kind,
                hours,
                port,
                h: kind === "stat" ? 270 : 490,
              }),
            );
            if (
              next.length === 1 &&
              !item.run &&
              board?.tiles.some((tile) => tile.id === item.id)
            ) {
              const { id, x, y, w, h } = item;
              Object.assign(next[0], { id, x, y, w, h });
            }
            focus(0);
            setDrafts(next);
            return;
          }
        }
      }
    } catch {
      explain(
        controller.signal.aborted
          ? t("Generation stopped.", "ساخت متوقف شد.")
          : t(
              "Dashboard request failed. Check access and retry.",
              "درخواست داشبورد ناموفق بود. دسترسی را بررسی و دوباره تلاش کنید.",
            ),
      );
    } finally {
      request.current = null;
      setGenerating(false);
    }
  }
  const selected = servers.find(
    (s) => s.key === item.mcp && s.revision === item.revision,
  );
  const canGenerate =
    generator &&
    selected &&
    !readonly &&
    (generator.provider !== "demo" || selected.key === "lab");
  useEffect(() => {
    let active = true;
    api("studio/board")
      .then((data) => {
        if (active) load(data);
      })
      .catch(() => {
        if (active) fail(true);
      });
    return () => {
      active = false;
      request.current?.abort();
    };
  }, []);
  const [undo, setUndo] = useState<Tile[][]>([]),
    [redo, setRedo] = useState<Tile[][]>([]);
  const [link, share] = useState(""),
    [preview, apply] = useState<Tile[]>([]);
  const token = location.hash.match(/^#layout=([a-f0-9-]{36})$/)?.[1];
  function prepare(spec: keyof typeof templates | Blueprint[]) {
    const data = bindBoard(spec, servers);
    apply(data);
    fail(!data.length);
  }
  async function save(tiles: Tile[], direction = "new") {
    if (!board || busy) return;
    lock(true);
    fail(false);
    try {
      load(await api("studio/board", { version: board.version, tiles }, "PUT"));
      setUndo((u) =>
        direction === "undo" ? u.slice(0, -1) : [...u.slice(-9), board.tiles],
      );
      setRedo((r) =>
        direction === "undo"
          ? [...r, board.tiles]
          : direction === "redo"
            ? r.slice(0, -1)
            : [],
      );
      share("");
      apply([]);
      tab("board");
    } catch {
      fail(true);
    } finally {
      lock(false);
    }
  }
  function pin(update: Partial<Tile>) {
    storeTiles([{ ...fresh(), ...update }]);
  }
  function storeTiles(items: Tile[]) {
    if (!board) return;
    const tiles = [...board.tiles];
    for (const raw of items) {
      const {
        id,
        x,
        y,
        w,
        h,
        title,
        kind,
        text,
        run,
        ref,
        side,
        mcp,
        revision,
        device,
        field,
        hours,
        port,
      } = raw;
      const tile: Tile = {
        id,
        x,
        y,
        w,
        h,
        title: title.trim(),
        kind,
        ...(kind === "note"
          ? { text }
          : kind === "interfaces"
            ? { mcp, revision }
            : kind === "snapshot"
              ? { mcp, revision, device, ref }
              : kind === "message" || kind === "evidence"
                ? { run, ref, side }
                : {
                    mcp,
                    revision,
                    device,
                    field,
                    hours,
                    port,
                    live: raw.live && !!liveChannel(field),
                  }),
      };
      const found = tiles.findIndex((n) => n.id === id);
      if (found !== -1) tiles[found] = tile;
      else {
        // Find an unused slot even after a widget was moved, resized or deleted.
        let i = 0;
        do {
          tile.x = (i % 2) * 530;
          tile.y = Math.floor(i++ / 2) * 510;
        } while (
          tile.y < 20000 &&
          tiles.some(
            (n) =>
              n.x < tile.x + w &&
              n.x + n.w > tile.x &&
              n.y < tile.y + h &&
              n.y + n.h > tile.y,
          )
        );
        tiles.push(tile);
      }
    }
    void save(tiles);
  }
  function patch(v: Partial<Tile>) {
    explain("");
    setDrafts((old) => old.map((d, i) => (i === index ? { ...d, ...v } : d)));
  }
  const valid = (d: Tile) =>
    !!d.title.trim() &&
    (d.kind === "note"
      ? !!d.text?.trim()
      : !!d.run ||
        servers.some(
          (s) =>
            s.key === d.mcp &&
            s.revision === d.revision &&
            (d.kind === "interfaces"
              ? !!s.devices.length
              : s.devices.includes(d.device!)),
        ));
  const total =
    (board?.tiles.length ?? 0) +
    drafts.filter((d) => !board?.tiles.some((n) => n.id === d.id)).length;
  return (
    <section
      className={"st" + (standalone ? " solo" : expanded ? " expanded" : "")}
      aria-label={t("Studio", "استودیو")}
    >
      <div className="st-bar">
        <b>{t("Studio", "استودیو")}</b>
        {!standalone && (
          <Button
            aria-label={t("Expand studio", "بزرگ کردن استودیو")}
            onClick={() => expand(!expanded)}
          >
            {expanded ? <Minimize2 /> : <Maximize2 />}
          </Button>
        )}
        <Button aria-label={t("Close studio", "بستن استودیو")} onClick={close}>
          <X />
        </Button>
      </div>
      <ScrollArea axis="horizontal" className="st-tabs-area"><div className="st-tabs">
        {buttons.map(([v, title]) => (
          <button
            key={v}
            disabled={generating}
            onClick={() => {
              if (
                v === "artifact" &&
                view === "board" &&
                board?.tiles.some((tile) => tile.id === item.id)
              ) {
                edit(fresh());
                write("");
              }
              tab(v);
            }}
            aria-pressed={view === v}
          >
            {title}
          </button>
        ))}
      </div></ScrollArea>
      {error && (
        <p role="alert">
          {t(
            "Check the content or reload the latest layout (48 widgets max).",
            "محتوا را بررسی یا چیدمان جدید را دریافت کنید. حداکثر ۴۸ ابزارک.",
          )}
          <Button
            onClick={() =>
              api("studio/board")
                .then((b) => {
                  load(b);
                  setUndo([]);
                  setRedo([]);
                  apply([]);
                  share("");
                  fail(false);
                })
                .catch(() => fail(true))
            }
          >
            {t("Reload", "بازخوانی")}
          </Button>
        </p>
      )}
      <ScrollArea className="st-inside-area"><div className="st-inside">
        {view === "board" && board && (
          <details className="st-box" open={!!token}>
            <summary>
              {t(
                "Templates and saved layouts",
                "قالب‌ها و چیدمان‌های ذخیره‌شده",
              )}
            </summary>
            <div className="row flex-wrap">
              <Button
                disabled={busy || !undo.length}
                onClick={() => save(undo.at(-1)!, "undo")}
              >
                {t("Undo", "واگرد")}
              </Button>
              <Button
                disabled={busy || !redo.length}
                onClick={() => save(redo.at(-1)!, "redo")}
              >
                {t("Redo", "بازانجام")}
              </Button>
              {(Object.keys(templates) as (keyof typeof templates)[]).map(
                (k, i) => (
                  <Button key={k} onClick={() => prepare(k)}>
                    {
                      [t("Resources", "منابع"), t("Traffic", "ترافیک"), "VPN"][
                        i
                      ]
                    }
                  </Button>
                ),
              )}
              {!readonly && (
                <Button
                  disabled={busy || !blueprint(board.tiles).length}
                  onClick={async () => {
                    try {
                      share(
                        location.origin +
                          "/board#layout=" +
                          (await api("studio/layout", {})).key,
                      );
                    } catch {
                      fail(true);
                    }
                  }}
                >
                  {t("Share layout · 1h", "اشتراک چیدمان · ۱ ساعت")}
                </Button>
              )}
              {token && (
                <Button
                  onClick={async () => {
                    try {
                      prepare(await api("studio/layout/" + token));
                    } catch {
                      fail(true);
                    }
                  }}
                >
                  {t("Preview shared layout", "پیش‌نمایش چیدمان مشترک")}
                </Button>
              )}
            </div>
            {link && (
              <p>
                <small>
                  {t(
                    "Workspace only · metrics without names or values",
                    "فقط فضای کاری · شاخص‌ها بدون نام یا مقدار",
                  )}
                </small>
                <code dir="ltr">{link}</code>
              </p>
            )}
            {!!preview.length && (
              <>
                <p dir="auto">
                  {preview.map((d) => d.device + " · " + d.field).join(" / ")}
                </p>
                <Button disabled={busy} onClick={() => save(preview)}>
                  {t("Replace canvas", "جایگزینی بوم")}
                </Button>
                <Button onClick={() => apply([])}>{t("Cancel", "لغو")}</Button>
              </>
            )}
          </details>
        )}
        {view === "board" &&
          board &&
          (board.tiles.length ? (
            <BoardCanvas
              board={board}
              save={save}
              edit={(tile) => {
                edit(tile);
                write("");
                tab("artifact");
              }}
            />
          ) : (
            <div
              className={standalone ? "st-box op-intro op-board" : "st-box"}
              data-group="workspace"
            >
              {standalone && <ToolArt icon={PanelsRightBottom} />}
              <b>{t("Start a monitoring board", "ساخت بوم پایش")}</b>
              <p>
                {t(
                  "Pin a chart, message, tool result or Markdown note. Drag and resize widgets, then save the layout.",
                  "نمودار، پیام، نتیجهٔ ابزار یا یادداشت را سنجاق کنید و پس از جابه‌جایی و تغییر اندازه، چیدمان را ذخیره کنید.",
                )}
              </p>
              <Button onClick={() => tab("artifact")}>
                {t("Create widget", "ساخت ابزارک")}
              </Button>
            </div>
          ))}
        {view === "artifact" && (
          <div className="st-builder">
            <fieldset disabled={generating} className="st-box st-editor">
              <strong>
                {t("Describe your dashboard", "داشبورد دلخواهت را توصیف کن")}
              </strong>
              <div className="st-model">{modelMenu}</div>
              <FieldCheckbox
                checked={follow}
                onChange={(e) => setFollow(e.target.checked)}
                label={t(
                  "Stream supported metrics",
                  "دریافت زندهٔ شاخص‌های پشتیبانی‌شده",
                )}
              />
              {!canGenerate && (
                <small>
                  {t(
                    "Select a tool-enabled model and MCP with read access. Demo is limited to Lab.",
                    "مدل دارای ابزار و MCP مجاز را انتخاب کنید. مدل دمو فقط با Lab کار می‌کند.",
                  )}
                </small>
              )}
              <form
                className="st-bar"
                onSubmit={(e) => {
                  e.preventDefault();
                  generate(question);
                }}
              >
                <textarea
                  dir="auto"
                  rows={3}
                  maxLength={4000}
                  onKeyDown={(e) => {
                    if (
                      e.key === "Enter" &&
                      !e.shiftKey &&
                      !e.nativeEvent.isComposing
                    ) {
                      e.preventDefault();
                      e.currentTarget.form?.requestSubmit();
                    }
                  }}
                  aria-label={t("Describe a chart", "شرح نمودار")}
                  placeholder={t(
                    "Weekly traffic heatmap",
                    "نقشهٔ حرارتی ترافیک هفته",
                  )}
                  value={question}
                  onChange={(e) => write(e.target.value)}
                />
                <Button
                  disabled={!question.trim() || !canGenerate || sample}
                  type="submit"
                >
                  {t("Generate", "ایجاد")}
                </Button>
              </form>
              <div className="st-examples">
                {[
                  t("CPU and RAM · 24h", "پردازنده و رم ۲۴ ساعت"),
                  t("Weekly traffic heatmap", "نقشهٔ حرارتی ترافیک هفته"),
                  t("CPU on all routers", "پردازنده همه روترها"),
                ].map((q) => (
                  <button key={q} type="button" onClick={() => write(q)}>
                    {q}
                  </button>
                ))}
              </div>
              {notice && <p role="alert">{notice}</p>}
              {!notice && !generating && (
                <Button
                  className="st-jump"
                  variant="outline"
                  onClick={() =>
                    previews.current?.children[index]?.scrollIntoView({
                      block: "start",
                    })
                  }
                >
                  {t("View preview", "مشاهدهٔ پیش‌نمایش")} · {drafts.length} ↓
                </Button>
              )}
              {drafts.length > 1 && (
                <FieldSelect
                  label={t("Edit chart", "ویرایش نمودار")}
                  value={String(index)}
                  options={drafts.map((d, i) => [
                    String(i),
                    i +
                      1 +
                      " / " +
                      drafts.length +
                      " · " +
                      (d.device ? d.device + " · " : "") +
                      d.title,
                  ])}
                  onChange={(v) => focus(Number(v))}
                />
              )}
              <small>{t("Widget title", "عنوان ابزارک")}</small>
              <input
                aria-label={t("Widget title", "عنوان ابزارک")}
                dir="auto"
                value={item.title}
                maxLength={100}
                onChange={(e) => patch({ title: e.target.value })}
              />
              {!item.run && item.kind !== "snapshot" && (
                <>
                  <small>{t("Widget type", "نوع ابزارک")}</small>
                  <FieldSelect
                    label={t("Widget type", "نوع ابزارک")}
                    value={item.kind}
                    options={[
                      ["chart", t("Trend", "روند")],
                      ["heatmap", t("Heatmap", "نقشهٔ حرارتی")],
                      ["stat", t("Metric card", "کارت شاخص")],
                      ["bars", t("Bars", "میله‌ای")],
                      ["table", t("Table", "جدول")],
                      ["note", t("Markdown note", "یادداشت مارک‌داون")],
                      ...(!readonly
                        ? [
                            [
                              "interfaces",
                              t("Live interfaces", "وضعیت زندهٔ رابط‌ها"),
                            ] as [string, string],
                          ]
                        : []),
                    ]}
                    onChange={(v) =>
                      patch(
                        v === "interfaces"
                          ? {
                              kind: v,
                              live: false,
                              title: t("Live interfaces", "وضعیت زندهٔ رابط‌ها"),
                              w: 940,
                              h: 740,
                            }
                          : {
                              kind: v as Tile["kind"],
                              field: item.field ?? "cpu",
                              hours: item.hours ?? 24,
                              device: item.device ?? selected?.devices[0],
                            },
                      )
                    }
                  />
                </>
              )}
              {item.kind === "note" ? (
                <textarea
                  dir="auto"
                  aria-label={t("Note", "یادداشت")}
                  rows={5}
                  value={item.text ?? ""}
                  maxLength={24000}
                  onChange={(e) => patch({ text: e.target.value })}
                />
              ) : (
                !item.run &&
                item.kind !== "snapshot" && (
                  <>
                    <small>{t("Connection and router", "اتصال و روتر")}</small>
                    <FieldSelect
                      label="MCP"
                      value={selected?.key ?? ""}
                      options={servers.map((s) => [s.key, s.name])}
                      onChange={(key) => {
                        const s = servers.find((v) => v.key === key)!;
                        patch({
                          mcp: key,
                          revision: s.revision,
                          device: s.devices[0],
                          port: "",
                        });
                      }}
                    />
                    {item.kind === "interfaces" ? (
                      <small>
                        {t(
                          "All routers on this connection · Read only · Refreshes every 30s while open",
                          "همهٔ روترهای این اتصال · فقط خواندنی · به‌روزرسانی هر ۳۰ ثانیه هنگام مشاهده",
                        )}
                      </small>
                    ) : (
                      <>
                        <FieldSelect
                          label={t("Router", "روتر")}
                          value={item.device ?? ""}
                          options={(selected?.devices ?? []).map((d) => [d, d])}
                          onChange={(device) => patch({ device, port: "" })}
                        />
                        {liveChannel(item.field) && (
                          <FieldCheckbox
                            checked={!!item.live}
                            onChange={(e) => patch({ live: e.target.checked })}
                            label={t(
                              "Live while viewing",
                              "پخش زنده هنگام مشاهده",
                            )}
                          />
                        )}
                        <small>
                          {t("Metric and time window", "شاخص و بازهٔ زمانی")}
                        </small>
                        <div className="st-bar">
                          <FieldSelect
                            label={t("Metric", "شاخص")}
                            value={item.field ?? "cpu"}
                            options={Object.keys(units).map((k) => [
                              k,
                              t(...names[k as Measure]),
                            ])}
                            onChange={(v) =>
                              patch({ field: v as Measure, port: "" })
                            }
                          />
                          <FieldSelect
                            label={t("Window", "بازه")}
                            value={String(item.hours ?? 24)}
                            options={[
                              ...new Set([
                                1,
                                6,
                                12,
                                24,
                                48,
                                72,
                                168,
                                720,
                                item.hours ?? 24,
                              ]),
                            ]
                              .sort((a, b) => a - b)
                              .map((h) => [
                                String(h),
                                h > 24 && h % 24 === 0 ? h / 24 + "d" : h + "h",
                              ])}
                            onChange={(v) => patch({ hours: +v })}
                          />
                        </div>
                        {(item.field === "rx" || item.field === "tx") && (
                          <input
                            aria-label={t("Interface", "رابط")}
                            placeholder={t(
                              "Interface name · all by default",
                              "نام رابط · پیش‌فرض همه",
                            )}
                            maxLength={63}
                            value={item.port ?? ""}
                            onChange={(e) => patch({ port: e.target.value })}
                          />
                        )}
                        {!readonly && (
                          <Button
                            variant="outline"
                            aria-busy={sample}
                            disabled={sample || !selected || !item.device}
                            onClick={sampleNow}
                          >
                            {sample
                              ? t("Sampling…", "در حال نمونه‌گیری…")
                              : t("Sample now", "نمونه‌گیری اکنون")}{" "}
                            · <bdi>{item.device}</bdi>
                          </Button>
                        )}
                        {status && (
                          <small role="status" dir="auto">
                            {status}
                          </small>
                        )}
                      </>
                    )}
                  </>
                )
              )}
              <Button
                disabled={
                  busy ||
                  !board ||
                  !drafts.every(valid) ||
                  !!notice ||
                  total > 48
                }
                onClick={() => storeTiles(drafts)}
              >
                {t("Save to canvas", "ذخیره روی بوم")}
                {drafts.length > 1 ? " · " + drafts.length : ""}
              </Button>
              {total > 48 && (
                <small role="alert">
                  {t(
                    "The canvas can hold up to 48 widgets.",
                    "ظرفیت بوم ۴۸ ابزارک است.",
                  )}
                </small>
              )}
            </fieldset>
            <div className="st-results">
              {(generating || usedModel) && (
                <div className="st-progress">
                  <div className="st-bar" role="status">
                    <strong>
                      {generating
                        ? usedModel
                          ? t("Reading MCP…", "دریافت از MCP…")
                          : t("Designing dashboard…", "طراحی داشبورد…")
                        : t("Dashboard run", "اجرای داشبورد")}
                    </strong>
                    <bdi>{usedModel || generator?.model}</bdi>
                    {generating && (
                      <Button
                        variant="outline"
                        onClick={() => request.current?.abort()}
                      >
                        {t("Stop", "توقف")}
                      </Button>
                    )}
                  </div>
                  {!!calls.length && (
                    <details
                      open={
                        generating || calls.some((c) => c.state === "failed")
                      }
                    >
                      <summary>
                        {t("MCP tool calls", "فراخوانی ابزارهای MCP")} ·{" "}
                        {calls.length}
                      </summary>
                      {calls.map((c) => (
                        <div
                          key={c.device + "/" + c.operation}
                          dir="ltr"
                          data-state={c.state}
                        >
                          <span>{c.device}</span>
                          <code>{c.operation}</code>
                          <span>
                            {c.state === "done"
                              ? "✓"
                              : c.state === "failed"
                                ? t("Failed", "ناموفق")
                                : "…"}{" "}
                            {c.ms != null && c.ms + " ms"}
                          </span>
                        </div>
                      ))}
                    </details>
                  )}
                </div>
              )}
              {!notice && !generating && (
                <div ref={previews} className="st-previews">
                  {drafts.map((d, i) => (
                    <div
                      className="st-preview"
                      key={d.id}
                      data-current={drafts.length > 1 && index === i}
                    >
                      {drafts.length > 1 && (
                        <Button variant="ghost" onClick={() => focus(i)}>
                          <bdi>
                            {i + 1} · {d.title}
                          </bdi>
                        </Button>
                      )}
                      <ScrollArea>
                      {valid(d) ? (
                        <TileBody
                          key={[
                            version,
                            d.kind,
                            d.mcp,
                            d.revision,
                            d.field,
                            d.device,
                            d.hours,
                            d.port,
                          ].join("/")}
                          tile={d}
                        />
                      ) : (
                        <small>
                          {t(
                            "Enter a title and select a valid source or add note text.",
                            "عنوان و منبع معتبر یا متن یادداشت را وارد کنید.",
                          )}
                        </small>
                      )}
                      </ScrollArea>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
        {view === "branch" && row && (
          <Branches rows={rows} current={row.key} jump={jump} />
        )}
        {view === "sources" && row && board && (
          <Inspector {...{ row, rows, jump, pin, draft }} />
        )}
        {view === "council" && row && board && (
          <Council row={row} providers={models} pin={pin} />
        )}
        {view === "devices" && server && (
          <MapPanel
            base={"metrics/" + server.key}
            revision={server.revision}
            readonly={readonly}
            version={0}
            device={router}
            pick={pick}
            inspect={(port) => {
              write("");
              edit({
                ...fresh(),
                field: "rx",
                title: router + " · " + port,
                port,
              });
              tab("artifact");
            }}
          />
        )}
      </div></ScrollArea>
    </section>
  );
}
