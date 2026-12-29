import { useEffect, useRef, useState } from "react";
import { FieldSelect } from "@/components/ui/field-select";
import { api, Button, useLang, type Row } from "./ui";
import { Maximize2, Minimize2, X } from "lucide-react";
import { BoardCanvas, TileBody, type Tile, type Board } from "./studio-board";
import { Branches, Council, Inspector } from "./studio-chat";
import type { Provider } from "./provider-choice";
import { chartIntent, chartTargets } from "./studio-model";
import { units, type Measure } from "../../../packages/core/history";
import MapPanel from "./twin";
import { names } from "./history";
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
  fromDashboard = false,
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
  fromDashboard?: boolean;
  readonly: boolean;
}) {
  const t = useLang(),
    [view, tab] = useState<View>(
      standalone && !fromDashboard ? "board" : row ? "sources" : "artifact",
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
    focus(0);
    setDrafts([tile]);
    explain("");
  }
  function generate(input: string) {
    if (!input.trim()) return;
    const intent = chartIntent(input);
    const current =
      servers.find((s) => s.key === item.mcp && s.revision === item.revision) ??
      server;
    const targets = chartTargets(input, servers, current);
    if (!intent.field)
      return explain(
        t(
          "Choose a metric or describe CPU, memory, traffic or VPN activity.",
          "شاخص را انتخاب کنید یا پردازنده، رم، ترافیک یا VPN را در درخواست بنویسید.",
        ),
      );
    if (intent.hours < 1 || intent.hours > 720)
      return explain(
        t(
          "Choose a time window from 1 to 720 whole hours.",
          "بازه را بین ۱ تا ۷۲۰ ساعت کامل وارد کنید.",
        ),
      );
    if (intent.port && intent.port.length > 63)
      return explain(
        t(
          "Interface names can have up to 63 characters.",
          "نام رابط حداکثر ۶۳ نویسه است.",
        ),
      );
    if (!targets.length && current && !/(?:^|\s)@\S/.test(input)) {
      const device = item.device ?? router;
      if (current.devices.includes(device))
        targets.push({ device, server: current });
    }
    if (!targets.length)
      return explain(
        t(
          "Select an available router first.",
          "ابتدا یک روتر در دسترس را انتخاب کنید.",
        ),
      );
    const metrics = [intent.field, ...(intent.more ?? [])];
    if (targets.length * metrics.length > 48)
      return explain(
        t(
          "Narrow the request to 48 widgets or fewer.",
          "درخواست را به حداکثر ۴۸ ابزارک محدود کنید.",
        ),
      );
    const many = targets.length * metrics.length > 1;
    const next = targets.flatMap(({ device, server: s }) =>
      metrics.map((field) => ({
        ...fresh(),
        field,
        hours: intent.hours,
        kind: intent.kind,
        title: many
          ? (device + " · " + t(...names[field])).slice(0, 100)
          : input.trim().slice(0, 100),
        mcp: s.key,
        revision: s.revision,
        device,
        port: field === "rx" || field === "tx" ? intent.port : undefined,
      })),
    );
    if (
      !many &&
      !item.run &&
      board?.tiles.some((tile) => tile.id === item.id)
    ) {
      const { id, x, y, w, h } = item;
      Object.assign(next[0], { id, x, y, w, h });
    }
    explain("");
    focus(0);
    setDrafts(next);
  }
  const selected = servers.find(
    (s) => s.key === item.mcp && s.revision === item.revision,
  );
  useEffect(() => {
    if (row && chartIntent(row.input).field) generate(row.input);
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
          : kind === "message" || kind === "evidence"
            ? { run, ref, side }
            : { mcp, revision, device, field, hours, port }),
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
            s.devices.includes(d.device!),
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
      <div className="st-tabs">
        {buttons.map(([v, title]) => (
          <button
            key={v}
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
                write("");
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
          <div className="st-builder">
            <div className="st-box st-editor">
              <strong>{t("Describe a chart", "شرح نمودار")}</strong>
              <form
                className="st-bar"
                onSubmit={(e) => {
                  e.preventDefault();
                  generate(question);
                }}
              >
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
                <Button disabled={!question.trim()} type="submit">
                  {t("Generate", "ایجاد")}
                </Button>
              </form>
              <div className="st-examples">
                {[
                  t("CPU and RAM · 24h", "پردازنده و رم ۲۴ ساعت"),
                  t("Weekly traffic heatmap", "نقشهٔ حرارتی ترافیک هفته"),
                  t("CPU on all routers", "پردازنده همه روترها"),
                ].map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => {
                      write(q);
                      generate(q);
                    }}
                  >
                    {q}
                  </button>
                ))}
              </div>
              {notice && <p role="alert">{notice}</p>}
              {!notice && (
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
                    i + 1 + " / " + drafts.length + " · " + d.title,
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
              {!item.run && (
                <>
                  <small>{t("Widget type", "نوع ابزارک")}</small>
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
                !item.run && (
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
                    <FieldSelect
                      label={t("Router", "روتر")}
                      value={item.device ?? ""}
                      options={(selected?.devices ?? []).map((d) => [d, d])}
                      onChange={(device) => patch({ device, port: "" })}
                    />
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
            </div>
            {!notice && (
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
                  </div>
                ))}
              </div>
            )}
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
      </div>
    </section>
  );
}
