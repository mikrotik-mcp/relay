import { useLiveState, usePageVisible } from "./live-state";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useFeed, FeedStatus, FeedFailure } from "./pulse";
import {
  liveChannel,
  measurement,
  type Channel,
} from "../../../packages/core/pulse";
import { createContext, useContext, useEffect, useState, useRef } from "react";
import { createPortal } from "react-dom";
import {
  Controls,
  NodeResizer,
  ReactFlowProvider,
  useReactFlow,
  type NodeProps,
  type Node,
} from "@xyflow/react";
import { Canvas } from "@/components/ai-elements/canvas";
import { Pencil, PictureInPicture2, X, Save, Maximize2 } from "lucide-react";
import type { Tile } from "../../api/studio";
import { hour, type Point } from "../../../packages/core/history";
import { api, Button, useLang, type Row } from "./ui";
import { Answer } from "./answer";
import { InterfacePanel } from "./interface-panel";
import { Chart } from "./metrics";
import { Trace, names, type Series } from "./history";
import { metricValue } from "./metric-value";
import type { Reading } from "../../../packages/core/telemetry";
export type { Tile };

function Heatmap({ data, tile }: { data: Series; tile: Tile }) {
  const t = useLang(),
    [selected, select] = useState<Point>();
  const times = new Map(data.points.map((p) => [p.at, p]));
  const day = hour * 24,
    start = Math.floor(data.start / day) * day;
  const high = Math.max(1, ...data.points.map((p) => p.mean));
  const active = (selected && times.get(selected.at)) || data.points.at(-1);
  return (
    <ScrollArea axis="both" className="st-heat-area"><div dir="ltr" className="st-heat">
      <small>{t("Hourly average · UTC", "میانگین ساعتی · UTC")}</small>
      <div>
        {Array.from(
          { length: Math.floor((data.end - start) / day) + 1 },
          (_, i) => (
            <div key={i}>
              <small>
                {new Date(start + i * day).toISOString().slice(5, 10)}
              </small>
              {Array.from({ length: 24 }, (_, j) => {
                const at = start + i * day + j * hour,
                  p = times.get(at);
                return (
                  <button
                    key={j}
                    disabled={!p}
                    aria-label={
                      new Date(at)
                        .toISOString()
                        .slice(0, 13)
                        .replace("T", " ") +
                      ":00 UTC · " +
                      metricValue(p?.mean, tile.field!)
                    }
                    title={
                      new Date(at).toISOString() +
                      " · " +
                      metricValue(p?.mean, tile.field!)
                    }
                    aria-pressed={p?.at === active?.at && !!p}
                    onFocus={() => select(p)}
                    onMouseEnter={() => select(p)}
                    onClick={() => select(p)}
                    style={
                      p
                        ? {
                            background: "var(--accent)",
                            opacity: 0.2 + (0.8 * p.mean) / high,
                          }
                        : undefined
                    }
                  />
                );
              })}
            </div>
          ),
        )}
      </div>
      {active ? (
        <p>
          {new Date(active.at).toISOString().slice(0, 13).replace("T", " ")}:00
          · {metricValue(active.mean, tile.field!)} · ×{active.count}
        </p>
      ) : (
        <small>{t("No samples", "بدون نمونه")}</small>
      )}
    </div></ScrollArea>
  );
}
function MetricView({ series, tile }: { series: Series; tile: Tile }) {
  const t = useLang(),
    field = tile.field!,
    fa = t("en", "fa") === "fa";
  const { points, latest } = series;
  const last = points.at(-1);
  const [stamp, inspect] = useState<number>();
  const current = points.find((p) => p.at === stamp) ?? last;
  const format = (p: Point) => metricValue(p.mean, field, fa);
  const time = (p: Point) =>
    new Date(p.at).toLocaleString(fa ? "fa-IR" : "en-GB", {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
  const high = Math.max(1, ...points.map((p) => p.mean));
  if (!last)
    return (
      <p className="nt-empty">
        {t(
          "No measurements in this window",
          "داده‌ای در این بازه ثبت نشده است",
        )}
      </p>
    );
  return (
    <div className="st-metric">
      {latest && latest.at > last.at && (
        <small role="status">
          {t(
            "Metric unavailable in the latest sample. Earlier data shown.",
            "این شاخص در آخرین نمونه موجود نیست. دادهٔ قبلی نمایش داده می‌شود.",
          )}
        </small>
      )}
      {tile.kind === "table" ? (
        <ScrollArea className="st-data">
          <table>
            <thead>
              <tr>
                <th>{t("Sample time", "زمان نمونه")}</th>
                <th>{t("Value / mean", "مقدار یا میانگین")}</th>
                <th>{t("Count", "تعداد")}</th>
              </tr>
            </thead>
            <tbody>
              {points.toReversed().map((p) => (
                <tr key={p.at}>
                  <td>{time(p)}</td>
                  <td>
                    <bdi>{format(p)}</bdi>
                  </td>
                  <td>{p.count}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </ScrollArea>
      ) : (
        <>
          <small>
            {last.count > 1
              ? t("Latest bin average", "میانگین آخرین بخش")
              : t("Last reading", "آخرین مقدار ثبت‌شده")}
          </small>
          <h2>
            <bdi dir="ltr">{format(last)}</bdi>
          </h2>
          <small>{time(last)}</small>
          {tile.kind === "bars" && (
            <>
              <ScrollArea axis="horizontal" className="st-bars-area"><div className="st-bars" dir="ltr">
                {points.map((p) => (
                  <button
                    key={p.at}
                    aria-pressed={p === current}
                    onFocus={() => inspect(p.at)}
                    onPointerEnter={() => inspect(p.at)}
                    onClick={() => inspect(p.at)}
                    aria-label={time(p) + " · " + format(p)}
                    title={time(p) + " · " + format(p)}
                    style={{ height: Math.max(1, (p.mean / high) * 100) + "%" }}
                  />
                ))}
              </div></ScrollArea>
              {current && (
                <small>
                  <bdi>{time(current)}</bdi> · <bdi>{format(current)}</bdi> · ×{" "}
                  {current.count}
                </small>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}
type Snapshot = Pick<Row, "input" | "output" | "evidence">;
type Source = {
  mcp: string;
  revision: string;
  devices: string[];
  channel: Channel;
};
const Streams = createContext<Record<string, ReturnType<typeof useFeed>>>({});
function sourceId(tile: Tile) {
  return JSON.stringify([
    tile.mcp,
    tile.revision,
    liveChannel(tile.field),
    tile.device,
  ]);
}
function StreamsFor({
  groups,
  children,
}: {
  groups: Source[];
  children: React.ReactNode;
}) {
  const parent = useContext(Streams);
  const [first, ...rest] = groups;
  const feed = useFeed(
    first.mcp,
    first.devices,
    [first.channel],
    true,
    first.revision,
  );
  const value = { ...parent };
  for (const device of first.devices)
    value[JSON.stringify([first.mcp, first.revision, first.channel, device])] =
      feed;
  return (
    <Streams.Provider value={value}>
      {rest.length ? (
        <StreamsFor groups={rest}>{children}</StreamsFor>
      ) : (
        children
      )}
    </Streams.Provider>
  );
}
function StreamingTile({ tile }: { tile: Tile }) {
  const shared = useContext(Streams)[sourceId(tile)];
  const single = useFeed(
    tile.mcp!,
    [tile.device!],
    [liveChannel(tile.field)!],
    !shared,
    tile.revision,
  );
  const feed = shared ?? single;
  const frame = feed.frames[tile.device + "/" + liveChannel(tile.field)];
  const [points, set] = useLiveState<Point[]>(["widget", tile.id, sourceId(tile), tile.field, tile.port, tile.hours], []);
  useEffect(() => {
    const n = measurement(frame, tile.field!, tile.port);
    if (!frame || n === undefined) return;
    const at = frame.at;
    set((old) => [
      ...old
        .filter((p) => p.at < at && p.at >= at - tile.hours! * hour)
        .slice(-1799),
      { at, count: 1, mean: n, min: n, max: n },
    ]);
  }, [frame, tile.field, tile.hours, tile.port]);
  const end = points.at(-1)?.at ?? Date.now();
  const buckets = new Map<number, Point>();
  if (tile.kind === "heatmap")
    for (const p of points) {
      const at = Math.floor(p.at / hour) * hour,
        old = buckets.get(at);
      buckets.set(
        at,
        old
          ? {
              at,
              count: old.count + 1,
              min: Math.min(old.min, p.mean),
              max: Math.max(old.max, p.mean),
              mean: (old.mean * old.count + p.mean) / (old.count + 1),
            }
          : { ...p, at },
      );
    }
  const series = {
    start: points[0]?.at ?? end,
    end,
    points: tile.kind === "heatmap" ? [...buckets.values()] : points,
    count: points.length,
    failed: 0,
    ports: [],
  };
  const waiting = measurement(frame, tile.field!, tile.port) === undefined;
  const t = useLang();
  return (
    <div className="pl-live-tile nt st-chart">
      <small>
        <bdi>{tile.device}</bdi> · {t(...names[tile.field!])}{" "}
        {tile.port && <bdi>{tile.port}</bdi>}
      </small>
      <FeedStatus {...feed} />
      {waiting && (
        <p role="status">
          {frame?.fault ? (
            <FeedFailure frame={frame} />
          ) : (
            t("Waiting for a measurement", "در انتظار اندازه‌گیری")
          )}
        </p>
      )}
      {waiting && !(frame?.fault && points.length) ? null : tile.kind === "heatmap" ? (
        <Heatmap data={series} tile={tile} />
      ) : tile.kind === "chart" ? (
        <Trace series={series} field={tile.field!} />
      ) : (
        <MetricView series={series} tile={tile} />
      )}
    </div>
  );
}
export function TileBody({ tile }: { tile: Tile }) {
  if (tile.kind === "interfaces")
    return (
      <InterfacePanel
        tile={tile.id}
        key={JSON.stringify([tile.mcp, tile.revision])}
        mcp={tile.mcp!}
        revision={tile.revision!}
      />
    );
  return tile.live &&
    tile.mcp &&
    tile.device &&
    tile.revision &&
    liveChannel(tile.field) ? (
    <StreamingTile
      key={JSON.stringify([sourceId(tile), tile.field, tile.port, tile.hours])}
      tile={tile}
    />
  ) : (
    <HistoryBody tile={tile} />
  );
}
function HistoryBody({ tile }: { tile: Tile }) {
  const t = useLang();
  const visible = usePageVisible();
  const [result, set] = useState<Series | Snapshot | { reading: Reading }>(),
    [error, fail] = useState(false);
  const query =
    tile.kind === "note"
      ? ""
      : tile.kind === "snapshot"
        ? "studio/reading/" + tile.ref
        : tile.run
          ? "studio/run/" + tile.run
          : tile.mcp
            ? "metrics/" +
              tile.mcp +
              "/series?" +
              new URLSearchParams({
                studio: "1",
                revision: tile.revision!,
                device: tile.device!,
                field: tile.field!,
                port: tile.port ?? "",
                hours: String(tile.hours),
                ...(tile.kind === "heatmap" ? { hourly: "1" } : {}),
              })
            : "";
  useEffect(() => set(undefined), [query]);
  useEffect(() => {
    if (!query || !visible) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    const read = () =>
      api(query)
        .then((value) => {
          if (active) {
            set(value);
            fail(false);
          }
        })
        .catch(() => {
          if (active) {
            fail(true);
            set(undefined);
          }
        })
        .finally(() => {
          if (active && !tile.run && tile.kind !== "snapshot")
            timer = setTimeout(read, 30000);
        });
    fail(false);
    void read();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [query, tile.run, tile.kind, visible]);
  if (tile.kind === "note")
    return (
      <div className="answer" dir="auto">
        <Answer breaks>{tile.text ?? ""}</Answer>
      </div>
    );
  if (error || !result)
    return (
      <small>
        {error
          ? t("Source unavailable", "منبع در دسترس نیست")
          : t("Loading…", "در حال بارگیری…")}
      </small>
    );
  if ("reading" in result)
    return (
      <>
        <small>
          <bdi>{result.reading.device}</bdi> · {t("Snapshot", "نمونهٔ ثبت‌شده")}{" "}
          · {new Date(result.reading.at).toLocaleString()}
        </small>
        <Chart reading={result.reading} detail />
      </>
    );
  if ("input" in result) {
    if (tile.kind === "message")
      return (
        <div className="answer" dir="auto">
          <Answer>{result[tile.side!]}</Answer>
        </div>
      );
    const e = result.evidence.find((x) => x.ref === tile.ref);
    return e ? (
      <>
        <small>
          {e.device} · {e.tool} · {new Date(e.at).toLocaleString()}
        </small>
        {e.metric ? <Chart reading={e} /> : <p dir="auto">{e.value}</p>}
      </>
    ) : (
      <small>{t("Source unavailable", "منبع در دسترس نیست")}</small>
    );
  }
  return (
    <div className="nt st-chart">
      <small>
        <bdi>{tile.device}</bdi> · {t(...names[tile.field!])}
        {tile.port && (
          <>
            {" "}
            · <bdi>{tile.port}</bdi>
          </>
        )}{" "}
        · <bdi dir="ltr">{tile.hours}h</bdi>
      </small>
      {tile.kind === "heatmap" ? (
        <Heatmap key={query} data={result} tile={tile} />
      ) : tile.kind !== "chart" ? (
        <MetricView series={result} tile={tile} />
      ) : (
        <Trace key={query} series={result} field={tile.field!} />
      )}
    </div>
  );
}
type Actions = {
  edit: (tile: Tile) => void;
  remove: (id: string) => void;
  monitor: (tile: Tile) => void;
  noc: boolean;
};
const BoardActions = createContext<Actions | null>(null);
function Widget({ data, selected }: NodeProps) {
  return <WidgetFrame tile={data.tile as Tile} selected={selected} />;
}
function WidgetFrame({ tile, selected }: { tile: Tile; selected?: boolean }) {
  const t = useLang();
  const a = useContext(BoardActions)!;
  return (
    <div className="st-widget">
      {!a.noc && selected !== undefined && (
        <NodeResizer
          isVisible={selected}
          minWidth={250}
          minHeight={180}
          maxWidth={2000}
          maxHeight={1500}
        />
      )}
      <div className="st-handle">
        <b dir="auto">{tile.title}</b>
        {!a.noc && (
          <>
            <button
              className="nodrag"
              aria-label={t("Edit widget", "ویرایش ابزارک")}
              onClick={() => a.edit(tile)}
            >
              <Pencil />
            </button>
            <button
              className="nodrag"
              aria-label={t("Picture in picture", "تصویر در تصویر")}
              onClick={() => a.monitor(tile)}
            >
              <PictureInPicture2 />
            </button>
            <button
              className="nodrag"
              aria-label={t("Remove widget", "حذف ابزارک")}
              onClick={() => a.remove(tile.id)}
            >
              <X />
            </button>
          </>
        )}
      </div>
      <ScrollArea className="nodrag nowheel nopan st-body">
        <TileBody tile={tile} />
      </ScrollArea>
    </div>
  );
}
const types = { widget: Widget };
export type Board = { tiles: Tile[]; version: string };
function Layout({
  board,
  save,
  edit,
}: {
  board: Board;
  save: (tiles: Tile[]) => void;
  edit: (t: Tile) => void;
}) {
  const t = useLang(),
    flow = useReactFlow(),
    ref = useRef<HTMLDivElement>(null);
  const [narrow, setNarrow] = useState(false);
  const compact =
    narrow && board.tiles.length === 1 && board.tiles[0].kind === "interfaces";
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) =>
      setNarrow(entry.contentRect.width < 700),
    );
    observer.observe(ref.current!);
    return () => observer.disconnect();
  }, []);
  const [noc, setNoc] = useState(false),
    [popup, open] = useState<{ win: Window; tile: Tile }>(),
    [error, fail] = useState(false);
  const nodes: Node[] = board.tiles.map((tile) => ({
    id: tile.id,
    position: { x: tile.x, y: tile.y },
    type: "widget",
    width: tile.w,
    height: tile.h,
    dragHandle: ".st-handle",
    data: { tile },
  }));
  const read = () =>
    flow.getNodes().map((n) => ({
      ...(n.data.tile as Tile),
      ...n.position,
      w: n.width ?? n.measured?.width ?? 510,
      h: n.height ?? n.measured?.height ?? 490,
    }));
  async function monitor(tile: Tile) {
    try {
      popup?.win.close();
      const pip = (
        window as Window & {
          documentPictureInPicture?: {
            requestWindow: (o: object) => Promise<Window>;
          };
        }
      ).documentPictureInPicture;
      const win = pip
        ? await pip.requestWindow({ width: 490, height: 530 })
        : window.open("", "_blank", "popup,width=490,height=530");
      if (!win) throw Error();
      win.document.documentElement.className =
        document.documentElement.className;
      win.document.documentElement.dir = document.documentElement.dir;
      win.document.title = tile.title;
      document
        .querySelectorAll("style,link[rel=stylesheet]")
        .forEach((n) => win.document.head.append(n.cloneNode(true)));
      win.addEventListener(
        "pagehide",
        () => open((p) => (p?.win === win ? undefined : p)),
        { once: true },
      );
      open({ win, tile });
    } catch {
      fail(true);
    }
  }
  useEffect(() => () => popup?.win.close(), [popup]);
  useEffect(() => {
    const exit = () => {
      if (!document.fullscreenElement) setNoc(false);
    };
    document.addEventListener("fullscreenchange", exit);
    return () => document.removeEventListener("fullscreenchange", exit);
  }, []);
  return (
    <div ref={ref} className={"st-layout" + (noc ? " noc" : "")}>
      <div className="st-bar">
        {!noc && !compact && (
          <Button onClick={() => save(read())}>
            <Save size={14} />
            {t("Save layout", "ذخیرهٔ چیدمان")}
          </Button>
        )}
        <Button
          onClick={() => {
            if (noc) {
              if (document.fullscreenElement) void document.exitFullscreen();
              setNoc(false);
            } else {
              setNoc(true);
              void ref.current?.requestFullscreen?.().catch(() => {});
            }
            setTimeout(
              () => void flow.fitView({ maxZoom: 1, padding: 0.2 }),
              250,
            );
          }}
        >
          <Maximize2 size={14} />
          {noc ? t("Exit NOC", "خروج از پایش") : "NOC"}
        </Button>
        {error && (
          <small>
            {t("Allow pop-ups to monitor", "برای نمایش پنجره اجازه دهید")}
          </small>
        )}
      </div>
      <BoardActions.Provider
        value={{
          edit,
          remove: (id) => save(read().filter((n) => n.id !== id)),
          monitor,
          noc,
        }}
      >
        {compact ? (
          <div className="if-compact">
            <WidgetFrame tile={board.tiles[0]} />
          </div>
        ) : (
          <div className="st-plane" dir="ltr">
            <Canvas
              nodeTypes={types}
              defaultNodes={nodes}
              nodesConnectable={false}
              nodesDraggable={!noc}
              deleteKeyCode={null}
              attributionPosition="top-right"
              fitViewOptions={{ maxZoom: 1, padding: 0.2 }}
              panOnScroll={false}
              panOnDrag
              selectionOnDrag={false}
              minZoom={0.12}
              maxZoom={1.6}
            >
              <Controls showInteractive={false} />
            </Canvas>
          </div>
        )}
      </BoardActions.Provider>
      {popup &&
        createPortal(
          <div className="st-monitor"><ScrollArea className="h-full">
            <b>{popup.tile.title}</b>
            <TileBody tile={popup.tile} />
          </ScrollArea></div>,
          popup.win.document.body,
        )}
    </div>
  );
}
export function BoardCanvas(props: Parameters<typeof Layout>[0]) {
  const groups: Source[] = [];
  for (const tile of props.board.tiles) {
    const { mcp, revision, device } = tile,
      channel = liveChannel(tile.field);
    if (!tile.live || !channel || !device || !mcp || !revision) continue;
    const matches = groups.filter(
      (g) => g.mcp === mcp && g.revision === revision && g.channel === channel,
    );
    if (matches.some((g) => g.devices.includes(device))) continue;
    const group = matches.find((g) => g.devices.length < 16);
    if (group) group.devices.push(device);
    else groups.push({ mcp, revision, devices: [device], channel });
  }
  return (
    <ReactFlowProvider key={props.board.version}>
      {groups.length ? (
        <StreamsFor key={JSON.stringify(groups)} groups={groups}>
          <Layout {...props} />
        </StreamsFor>
      ) : (
        <Layout {...props} />
      )}
    </ReactFlowProvider>
  );
}
