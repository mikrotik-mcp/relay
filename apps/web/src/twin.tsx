import { ScrollArea } from "@/components/ui/scroll-area";
import { usePageVisible } from "./live-state";
import { useEffect, useState, useRef } from "react";
import { Controls, Position, type Node, type Edge } from "@xyflow/react";
import { Canvas } from "@/components/ai-elements/canvas";
import { FieldSelect } from "@/components/ui/field-select";
import {
  Router,
  Cable,
  Network,
  Undo2,
  ArrowDownLeft,
  ArrowUpRight,
} from "lucide-react";
import { api, Button, useLang } from "./ui";
import { metricValue } from "./metric-value";
import {
  candidates,
  otherEnd,
  type Twin,
  type TwinDevice,
} from "../../../packages/core/twin";
import "../styles/twin.css";

type Props = {
  base: string;
  revision: string;
  version: number;
  device: string;
  pick: (d: string) => void;
  readonly: boolean;
  inspect: (name: string) => void;
  until?: number;
  fleet?: boolean;
};
const rate = (n?: number) => metricValue(n, "rx");
type Port = TwinDevice["ports"][number];

function Diagram({
  router,
  ports,
  selected,
  select,
  twin,
  cut,
}: {
  router: TwinDevice;
  ports: Port[];
  selected?: Port;
  select: (n: string) => void;
  twin: Twin;
  cut: string;
}) {
  const t = useLang();
  const nodes: Node[] = [],
    edges: Edge[] = [];
  const box = useRef<HTMLDivElement>(null);
  const [width, resize] = useState(0);
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) =>
      resize(Math.round(entry.contentRect.width)),
    );
    observer.observe(box.current!);
    return () => observer.disconnect();
  }, []);
  const narrow = width < 530;
  const visible = ports.slice(0, narrow ? 1 : 5);
  if (selected && !visible.includes(selected))
    visible[visible.length - 1] = selected;
  const y = (visible.length - 1) * 50;
  nodes.push({
    id: "router",
    type: "input",
    position: { x: 0, y },
    sourcePosition: Position.Right,
    data: {
      label: (
        <>
          <b>
            <Router size={16} />
            {router.device}
          </b>
          <span>
            CPU {metricValue(router.values?.cpu, "cpu")} · RAM{" "}
            {metricValue(router.values?.memory, "memory")}
          </span>
        </>
      ),
    },
  });
  visible.forEach((p, i) => {
    const id = "p" + i;
    const off = p.name === cut;
    const end = otherEnd(twin.links, { device: router.device, port: p.name });
    nodes.push({
      id,
      type: end ? "default" : "output",
      position: { x: 324, y: 100 * i },
      sourcePosition: Position.Right,
      targetPosition: Position.Left,
      className: off ? "nt-cut" : p === selected ? "nt-selected" : "",
      data: {
        label: (
          <>
            <b>
              <Cable size={15} />
              {p.name}
            </b>
            <span>
              {off ? (
                t("Simulated outage", "قطعی فرضی")
              ) : p.running ? (
                <>
                  <ArrowDownLeft size={12} />
                  {rate(p.rx)} <ArrowUpRight size={12} />
                  {rate(p.tx)}
                </>
              ) : (
                t("Down", "غیرفعال")
              )}
            </span>
          </>
        ),
        port: p.name,
      },
    });
    const tx = (p.tx ?? 0) >= (p.rx ?? 0);
    const speed = Math.max(p.tx ?? 0, p.rx ?? 0);
    edges.push({
      id,
      source: "router",
      target: id,
      animated:
        p.running &&
        !router.failedAt &&
        !off &&
        speed > 0 &&
        Date.now() - twin.at < 120000 &&
        !!router.at &&
        twin.at - router.at < 120000,
      className: tx ? "nt-tx" : "nt-rx",
      style: {
        stroke:
          off || !p.running
            ? "var(--sub)"
            : tx
              ? "var(--accent)"
              : "var(--nt-green)",
        opacity: off ? 0.3 : 1,
        strokeWidth: 1 + Math.log10(1 + speed) / 3,
        animationDuration: Math.max(0.4, 2.4 - Math.log10(speed + 1) / 5) + "s",
      },
    });
    if (end) {
      nodes.push({
        id: id + "end",
        type: "output",
        targetPosition: Position.Left,
        position: { x: 634, y: 100 * i },
        data: {
          label: (
            <>
              <b>{end.device}</b>
              <span>
                {end.port} · {t("Manual", "دستی")}
              </span>
            </>
          ),
        },
      });
      edges.push({
        id: id + "link",
        source: id,
        target: id + "end",
        style: {
          strokeDasharray: "5 5",
          stroke: off ? "var(--sub)" : "var(--accent)",
        },
      });
    }
  });
  if (narrow)
    nodes.forEach((node, i) => {
      node.position = { x: 0, y: i * 127 };
      node.sourcePosition = Position.Bottom;
      node.targetPosition = Position.Top;
    });
  return (
    <div ref={box} dir="ltr" className="nt-diagram">
      <Canvas
        key={width + "-" + nodes.map((n) => n.id).join("-")}
        nodes={nodes}
        edges={edges}
        fitViewOptions={{ padding: 0.13, maxZoom: 1.2 }}
        nodesConnectable={false}
        nodesDraggable={false}
        panOnDrag
        panOnScroll={false}
        selectionOnDrag={false}
        zoomOnScroll={false}
        deleteKeyCode={null}
        onNodeClick={(_, n) => {
          if (n.data.port) select(String(n.data.port));
        }}
      >
        <Controls showInteractive={false} />
      </Canvas>
    </div>
  );
}

