import { ToolNotice } from "./visuals";
import { Unplug } from "lucide-react";
import { useState } from "react";
import { FieldSelect } from "@/components/ui/field-select";
import { useLang } from "../ui";
import { Fleet, stamp, type Frame } from "./fleet";
import type { DeskProps } from "./desk";
import { simulate } from "../../../../packages/core/simulation";
export function Simulator(props: DeskProps) {
  return (
    <Fleet {...props} single>
      {(server, [row]) => (
        <Experiment
          key={JSON.stringify([server.key, row.device, row.frames.at(-1)?.id])}
          row={row}
        />
      )}
    </Fleet>
  );
}
function Experiment({ row }: { row: Frame }) {
  const t = useLang(),
    sample = row.frames.at(-1),
    ports = sample?.ports?.filter((p) => p.running && !p.disabled) ?? [];
  const [down, choose] = useState(ports[0]?.name ?? "");
  const [draft, edit] = useState(() =>
    JSON.stringify(
      {
        source: "192.0.2.1",
        destination: "203.0.113.1",
        routes: ports.slice(0, 2).map((p, i) => ({
          network: "0.0.0.0/0",
          via: p.name,
          distance: i + 1,
        })),
        rules: [
          { from: "192.0.2.0/24", to: "203.0.113.0/24", action: "allow" },
        ],
        default: "drop",
      },
      null,
      2,
    ),
  );
  if (!sample || !ports.length)
    return (
      <ToolNotice
        icon={Unplug}
        title={t(
          "No running interfaces in this sample.",
          "در این نمونه رابط فعالی موجود نیست.",
        )}
      >
        {t(
          "Choose another router or collect interface data in Device explorer.",
          "روتر دیگری انتخاب کنید یا در «مرور دستگاه‌ها» از رابط‌ها نمونه بگیرید.",
        )}
      </ToolNotice>
    );
  let result;
  try {
    result = simulate(sample, down, JSON.parse(draft));
  } catch {}
  return (
    <section className="op-panel">
      <h3>
        {row.device} · {stamp(sample)}
      </h3>
      <p>
        {t(
          "Local IPv4 experiment. Edit the example routes and rules below. Only port state and rates come from the snapshot.",
          "آزمایش محلی IPv4. مسیرها و قواعد نمونه را ویرایش کنید. فقط وضعیت و ترافیک رابط‌ها از نمونه آمده است.",
        )}
      </p>
      <FieldSelect
        label={t("Simulate port loss", "شبیه‌سازی قطع رابط")}
        value={down}
        onChange={choose}
        options={ports.map((p) => [p.name, p.name])}
      />
      <div className="op-split">
        <textarea
          aria-label={t("Scenario JSON", "سناریوی JSON")}
          dir="ltr"
          rows={18}
          spellCheck={false}
          style={{ width: "100%", fontFamily: "monospace", fontSize: 13 }}
          value={draft}
          maxLength={32768}
          onChange={(e) => edit(e.target.value)}
        />
        <div className="op-stack" aria-live="polite">
          {!result ? (
            <p>
              {t(
                "Check JSON, IPv4 networks, distances and interface names.",
                "ساختار JSON، شبکه‌ها، فاصله و نام رابط‌ها را بررسی کنید.",
              )}
            </p>
          ) : (
            <>
              {[result.before, result.after].map((r, i) => (
                <div className="op-panel" key={i}>
                  <h3>
                    {i
                      ? t("After loss", "پس از قطع")
                      : t("Baseline", "پیش از قطع")}
                  </h3>
                  {r.route && (
                    <p dir="ltr">
                      {r.route.network} → {r.route.via} ·{" "}
                      {r.rule ? "#" + r.rule : "default"}
                    </p>
                  )}
                  <strong>{r.action}</strong>
                </div>
              ))}
              <p>
                {t("Observed on port", "مشاهده روی رابط")} {down} · RX{" "}
                {result.flow?.rx ?? "—"} / TX {result.flow?.tx ?? "—"} bit/s
              </p>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
