import { useEffect, useState } from "react";
import { FieldSelect } from "@/components/ui/field-select";
import { api, Button, useLang, type Row } from "./ui";
import { Maximize2, Minimize2, X } from "lucide-react";
import { BoardCanvas, TileBody, type Tile, type Board } from "./studio-board";
import { Branches, Council, Inspector } from "./studio-chat";
import type { Provider } from "./provider-choice";
import { chartIntent } from "./studio-model";
import { units, type Measure } from "../../../packages/core/history";
import MapPanel from "./twin";
import "./history";
import "../styles/studio.css";

type View = "artifact" | "board" | "branch" | "sources" | "council" | "devices";
export default function Studio({
  servers,
  models,
  mcp,
  device,
  rows,
  row,
  jump,
  draft,
  close,
  standalone = false,
  readonly,
}: {
  servers: Provider[];
  models: Provider[];
  mcp: string;
  device: string;
  rows: Row[];
  row?: Row;
  jump: (r: Row) => void;
  draft: (q: string) => void;
  close: () => void;
  standalone?: boolean;
  readonly: boolean;
}) {
  const t = useLang(),
    [view, tab] = useState<View>(
      standalone ? "board" : row ? "sources" : "artifact",
    ),
    [expanded, expand] = useState(false);
  const [board, load] = useState<Board>(),
    [error, fail] = useState(false),
    [busy, lock] = useState(false);
  const server = servers.find((s) => s.key === mcp) ?? servers[0];
  const [router, pick] = useState(
    server?.devices.includes(device) ? device : (server?.devices[0] ?? ""),
  );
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
  function generate(input: string) {
    const intent = chartIntent(input);
    const target = servers
      .flatMap((s) => s.devices.map((d) => ({ d, s })))
      .filter(({ d }) => input.toLowerCase().includes(d.toLowerCase()));
    const one = target.length === 1 ? target[0] : undefined;
    const field = intent.field ?? "cpu";
    return {
      ...fresh(),
      field,
      hours: intent.hours,
      kind: intent.kind,
      title: input.trim().slice(0, 98) || field,
      ...(one
        ? { mcp: one.s.key, revision: one.s.revision, device: one.d }
        : {}),
    };
  }
  const [item, edit] = useState<Tile>(() => generate(question));
  const selected = servers.find(
    (s) => s.key === item.mcp && s.revision === item.revision,
  );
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
    };
  }, []);
  async function save(tiles: Tile[]) {
    if (!board || busy) return;
    lock(true);
    fail(false);
    try {
      load(await api("studio/board", { version: board.version, tiles }, "PUT"));
      tab("board");
    } catch {
      fail(true);
    } finally {
      lock(false);
    }
  }
  function pin(update: Partial<Tile>) {
    if (!board) return;
    const raw = { ...fresh(), ...update };
    const tile: Tile = {
      id: raw.id,
      x: raw.x,
      y: raw.y,
      w: raw.w,
      h: raw.h,
      title: raw.title,
      kind: raw.kind,
      ...(raw.kind === "note"
        ? { text: raw.text }
        : raw.kind === "message" || raw.kind === "evidence"
          ? { run: raw.run, ref: raw.ref, side: raw.side }
          : raw),
    };
    void save(
      board.tiles.some((n) => n.id === tile.id)
        ? board.tiles.map((n) => (n.id === tile.id ? tile : n))
        : [...board.tiles, tile],
    );
  }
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
  function patch(v: Partial<Tile>) {
    edit((item) => ({ ...item, ...v }));
  }
  const valid =
    item.title.trim() &&
    (item.kind === "note"
      ? item.text?.trim()
      : item.run || selected?.devices.includes(item.device!));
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
      <div className="st-tabs">
        {buttons.map(([v, title]) => (
          <button
            key={v}
            onClick={() => {
              if (v === "artifact" && view !== "artifact")
                edit(generate(question));
              tab(v);
            }}
            aria-pressed={view === v}
          >
            {title}
          </button>
        ))}
      </div>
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
                  fail(false);
                })
                .catch(() => fail(true))
            }
          >
            {t("Reload", "بازخوانی")}
          </Button>
        </p>
      )}
      <div className="st-inside">
        {view === "board" &&
          board &&
          (board.tiles.length ? (
            <BoardCanvas
              board={board}
              save={save}
              edit={(tile) => {
                edit(tile);
                tab("artifact");
              }}
            />
          ) : (
            <div className="st-box">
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
          <>
            <div className="st-box">
              <div className="st-bar">
                <input
                  dir="auto"
                  aria-label={t("Describe a chart", "شرح نمودار")}
                  placeholder={t(
                    "Weekly traffic heatmap",
                    "نقشهٔ حرارتی ترافیک هفته",
                  )}
                  value={question}
                  onChange={(e) => write(e.target.value)}
                />
                <Button
                  disabled={!question.trim()}
                  onClick={() => edit(generate(question))}
                >
                  {t("Generate", "ایجاد")}
                </Button>
              </div>
              <input
                aria-label={t("Widget title", "عنوان ابزارک")}
                dir="auto"
                value={item.title}
                maxLength={100}
                onChange={(e) => patch({ title: e.target.value })}
              />
              {!item.run && (
                <FieldSelect
                  label={t("Widget type", "نوع ابزارک")}
                  value={item.kind}
                  options={[
                    ["chart", t("Trend", "روند")],
                    ["heatmap", t("Heatmap", "نقشهٔ حرارتی")],
                    ["note", t("Markdown note", "یادداشت مارک‌داون")],
                  ]}
                  onChange={(v) => patch({ kind: v as Tile["kind"] })}
                />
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
                !item.run && (
                  <>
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
                    <FieldSelect
                      label={t("Router", "روتر")}
                      value={item.device ?? ""}
                      options={(selected?.devices ?? []).map((d) => [d, d])}
                      onChange={(device) => patch({ device, port: "" })}
                    />
                    <div className="st-bar">
                      <FieldSelect
                        label={t("Metric", "شاخص")}
                        value={item.field ?? "cpu"}
                        options={Object.keys(units).map((k) => [k, k])}
                        onChange={(v) =>
                          patch({ field: v as Measure, port: "" })
                        }
                      />
                      <FieldSelect
                        label={t("Window", "بازه")}
                        value={String(item.hours ?? 24)}
                        options={[
                          ["1", "1h"],
                          ["24", "24h"],
                          ["168", "7d"],
                          ["720", "30d"],
                        ]}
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
                  </>
                )
              )}
              <Button
                disabled={busy || !board || !valid}
                onClick={() => pin(item)}
              >
                {t("Save to canvas", "ذخیره روی بوم")}
              </Button>
            </div>
            {valid && (
              <TileBody
                key={[
                  item.id,
                  item.kind,
                  item.mcp,
                  item.field,
                  item.device,
                  item.hours,
                  item.port,
                ].join("/")}
                tile={item}
              />
            )}
          </>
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
      </div>
    </section>
  );
}