export default function MapPanel({
  base,
  revision,
  device,
  pick,
  readonly,
  version,
  inspect,
  until,
  fleet,
}: Props) {
  const t = useLang();
  const [showFleet, setShowFleet] = useState(!!fleet);
  const visible = usePageVisible();
  const [twin, setTwin] = useState<Twin>(),
    [error, fail] = useState(false),
    [busy, lock] = useState(false);
  const [name, focus] = useState(""),
    [only, filter] = useState(false),
    [cut, simulate] = useState(""),
    [target, setTarget] = useState(""),
    [port, onPort] = useState(""),
    [refresh, update] = useState(0);
  useEffect(() => {
    if (!visible) return;
    let active = true;
    const read = () =>
      api(
        base + "/twin?revision=" + revision + (until ? "&until=" + until : ""),
      )
        .then((data: Twin) => {
          if (active) {
            setTwin(data);
            fail(false);
          }
        })
        .catch(() => {
          if (active) {
            fail(true);
            setTwin(undefined);
          }
        });
    void read();
    const timer = until
      ? undefined
      : setInterval(() => {
          if (!document.hidden) void read();
        }, 30000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [base, revision, version, refresh, until, visible]);
  const router = twin?.devices.find((d) => d.device === device);
  if (!router || !twin || (until && twin.at !== until))
    return (
      <p role="status">
        {error
          ? t("Map unavailable", "نقشه در دسترس نیست")
          : t("Loading…", "در حال بارگیری…")}
      </p>
    );
  const ports = router.ports
    .filter((p) => !only || p.tunnel)
    .sort(
      (a, b) =>
        Number(b.tunnel) - Number(a.tunnel) ||
        (b.rx ?? 0) + (b.tx ?? 0) - ((a.rx ?? 0) + (a.tx ?? 0)),
    );
  const p = ports.find((p) => p.name === name) ?? ports[0];
  const a = { device, port: p?.name };
  const linked = otherEnd(twin.links, a);
  const peer = twin.devices.find((d) => d.device === target);
  const select = (value: string) => {
    focus(value);
    setTarget("");
    onPort("");
    simulate("");
  };
  async function link(remove = false) {
    lock(true);
    fail(false);
    try {
      await api(
        base + "/link",
        { revision, a, b: remove ? undefined : { device: target, port } },
        "PUT",
      );
      update((v) => v + 1);
      setTarget("");
      onPort("");
    } catch {
      fail(true);
    } finally {
      lock(false);
    }
  }
  return (
    <div className="nt-map">
      <details
        open={showFleet}
        onToggle={(e) => setShowFleet(e.currentTarget.open)}
      >
        <summary>{t("Router links", "ارتباط روترها")}</summary>
        {showFleet && (
          <FleetGraph
            twin={twin}
            device={device}
            pick={(d) => {
              pick(d);
              select("");
              filter(false);
            }}
            live={!until}
            readonly={readonly}
          />
        )}
      </details>
      <div className="nt-devices">
        {twin.devices.map((d) => (
          <button
            key={d.device}
            aria-pressed={device === d.device}
            onClick={() => {
              pick(d.device);
              select("");
              filter(false);
            }}
          >
            <b>
              <Router size={15} />
              <bdi>{d.device}</bdi>
            </b>
            <small>
              {d.at ? (
                <>
                  {d.values?.portsUp ?? "—"}/{d.values?.interfaces ?? "—"} ·{" "}
                  {new Date(d.at).toLocaleTimeString()}{" "}
                  {(d.failedAt || twin.at - d.at > 120000) &&
                    t(" · stale", " · قدیمی")}
                </>
              ) : (
                t("No samples in 24h", "بدون نمونه در ۲۴ ساعت")
              )}
            </small>
          </button>
        ))}
      </div>
      {router.errors?.length ? (
        <div role="status">
          {t("Incomplete sample", "نمونهٔ ناقص")} ·{" "}
          {new Date(
            router.failedAt ?? router.at ?? twin.at,
          ).toLocaleTimeString()}{" "}
          · <bdi>{router.errors.join(", ")}</bdi>
        </div>
      ) : null}
      <div className="nt-row">
        <b>
          {t("Interface traffic", "ترافیک رابط‌ها")} · {ports.length}
        </b>
        <button
          className="nt-filter"
          aria-pressed={only}
          onClick={() => {
            filter(!only);
            select("");
          }}
        >
          {t("Tunnels only", "فقط تونل‌ها")}
        </button>
      </div>
      {p ? (
        <>
          <Diagram {...{ router, ports, selected: p, select, twin, cut }} />
          <small>
            {t(
              "Up to five interfaces · movement follows the larger rate for samples under 2 min old. Dotted links are manual.",
              "حداکثر پنج رابط · حرکت در جهت نرخ بیشتر برای نمونه‌های زیر دو دقیقه است. خطوط نقطه‌چین دستی‌اند.",
            )}
          </small>
          <div className="nt-row">
            <h2 dir="auto">{p.name}</h2>
            <small>
              {p.type} ·{" "}
              {p.disabled
                ? t("Disabled", "غیرفعال")
                : p.running
                  ? t("Running", "فعال")
                  : t("Down", "قطع")}
            </small>
            <Button onClick={() => inspect(p.name)}>
              {t("Traffic history", "تاریخچهٔ ترافیک")}
            </Button>
            <Button onClick={() => simulate(cut ? "" : p.name)}>
              {cut ? <Undo2 size={15} /> : <Network size={15} />}
              {cut
                ? t("Reset simulation", "بازگشت")
                : t("Simulate outage", "شبیه‌سازی قطعی")}
            </Button>
          </div>
          {cut && (
            <p role="status">
              {t(
                "Local simulation. Affected interface",
                "شبیه‌سازی محلی. رابط تحت تأثیر",
              )}{" "}
              ·{" "}
              <bdi>
                {device} / {cut}
              </bdi>{" "}
              ·{" "}
              {linked
                ? linked.device + " / " + linked.port
                : t("Remote endpoint unknown", "سمت دیگر نامشخص")}{" "}
              · {t("Observed traffic at risk", "ترافیک در معرض قطعی")} ↓{" "}
              {rate(p.rx)} ↑ {rate(p.tx)}
            </p>
          )}
          {linked && (
            <p>
              {t("Manual link", "پیوند دستی")} ·{" "}
              <bdi>
                {linked.device} / {linked.port}
              </bdi>
            </p>
          )}
          {!readonly && !until && (
            <details>
              <summary>
                {t("Map a remote endpoint", "تعیین سمت دیگر اتصال")}
              </summary>
              <div className="nt-row">
                <FieldSelect
                  label={t("Remote router", "روتر مقابل")}
                  value={target}
                  options={[
                    ["", t("Choose router", "انتخاب روتر")],
                    ...twin.devices
                      .filter((d) => d !== router)
                      .map((d): [string, string] => [d.device, d.device]),
                  ]}
                  onChange={(v) => {
                    setTarget(v);
                    onPort("");
                  }}
                />
                <FieldSelect
                  label={t("Remote port", "رابط مقابل")}
                  value={port}
                  options={(peer?.ports ?? []).map((r) => [r.name, r.name])}
                  onChange={onPort}
                />
                <Button
                  disabled={!target || !port || busy}
                  onClick={() => link()}
                >
                  {t("Save link", "ذخیرهٔ پیوند")}
                </Button>
                {linked && (
                  <Button disabled={busy} onClick={() => link(true)}>
                    {t("Unlink", "حذف پیوند")}
                  </Button>
                )}
              </div>
              {error && (
                <p role="alert">
                  {t(
                    "Check availability and existing links.",
                    "دسترسی و پیوندهای قبلی را بررسی کنید.",
                  )}
                </p>
              )}
            </details>
          )}
          <div className="nt-row">
            <b>{t("Compare interfaces · 24h", "مقایسهٔ رابط‌ها · ۲۴ ساعت")}</b>
            <small>
              {t(
                "Up samples / observed · transitions · passive RTT",
                "نمونه‌های فعال از کل مشاهدات · تغییر وضعیت · تأخیر ثبت‌شده",
              )}
            </small>
          </div>
          <ScrollArea axis="both" className="nt-table" tabIndex={0}>
            <table dir="ltr">
              <thead>
                <tr>
                  {[
                    t("Interface", "رابط"),
                    "RX",
                    "TX",
                    "Avg RX",
                    "Avg TX",
                    t("Up", "فعال"),
                    "Δ",
                    "RTT p95",
                  ].map((h) => (
                    <th key={h}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {ports.map((r) => (
                  <tr key={r.name} data-current={p === r}>
                    <td>
                      <button onClick={() => select(r.name)}>{r.name}</button>
                      <small>{r.type}</small>
                    </td>
                    <td>{rate(r.rx)}</td>
                    <td>{rate(r.tx)}</td>
                    <td>{rate(r.meanRx)}</td>
                    <td>{rate(r.meanTx)}</td>
                    <td>
                      {r.states ? (
                        <>
                          {r.up}/{r.states}
                          <meter min={0} max={r.states} value={r.up} />
                        </>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td>{r.states < 2 ? "—" : r.transitions}</td>
                    <td>{r.p95 === undefined ? "—" : r.p95 + " ms"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </ScrollArea>
          <small>
            {t(
              "A running interface does not confirm delivery. — means no measurement.",
              "فعال بودن رابط، تحویل بسته را تأیید نمی‌کند. خط تیره یعنی اندازه‌گیری موجود نیست.",
            )}
          </small>
        </>
      ) : (
        <p>
          {t(
            "No matching interfaces. Take a new sample or change the filter.",
            "رابطی پیدا نشد. نمونه بگیرید یا فیلتر را تغییر بدهید.",
          )}
        </p>
      )}
    </div>
  );
}
import { useReducedMotion } from "motion/react";
function FleetGraph({
  twin,
  device,
  pick,
  live,
  readonly,
}: {
  twin: Twin;
  device: string;
  pick: (d: string) => void;
  live: boolean;
  readonly: boolean;
}) {
  const t = useLang(),
    still = useReducedMotion(),
    [hint, set] = useState(false);
  const n = twin.devices.length,
    r = Math.max(210, n * 52);
  const nodes: Node[] = twin.devices.map((d, i) => ({
    id: String(i),
    position: {
      x: r * Math.cos((2 * Math.PI * i) / n),
      y: r * 0.74 * Math.sin((2 * Math.PI * i) / n),
    },
    className: d.device === device ? "nt-selected" : "",
    data: {
      label: (
        <>
          <b>
            <Router size={14} />
            {d.device}
          </b>
          <span>
            {d.values?.portsUp ?? "—"} / {d.values?.interfaces ?? "—"} ·{" "}
            {d.at ? new Date(d.at).toLocaleTimeString() : "—"}
          </span>
          <span>
            RX {rate(d.values?.rx)} · TX {rate(d.values?.tx)}
          </span>
        </>
      ),
    },
  }));
  const rows = [
    ...twin.links.map((l) => ({ ...l, guess: false })),
    ...(hint ? candidates(twin).map((l) => ({ ...l, guess: true })) : []),
  ];
  const edges: Edge[] = rows.flatMap(({ a, b, guess }, i) => {
    const index = (d: string) => twin.devices.findIndex((v) => v.device === d);
    const x = index(a.device),
      y = index(b.device);
    if (x < 0 || y < 0) return [];
    const d = twin.devices[x],
      p = d.ports.find((v) => v.name === a.port),
      speed = Math.max(p?.tx ?? 0, p?.rx ?? 0);
    const fresh = [d, twin.devices[y]].every(
      (h) => !!h.at && !h.failedAt && Date.now() - h.at < 120000,
    );
    return [
      {
        id: String(i),
        source: String(x),
        target: String(y),
        type: "straight",
        animated: !!(live && !still && !guess && fresh && speed && p?.running),
        style: {
          stroke: guess ? "var(--sub)" : "var(--accent)",
          strokeDasharray: guess ? "3 7" : undefined,
          strokeWidth: guess ? 1 : 1 + Math.log10(1 + speed) / 3,
        },
      },
    ];
  });
  return (
    <div className="op-stack">
      <div className="row flex-wrap">
        <Button
          variant="outline"
          aria-pressed={hint}
          onClick={() => set(!hint)}
        >
          {t("Suggest tunnel matches", "پیشنهاد تونل‌های مشابه")}
        </Button>
        <small>
          {live
            ? t(
                "Stored samples · refresh every 30 s. Dotted lines indicate possible name matches only.",
                "نمونه‌های ذخیره‌شده · تازه‌سازی هر ۳۰ ثانیه. خط‌چین فقط تطابق احتمالی نام است.",
              )
            : t(
                "Historical snapshot. Dotted lines indicate possible name matches only.",
                "نمای تاریخی شبکه. خط‌چین فقط تطابق احتمالی نام است.",
              )}
        </small>
      </div>
      <div className="nt-diagram" dir="ltr">
        <Canvas
          key={n}
          nodes={nodes}
          edges={edges}
          fitViewOptions={{ padding: 0.2, maxZoom: 1.2 }}
          nodesConnectable={false}
          nodesDraggable={false}
          panOnDrag
          panOnScroll={false}
          selectionOnDrag={false}
          zoomOnScroll={false}
          deleteKeyCode={null}
          onNodeClick={(_, v) => pick(twin.devices[Number(v.id)].device)}
        >
          <Controls showInteractive={false} />
        </Canvas>
      </div>
      {!rows.length && (
        <small>
          {readonly
            ? t("No known links.", "اتصالی ثبت نشده است.")
            : t(
                "No known links. Select a port below to record a peer.",
                "اتصالی ثبت نشده است. برای ثبت همتا یک رابط را انتخاب کنید.",
              )}
        </small>
      )}
      {rows.map(({ a, b, guess }, i) => (
        <small key={i} dir="ltr">
          {a.device} / {a.port} ↔ {b.device} / {b.port} ·{" "}
          {guess ? t("Possible", "احتمالی") : t("Manual", "دستی")}
        </small>
      ))}
    </div>
  );
}
