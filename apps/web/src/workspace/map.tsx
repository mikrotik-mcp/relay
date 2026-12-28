import { useState } from "react";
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
  StepsItem,
} from "@/components/prompt-kit/steps";
import { useLang, Button as B } from "../ui";
import { callsFor, type Run } from "./index";
function Stage({ data }: NodeProps) {
  const t = useLang();
  return (
    <Node
      className="kit-node"
      handles={{ target: data.side !== "start", source: data.side !== "end" }}
    >
      <NodeHeader>
        <NodeTitle>{String(data.title)}</NodeTitle>
        <NodeDescription>{String(data.detail)}</NodeDescription>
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
export default function MapView({ row }: Run) {
  const t = useLang();
  const calls = callsFor(row);
  const stages = [
    {
      title: t("Request", "درخواست"),
      detail: row.input.slice(0, 65),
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
    id: String(i),
    type: "stage",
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
  const end = String(stages.length - 1);
  const links = calls.length
    ? calls.flatMap((_, i) => [
        ["0", String(i + 1)],
        [String(i + 1), end],
      ])
    : [["0", end]];
  const [nodes, , onNodesChange] =
    useNodesState<import("@xyflow/react").Node>(initial);
  const [edges, setEdges, onEdgesChange] = useEdgesState<
    import("@xyflow/react").Edge
  >(
    links.map(([source, target]) => ({
      id: source + "-" + target,
      type: "run",
      source,
      target,
      deletable: false,
    })),
  );
  const [highlight, setHighlight] = useState(0);
  return (
    <div className="kit-stack">
      <div className="kit-line">
        <h2>{t("Request flow", "جریان درخواست")}</h2>
        <small>
          {t(
            "Drag nodes to rearrange. Dotted links are private notes for this view.",
            "گره‌ها را جابه‌جا کنید. پیوندهای نقطه‌چین فقط در همین نما هستند.",
          )}
        </small>
      </div>
      <div className="kit-canvas" dir="ltr">
        <Canvas
          nodes={nodes}
          edges={edges}
          minZoom={0.18}
          nodeTypes={nodeTypes}
          edgeTypes={edgeTypes}
          connectionLineComponent={Connection}
          onConnect={(c) =>
            setEdges((prev) => addEdge({ ...c, type: "note" }, prev))
          }
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          panOnDrag
          selectionOnDrag={false}
          onNodeClick={(_, n) => setHighlight(+n.id)}
        >
          <Controls showInteractive={false} />
          <Panel position="top-right">
            <B
              disabled={edges.length === links.length}
              variant="ghost"
              onClick={() =>
                setEdges((es) => es.filter((e) => e.type === "run"))
              }
            >
              {t("Clear notes", "پاک کردن پیوندها")}
            </B>
          </Panel>
        </Canvas>
      </div>
      <Steps>
        <StepsTrigger>{stages[highlight].title}</StepsTrigger>
        <StepsContent>
          <StepsItem>
            {highlight === 0 ? row.input : stages[highlight].detail}
          </StepsItem>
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
            onSelect={(id) => setHighlight(+id)}
          />
        </StepsContent>
      </Steps>
    </div>
  );
}
