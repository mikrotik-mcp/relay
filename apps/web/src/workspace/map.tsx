import { ScrollArea } from "@/components/ui/scroll-area";
import { useState, useEffect } from "react";
import {
  MessageSquare,
  Wrench,
  Cpu,
  GitFork,
  ScanSearch,
  Trash2,
} from "lucide-react";
import { readableDurations } from "../duration";
import {
  addEdge,
  useNodesState,
  useEdgesState,
  type NodeProps,
} from "@xyflow/react";
import { Canvas } from "@/components/ai-elements/canvas";
import {
  Node,
  NodeHeader,
  NodeTitle,
  NodeDescription,
} from "@/components/ai-elements/node";
import { Connection } from "@/components/ai-elements/connection";
import { Edge } from "@/components/ai-elements/edge";
import { Toolbar } from "@/components/ai-elements/toolbar";
import { Controls } from "@/components/ai-elements/controls";
import { Panel } from "@/components/ai-elements/panel";
import { Flowchart } from "@/components/beautiful-ui/flowchart";
import {
  Steps,
  StepsTrigger,
  StepsContent,
} from "@/components/prompt-kit/steps";
import { useLang, Button as B } from "../ui";
import { callsFor, type Run } from "./index";
function Stage({ data }: NodeProps) {
  const t = useLang();
  const Icon =
    data.side === "start" ? MessageSquare : data.side === "call" ? Wrench : Cpu;
  return (
    <Node
      data-side={String(data.side)}
      data-active={data.active ? "true" : undefined}
      className="kit-node"
      handles={{
        vertical: !!data.vertical,
        target: data.side !== "start",
        source: data.side !== "end",
      }}
    >
      <NodeHeader>
        <span className="rw-node-icon">
          <Icon size={17} />
        </span>
        <NodeTitle dir="auto">{String(data.title)}</NodeTitle>
        <NodeDescription dir="auto">{String(data.detail)}</NodeDescription>
      </NodeHeader>
      <Toolbar>
        <B
          onClick={() =>
            navigator.clipboard.writeText(
              String(data.title) + " · " + data.detail,
            )
          }
        >
          {t("Copy step", "کپی مرحله")}
        </B>
      </Toolbar>
    </Node>
  );
}
const nodeTypes = { stage: Stage },
  edgeTypes = { run: Edge.Animated, note: Edge.Temporary };
