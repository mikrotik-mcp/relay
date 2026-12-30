import { ToolNotice } from "./visuals";
import { History } from "lucide-react";
import { useEffect, useState } from "react";
import { api, useLang } from "../ui";
import { FieldSelect } from "@/components/ui/field-select";
import { Fleet, stamp, type Frame } from "./fleet";
import { Ask, facts, type Server } from "./incident";
import type { DeskProps } from "./desk";
import MapPanel from "../twin";
import { past } from "../../../../packages/core/timeline";
import { frameTime } from "../../../../packages/core/history";
export function Timeline(props: DeskProps) {
  return (
    <Fleet {...props} single hours={720}>
      {(s, [row]) => <Replay {...props} s={s} row={row} />}
    </Fleet>
  );
}
function Replay({
  s,
  row,
  state,
}: {
  s: Server;
  row: Frame;
  state: DeskProps["state"];
}) {
  const t = useLang(),
    [id, pick] = useState(row.frames.at(-1)?.id ?? "");
  const selected = row.frames.find((f) => f.id === id);
  if (!selected)
    return (
      <ToolNotice
        icon={History}
        title={t("No completed samples", "نمونه‌ای ثبت نشده است")}
      >
        {t(
          "Collect a sample in Device explorer to replay this router’s history.",
          "برای مرور تاریخچهٔ این روتر، در «مرور دستگاه‌ها» نمونه‌گیری کنید.",
        )}
      </ToolNotice>
    );
  const until = frameTime(selected);
  return (
    <>
      <div className="op-controls op-replay">
        <FieldSelect
          label={t("Sample", "نمونه")}
          options={row.frames.map((f) => [f.id, stamp(f)])}
          value={id}
          onChange={pick}
        />
        <input
          type="range"
          dir="ltr"
          aria-label={t("Sample position", "موقعیت نمونه")}
          aria-valuetext={stamp(selected)}
          min={0}
          max={row.frames.length - 1}
          disabled={row.frames.length === 1}
          value={row.frames.indexOf(selected)}
          onChange={(e) => pick(row.frames[e.target.valueAsNumber].id)}
        />
      </div>
      <Moment key={until} {...{ s, state, row, until }} />
    </>
  );
}
function Moment({
  s,
  row,
  until,
  state,
}: {
  s: Server;
  row: Frame;
  until: number;
  state: DeskProps["state"];
}) {
  const t = useLang(),
    [device, pick] = useState(row.device);
  const [port, focus] = useState("");
  const [items, set] =
      useState<
        { at: number; kind: string; event: string; fields: string[] }[]
      >(),
    [failed, error] = useState(false);
  useEffect(() => {
    api("ops/timeline", {
      key: s.key,
      revision: s.revision,
      device: row.device,
      until,
    })
      .then(set)
      .catch(() => error(true));
  }, []);
  const frames = past(row.frames, until);
  const records = facts([{ ...row, frames }]).concat(
    (items ?? [])
      .slice(0, 20)
      .map((e, i) => ({ source: "S" + (i + 9), value: JSON.stringify(e) })),
  );
  return (
    <div className="nt op-stack">
      <section className="op-panel">
        <h3>
          {row.device} · {new Date(until).toLocaleString()}
        </h3>
        {failed && (
          <output role="alert">
            {t("History unavailable", "تاریخچه در دسترس نیست")}
          </output>
        )}
        {items && !items.length && (
          <p>
            {t(
              "No recorded alerts or configuration checks in the previous 24h.",
              "در ۲۴ ساعت قبلی هشدار یا بررسی پیکربندی ثبت نشده است.",
            )}
          </p>
        )}
        {items?.map((e, i) => (
          <p key={i}>
            {new Date(e.at).toLocaleTimeString()} · {e.kind} · {e.event} ·{" "}
            {e.fields.join(", ")}
          </p>
        ))}
        {frames
          .slice(-8)
          .reverse()
          .map((f) => (
            <p key={f.id} className="op-moment" dir="ltr">
              {stamp(f)} · CPU {f.values.cpu ?? "—"}% · RAM{" "}
              {f.values.memory?.toFixed(1) ?? "—"}% · {f.errors.join(", ")}
            </p>
          ))}
      </section>
      <MapPanel
        base={"metrics/" + s.key}
        revision={s.revision}
        until={until}
        readonly
        device={device}
        pick={(d) => {
          focus("");
          pick(d);
        }}
        version={0}
        inspect={focus}
        fleet
      />
      {port && (
        <section className="op-panel">
          <h3>
            {device} · {port}
          </h3>
          {device === row.device ? (
            frames
              .slice(-24)
              .reverse()
              .map((f) => {
                const x = f.flows?.find((r) => r.name === port);
                return (
                  <p key={f.id}>
                    {stamp(f)} · RX {x?.rx ?? "—"} / TX {x?.tx ?? "—"} bit/s
                  </p>
                );
              })
          ) : (
            <p>
              {t(
                "Select this router above for recorded traffic.",
                "برای مشاهدهٔ ترافیک این روتر را در بالا انتخاب کنید.",
              )}
            </p>
          )}
        </section>
      )}
      <Ask
        state={state}
        server={s}
        devices={[row.device]}
        records={records}
        initial={t(
          "Explain the selected router at this time using only these records.",
          "وضعیت روتر انتخابی در این لحظه را فقط با این شواهد توضیح بده.",
        )}
      />
    </div>
  );
}
