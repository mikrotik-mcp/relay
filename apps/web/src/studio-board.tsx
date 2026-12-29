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
import { Chart } from "./metrics";
import { Trace, names, type Series } from "./history";
import { metricValue } from "./metric-value";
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
    <div dir="ltr" className="st-heat">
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
    </div>
  );
}
type Snapshot = Pick<Row, "input" | "output" | "evidence">;
export function TileBody({ tile }: { tile: Tile }) {
  const t = useLang();
  const [result, set] = useState<Series | Snapshot>(),
    [error, fail] = useState(false);
  const query =
    tile.kind === "note"
      ? ""
      : tile.run
        ? "studio/run/" + tile.run
        : tile.mcp
          ? "metrics/" +
            tile.mcp +
            "/series?" +
            new URLSearchParams({
              revision: tile.revision!,
              device: tile.device!,
              field: tile.field!,
              port: tile.port ?? "",
              hours: String(tile.hours),
              ...(tile.kind === "heatmap" ? { hourly: "1" } : {}),
            })
          : "";
  useEffect(() => {
    if (!query) return;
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
          if (active && !tile.run) timer = setTimeout(read, 30000);
        });
    set(undefined);
    fail(false);
    void read();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [query, tile.run]);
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
  const t = useLang(),
    tile = data.tile as Tile;
  const a = useContext(BoardActions)!;
  return (
    <div className="st-widget">
      {!a.noc && (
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
      <div className="nodrag nowheel nopan st-body">
        <TileBody tile={tile} />
      </div>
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
        {!noc && (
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
      </BoardActions.Provider>
      {popup &&
        createPortal(
          <div className="st-monitor">
            <b>{popup.tile.title}</b>
            <TileBody tile={popup.tile} />
          </div>,
          popup.win.document.body,
        )}
    </div>
  );
}
export function BoardCanvas(props: Parameters<typeof Layout>[0]) {
  return (
    <ReactFlowProvider key={props.board.version}>
      <Layout {...props} />
    </ReactFlowProvider>
  );
}