export default function MapView({ row, visit }: Run) {
  const t = useLang();
  const calls = callsFor(row);
  const [narrow, setNarrow] = useState(
    () => matchMedia("(max-width: 700px)").matches,
  );
  const [all, showAll] = useState(false);
  const [branch, setBranch] = useState("1");
  const vertical = narrow && !all;
  useEffect(() => {
    const mq = matchMedia("(max-width: 700px)");
    const change = () => setNarrow(mq.matches);
    mq.addEventListener("change", change);
    return () => mq.removeEventListener("change", change);
  }, []);
  const stages = [
    {
      title: t("Request", "درخواست"),
      detail: row.input,
      side: "start",
    },
    ...calls.map((c) => ({
      title: c.operation,
      detail: c.device + " · " + c.statusLabel,
      side: "call",
    })),
    { title: row.config.model || "Relay", detail: row.status, side: "end" },
  ];
  const mid = Math.max(0, calls.length - 1) * 77;
  const initial = stages.map((data, i) => ({
    id: data.side === "end" ? "end" : String(i),
    type: "stage",
    deletable: false,
    data,
    position: {
      x:
        i === 0
          ? 0
          : i === stages.length - 1
            ? calls.length
              ? 620
              : 310
            : 310,
      y: data.side === "call" ? (i - 1) * 154 : mid,
    },
  }));
  const end = "end";
  const links = calls.length
    ? calls.flatMap((_, i) => [
        ["0", String(i + 1)],
        [String(i + 1), end],
      ])
    : [["0", end]];
  const [highlight, setHighlight] = useState("0");
  const [layout, arrange, onNodesChange] =
    useNodesState<import("@xyflow/react").Node>(initial);
  const choose = (id: string) => {
    setHighlight(id);
    if (id !== "0" && id !== "end") setBranch(id);
  };
  const path = initial.filter(
    (n) => !vertical || n.data.side !== "call" || n.id === branch,
  );
  const nodes = path.map((n, i) => ({
    ...n,
    ...(vertical
      ? { position: { x: 0, y: i * 127 } }
      : layout.find((x) => x.id === n.id)),
    data: { ...n.data, vertical, active: n.id === highlight },
  }));
  const [notes, setNotes, onEdgesChange] = useEdgesState<
    import("@xyflow/react").Edge
  >([]);
  const edges = links.map(([source, target]) => ({
    id: source + "-" + target,
    type: "run",
    source,
    target,
    deletable: false,
    selectable: false,
    style: {
      stroke:
        source === highlight || target === highlight
          ? "var(--rw-blue)"
          : "var(--rw-rule)",
      strokeWidth: 1.6,
    },
  }));
  const current = initial.find((n) => n.id === highlight) ?? initial[0];
  const call = calls[Number(current.id) - 1];
  const result = call?.result;
  const detail = result
    ? readableDurations(result.value, t("en", "fa") === "fa")
    : current.data.detail;
  return (
    <div className="kit-stack">
      <div className="kit-line rw-section">
        <GitFork />
        <h2>{t("Request flow", "جریان درخواست")}</h2>
        <small>
          {vertical
            ? t(
                "Select a step to inspect its result.",
                "برای دیدن نتیجه، مرحله را انتخاب کنید.",
              )
            : t(
                "Drag nodes to rearrange. Dotted links are private notes for this view.",
                "گره‌ها را جابه‌جا کنید. پیوندهای نقطه‌چین فقط در همین نما هستند.",
              )}
        </small>
      </div>
      {narrow && calls.length > 1 && (
        <div className="kit-line">
          <small>
            {vertical
              ? t("Tool path", "مسیر ابزار") +
                " " +
                branch +
                " / " +
                calls.length
              : t("All paths", "همهٔ مسیرها")}
          </small>
          <B variant="outline" onClick={() => showAll(!all)}>
            {all
              ? t("Focus path", "تمرکز روی مسیر")
              : t("Show all paths", "نمایش همهٔ مسیرها")}
          </B>
        </div>
      )}
      <div className="kit-canvas" dir="ltr">
        <Canvas
          key={vertical ? "column" : "graph"}
          nodes={nodes}
          nodesDraggable={!vertical}
          edges={[...edges, ...notes].filter(
            (e) =>
              !vertical ||
              ((e.source === "0" || e.source === branch) &&
                (e.target === "end" || e.target === branch)),
          )}
          fitViewOptions={{ padding: vertical ? 0.21 : 0.1 }}
          minZoom={0.18}
          nodeTypes={nodeTypes}
          edgeTypes={edgeTypes}
          connectionLineComponent={Connection}
          onConnect={(c) =>
            setNotes((prev) => addEdge({ ...c, type: "note" }, prev))
          }
          onNodesChange={
            vertical
              ? undefined
              : (changes) => {
                  if (nodes.length !== layout.length) arrange(nodes);
                  onNodesChange(changes);
                }
          }
          onEdgesChange={onEdgesChange}
          panOnDrag
          selectionOnDrag={false}
          onNodeClick={(_, n) => choose(n.id)}
        >
          <Controls showInteractive={false} />
          {!!notes.length && (
            <Panel position="top-right">
              <B variant="ghost" onClick={() => setNotes([])}>
                <Trash2 />
                {t("Clear notes", "پاک کردن پیوندها")}
              </B>
            </Panel>
          )}
        </Canvas>
      </div>
      <div className="rw-route" aria-label={t("Flow steps", "مراحل جریان")}>
        {initial.map((n) => (
          <button
            key={n.id}
            aria-pressed={n.id === highlight}
            onClick={() => choose(n.id)}
          >
            {n.data.side === "call" ? (
              <Wrench />
            ) : n.data.side === "start" ? (
              <MessageSquare />
            ) : (
              <Cpu />
            )}
            <bdi>{n.data.title}</bdi>
          </button>
        ))}
      </div>
      <section className="rw-panel rw-stage">
        <div className="kit-line">
          <h2>
            <bdi>{current.data.title}</bdi>
          </h2>
          {result && (
            <B
              variant="outline"
              onClick={() => visit("evidence", row.evidence.indexOf(result))}
            >
              <ScanSearch />
              {t("View evidence", "مشاهدهٔ شواهد")}
            </B>
          )}
        </div>
        {call && (
          <small>
            <bdi>
              {call.device} · {call.statusLabel}
            </bdi>
          </small>
        )}
        <ScrollArea className="rw-text-area"><p dir="auto">{detail}</p></ScrollArea>
      </section>
      <Steps defaultOpen={false}>
        <StepsTrigger>{t("Compact map", "نقشهٔ فشرده")}</StepsTrigger>
        <StepsContent>
          <Flowchart
            nodes={initial.map((n) => ({
              id: n.id,
              label: n.data.title,
              status:
                row.status === "running"
                  ? "running"
                  : row.status === "done"
                    ? "complete"
                    : "pending",
              x: n.position.x,
              y: n.position.y,
            }))}
            edges={links.map(([from, to]) => ({ from, to }))}
            onSelect={choose}
          />
        </StepsContent>
      </Steps>
    </div>
  );
}
