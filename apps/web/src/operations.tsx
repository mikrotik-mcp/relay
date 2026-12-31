import { ScrollArea } from "@/components/ui/scroll-area";
import { useState } from "react";
import { api, Button as B, Input, Pick, useLang, type State } from "./ui";

export function Operations({
  state,
  reload,
  mcp,
  devices,
}: {
  state: State;
  reload: () => Promise<void>;
  mcp: string;
  devices: string[];
}) {
  const t = useLang();
  const [kind, K] = useState("safe"),
    [selected, D] = useState<string[]>([]),
    [busy, P] = useState(false),
    [error, E] = useState(false);
  const [history, History] = useState(""),
    [query, Query] = useState("");
  const actions: Record<string, string[]> = {
    review: ["prepare", "reject"],
    prepared: ["commit", "rollback", "check"],
    scheduled: ["run", "remove", "check"],
    partial: ["check"],
    unknown: ["check"],
  };
  const labels: Record<string, string> = {
    prepare:
      kind === "audit"
        ? t("Create schedule", "ایجاد زمان‌بندی")
        : t("Approve temporary changes", "تأیید تغییر موقت"),
    commit: t("Commit permanently", "ثبت دائمی"),
    rollback: t("Roll back", "بازگردانی"),
    check: t("Read again", "بررسی مجدد"),
    reject: t("Reject", "رد"),
    run: t("Run now", "اجرای فوری"),
    remove: t("Remove schedule", "حذف زمان‌بندی"),
  };
  async function submit(body: object, path = "") {
    P(true);
    E(false);
    try {
      await api("operations" + path, body);
    } catch {
      E(true);
    } finally {
      await reload().catch(() => E(true));
      P(false);
    }
  }
  return (
    <div className="stack">
      <Pick
        label={t("Reviewed operation", "عملیات با تأیید")}
        value={kind}
        set={(k) => {
          K(k);
          D([]);
        }}
        options={(
          [
            ["safe", "Safe Mode"],
            ["fleet", t("Fleet transaction", "تراکنش گروهی")],
            ["audit", t("MCP audit schedule", "زمان‌بندی ممیزی MCP")],
          ] as [string, string][]
        ).filter(([k]) => k !== "audit" || state.role === "admin")}
      />
      <p>
        {kind === "audit"
          ? t(
              "MCP runs this read-only audit independently on the selected devices.",
              "این ممیزی فقط خواندنی روی دستگاه‌های منتخب در MCP اجرا می‌شود.",
            )
          : t(
              "Rename in exclusive SSH Safe Mode. Preparation changes live devices. Commit separately or roll back. Fleet commits can be partial.",
              "تغییر نام با نشست اختصاصی SSH. آماده‌سازی روی روتر اثر می‌گذارد. ثبت یا بازگردانی جداگانه است. ممکن است فقط بخشی از گروه ثبت شود.",
            )}
      </p>
      <form
        key={kind}
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          void submit({
            kind,
            mcp,
            reason: f.get("reason"),
            targets: selected.map((device) =>
              kind === "audit"
                ? { device }
                : { device, name: f.get("target-" + device) },
            ),
            ...(kind === "audit"
              ? { auditor: "firewall_audit", cron: f.get("cron") }
              : {}),
          });
        }}
      >
        <div className="panel-row">
          {devices.map((d) => (
            <B
              key={d}
              type="button"
              aria-pressed={selected.includes(d)}
              onClick={() =>
                D(
                  selected.includes(d)
                    ? selected.filter((x) => x !== d)
                    : kind === "safe"
                      ? [d]
                      : [...selected, d].slice(0, 8),
                )
              }
            >
              {selected.includes(d) ? "✓ " : ""}
              {d}
            </B>
          ))}
        </div>
        {kind === "audit" ? (
          <Input
            label="firewall_audit · cron"
            name="cron"
            defaultValue="0 8 * * 1-5"
            isRequired
          />
        ) : (
          selected.map((d) => (
            <Input
              key={d}
              label={d + " · " + t("New identity", "نام جدید")}
              name={"target-" + d}
              isRequired
            />
          ))
        )}
        <Input
          label={t("Audit reason", "دلیل عملیات")}
          name="reason"
          isRequired
        />
        <B
          type="submit"
          disabled={busy || selected.length < (kind === "fleet" ? 2 : 1)}
        >
          {t("Review plan", "بازبینی طرح")}
        </B>
      </form>
      {state.policy.memory &&
        state.role === "admin" &&
        selected.length === 1 && (
          <>
            <Input
              label={t(
                "Historical incident search · sent to MCP",
                "جست‌وجوی سابقهٔ روتر · ارسال به MCP",
              )}
              value={query}
              onChange={Query}
            />
            <B
              variant="outline"
              disabled={!query.trim()}
              onClick={async () => {
                History("");
                History(
                  JSON.stringify(
                    await api("incidents", { device: selected[0], query, mcp }),
                    null,
                    2,
                  ),
                );
              }}
            >
              {t("Search past evidence", "جست‌وجوی شواهد گذشته")}
            </B>
            {history && <ScrollArea axis="both" className="max-h-[300px]" dir="ltr"><pre dir="ltr">{history}</pre></ScrollArea>}
          </>
        )}
      {error && (
        <p role="alert">
          {t(
            "Unavailable. Check ownership, permissions and device state.",
            "مالکیت نشست، مجوز و وضعیت روتر را بررسی کنید.",
          )}
        </p>
      )}
      {state.operations
        .filter((a) => a.s.mcp === mcp && a.s.kind === kind)
        .map((a) => (
          <section key={a.key} className="stack">
            <strong>
              {a.status} · {a.s.reason}
            </strong>
            {["review", "prepared"].includes(a.status) && (
              <time>
                {t("Approval deadline", "مهلت تأیید")} ·{" "}
                {new Date(a.expires).toLocaleString()}
              </time>
            )}
            <ScrollArea axis="both" className="max-h-[300px]" dir="ltr"><pre
              dir="ltr"
              style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}
            >
              {JSON.stringify(
                {
                  targets: a.s.targets,
                  steps: a.steps,
                  before: a.before,
                  plans: a.plans,
                  cron: a.s.cron,
                  auditor: a.s.auditor,
                  results: a.results,
                },
                null,
                2,
              )}
              {"\n"}
              {a.report}
            </pre></ScrollArea>
            {kind === "fleet" && (
              <ScrollArea axis="both" className="max-h-[300px]" dir="ltr"><pre dir="ltr">
                {a.s.targets
                  .map(
                    (d) =>
                      d.device +
                      ' · /system identity set name="' +
                      d.name +
                      '"',
                  )
                  .join("\n")}
              </pre></ScrollArea>
            )}
            {kind !== "audit" && (
              <p>
                {t(
                  "Verify identity and Safe Mode per device. If uncertain, inspect each device before recovery.",
                  "نام و وضعیت Safe Mode هر دستگاه بررسی می‌شود. اگر نتیجه نامشخص بود پیش از بازیابی هر روتر را بررسی کنید.",
                )}
              </p>
            )}
            <div className="panel-row">
              {actions[a.status]?.map((action) => (
                <B
                  disabled={
                    busy || (action === "commit" && a.expires <= Date.now())
                  }
                  key={action}
                  onClick={() =>
                    void submit({ action, token: a.token }, "/" + a.key)
                  }
                >
                  {labels[action]}
                </B>
              ))}
            </div>
          </section>
        ))}
    </div>
  );
}
