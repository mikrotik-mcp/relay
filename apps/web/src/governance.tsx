import { ScrollArea } from "@/components/ui/scroll-area";
import { useUrlTab } from "./use-url-tab";
import { FieldCheckbox } from "@/components/ui/field-checkbox";
import { useEffect, useState } from "react";
import { FieldSelect as Select } from "@/components/ui/field-select";
import { api, Button as B, Input, type State, useLang } from "./ui";
import type { ConfigVersion } from "../../../packages/core/governance";

type Ledger = {
  controls: { minutes: number; second: boolean; privacy: boolean };
  vault: {
    key: string;
    name: string;
    adapter: string;
    revision: string;
    rotatable: boolean;
  }[];
  audit: {
    key: string;
    created: string;
    ref?: string;
    action: string;
    status: string;
    device?: string;
    reviewer?: string;
  }[];
};
type Data = {
  from?: string;
  to?: string;
  versions: (ConfigVersion & { key: string })[];
  fields?: Record<string, string>;
  diff: { field: string; before: string | null; after: string | null }[];
};
export default function Governance({
  state,
  mcp,
  device,
  reload,
}: {
  state: State;
  mcp: string;
  device: string;
  reload: () => Promise<void>;
}) {
  const t = useLang(),
    sources = state.profiles.filter((p) => p.adapter === "mcp");
  const [data, set] = useState<Ledger>(),
    [mode, tab, linked] = useUrlTab<string>("config", state.role === "admin" ? ["config", "audit", "rules", "vault"] : ["config", "audit"], "changeTab"),
    [busy, lock] = useState(false),
    [message, show] = useState(""),
    [key, M] = useState(mcp || sources[0]?.key),
    [router, D] = useState(device),
    [history, H] = useState<Data>(),
    [from, A] = useState(""),
    [to, Z] = useState(""),
    [note, N] = useState(""),
    [name, V] = useState(""),
    [query, Q] = useState(""),
    [secret, S] = useState(""),
    [profile, P] = useState(""),
    [count, refresh] = useState(0);
  const [plan, preview] = useState<{
    before: string;
    name: string;
    mode: string;
    blocked: boolean;
    unchanged: boolean;
    schema: string;
  }>();
  const p = sources.find((p) => p.key === key),
    target = {
      mcp: key,
      revision: p?.revision ?? "",
      device: p?.devices.includes(router) ? router : (p?.devices[0] ?? ""),
    };
  const url =
    "governance/config?" +
    new URLSearchParams({
      ...target,
      ...(from ? { from } : {}),
      ...(to ? { to } : {}),
    });
  useEffect(() => {
    let mounted = true;
    api("governance")
      .then((d) => {
        if (mounted) set(d);
      })
      .catch(() => {
        if (mounted) show("Unavailable");
      });
    return () => {
      mounted = false;
    };
  }, [count]);
  useEffect(() => {
    let mounted = true;
    H(undefined);
    if (target.device)
      api(url)
        .then((d) => {
          if (mounted) H(d);
        })
        .catch(() => {
          if (mounted) show("Unavailable");
        });
    return () => {
      mounted = false;
    };
  }, [url, count, target.device]);
  function reset() {
    preview(undefined);
    A("");
    Z("");
    N("");
    V("");
    show("");
  }
  async function act(fn: () => Promise<void>) {
    lock(true);
    show("");
    try {
      await fn();
      refresh((c) => c + 1);
    } catch {
      show(
        t(
          "Unavailable. Check permissions, input and revision.",
          "دسترسی، ورودی و نسخه را بررسی کنید.",
        ),
      );
    } finally {
      lock(false);
    }
  }
  const versions =
    history?.versions.map((v, i): [string, string] => [
      v.key,
      new Date(v.at).toLocaleString() +
        " · " +
        v.key.slice(0, 6) +
        (i ? "" : " •"),
    ]) ?? [];
  const current = history?.versions.find((v) => v.key === history.to),
    entry = data?.vault.find((v) => v.key === profile);
  return (
    <details open={linked || undefined} className="sheet stack" style={{ minWidth: 0, maxWidth: "100%" }}>
      <summary style={{ cursor: "pointer" }}>
        {t("Change center", "مرکز تغییرات")}
      </summary>
      <div className="stack">
        <div className="row flex-wrap">
          {Object.entries({
            config: t("Configuration", "پیکربندی"),
            audit: t("Audit trail", "رویدادها"),
            ...(state.role === "admin"
              ? {
                  rules: t("Review policy", "سیاست تأیید"),
                  vault: t("Credential vault", "مخزن کلیدها"),
                }
              : {}),
          }).map(([id, title]) => (
            <B
              key={id}
              aria-pressed={id === mode}
              onClick={() => {
                tab(id);
                show("");
                S("");
              }}
            >
              {title}
            </B>
          ))}
        </div>
        {mode === "config" && (
          <>
            <div className="row flex-wrap">
              <Select
                label="MCP"
                options={sources.map((p) => [p.key, p.name])}
                value={key ?? ""}
                onChange={(v) => {
                  M(v);
                  reset();
                }}
              />
              <Select
                label={t("Configuration router", "روتر تنظیمات")}
                options={(p?.devices ?? []).map((d) => [d, d])}
                value={target.device}
                onChange={(d) => {
                  D(d);
                  reset();
                }}
              />
            </div>
            <small>
              {t(
                "Stores identity, interface settings and available snapshot summaries locally. No router backup is created.",
                "نام، تنظیمات رابط‌ها و خلاصه‌های موجود محلی ثبت می‌شوند. روی روتر پشتیبان ساخته نمی‌شود.",
              )}
            </small>
            <Input
              label={t("Version note", "یادداشت نسخه")}
              value={note}
              onChange={N}
            />
            <div className="row flex-wrap">
              <B
                disabled={busy || !target.device}
                onClick={() =>
                  act(async () => {
                    await api("governance/config", {
                      ...target,
                      note: note || undefined,
                    });
                    preview(undefined);
                    A("");
                    Z("");
                    N((draft) => (draft === note ? "" : draft));
                  })
                }
              >
                {t("Capture version", "ثبت نسخه")}
              </B>
              {current && (
                <B
                  disabled={busy || !note.trim()}
                  onClick={() =>
                    act(async () => {
                      await api("governance/comment/" + current.key, {
                        text: note,
                      });
                      N("");
                    })
                  }
                >
                  {t("Add comment", "افزودن یادداشت")}
                </B>
              )}
            </div>
            {history && current && (
              <>
                <div className="row flex-wrap">
                  <Select
                    label={t("Baseline", "مبنا")}
                    options={versions}
                    value={history.from ?? ""}
                    onChange={A}
                  />
                  <Select
                    label={t("Compare to", "مقایسه با")}
                    options={versions}
                    value={history.to ?? ""}
                    onChange={Z}
                  />
                </div>
                <strong>
                  {t("MCP drift", "تغییر نسبت به مبنا")} ·{" "}
                  {current.drift === null
                    ? t("Unknown", "نامشخص")
                    : current.drift
                      ? t("Detected", "تغییر دارد")
                      : t("Unchanged", "بدون تغییر")}
                </strong>
                {!!current.missing.length && (
                  <small style={{ overflowWrap: "anywhere" }}>
                    {t("Unavailable", "ناموجود")} · {current.missing.join(", ")}
                  </small>
                )}
                {current.notes.map((n, i) => (
                  <p key={i} dir="auto">
                    {n.text} · <bdi>{new Date(n.at).toLocaleString()}</bdi>
                  </p>
                ))}
                <ScrollArea axis="both" className="nt-table" dir="ltr">
                  <table>
                    <thead>
                      <tr>
                        <th>Δ {history.diff.length}</th>
                        <th>−</th>
                        <th>+</th>
                      </tr>
                    </thead>
                    <tbody>
                      {history.diff.map((r) => (
                        <tr key={r.field}>
                          <td>{r.field}</td>
                          <td>{r.before ?? "—"}</td>
                          <td>{r.after ?? "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </ScrollArea>
                <details>
                  <summary>{t("Recorded fields", "فیلدهای ثبت‌شده")}</summary>
                  {Object.entries(history.fields ?? {}).map(([k, v]) => (
                    <p dir="ltr" key={k}>
                      {k} · {v}
                    </p>
                  ))}
                </details>
              </>
            )}
            <Input
              label={t("Proposed identity", "نام پیشنهادی")}
              value={name}
              onChange={(v) => {
                V(v);
                preview(undefined);
              }}
            />
            <B
              disabled={busy || !name || !target.device}
              onClick={() =>
                act(async () =>
                  preview(await api("governance/impact", { ...target, name })),
                )
              }
            >
              {t("Preview impact", "پیش‌نمایش اثر")}
            </B>
            {plan && (
              <div role="status">
                <bdi>
                  {target.device} · {plan.before} → {plan.name}
                </bdi>{" "}
                ·{" "}
                {plan.blocked
                  ? t("Blocked", "مسدود")
                  : plan.unchanged
                    ? t("No change", "بدون تغییر")
                    : t("One identity change", "تغییر نام یک روتر")}
                <p>
                  {plan.mode} · {plan.schema.slice(0, 10)}
                </p>
                <p>
                  {t(
                    "Schema and current identity checked. Review external systems that depend on the name. No change was sent.",
                    "طرح و نام فعلی بررسی شدند. وابستگی سرویس‌های دیگر به نام را بررسی کنید. تغییری ارسال نشد.",
                  )}
                </p>
              </div>
            )}
          </>
        )}
        {mode === "audit" && (
          <>
            <Input
              label={t("Filter audit events", "فیلتر رویدادها")}
              value={query}
              onChange={Q}
            />
            {data?.audit
              .filter((a) =>
                Object.values(a)
                  .join(" ")
                  .toLowerCase()
                  .includes(query.toLowerCase()),
              )
              .map((a) => (
                <div className="row flex-wrap" key={a.key}>
                  <time>{new Date(a.created).toLocaleString()}</time>
                  <strong>{a.action}</strong>
                  {a.status} {a.device} {a.reviewer}
                  <small>{a.ref?.slice(0, 8)}</small>
                </div>
              ))}
          </>
        )}
        {mode === "rules" && data && (
          <>
            <FieldCheckbox
              label={t(
                "Require another operator before applying a chat change",
                "الزام تأیید یک اپراتور دیگر پیش از اجرای تغییر چت",
              )}
              checked={data.controls.second}
              onChange={(e) =>
                set({
                  ...data,
                  controls: { ...data.controls, second: e.target.checked },
                })
              }
            />
            <Select
              label={t("Approval lifetime", "اعتبار تأیید")}
              options={[1, 3, 5, 10, 15].map((v) => [String(v), v + " min"])}
              value={String(data.controls.minutes)}
              onChange={(v) =>
                set({
                  ...data,
                  controls: { ...data.controls, minutes: Number(v) },
                })
              }
            />
            <FieldCheckbox
              label={t(
                "Mask text sent to chat and analysis models",
                "پوشاندن اطلاعات در متن ارسالی به مدل‌های چت و تحلیل",
              )}
              checked={data.controls.privacy}
              onChange={(e) =>
                set({
                  ...data,
                  controls: { ...data.controls, privacy: e.target.checked },
                })
              }
            />
            <small>
              {t(
                "Masks router aliases, IP, MAC, email and recognized secret patterns. Blocks chat uploads and change requests. Voice audio and local logs are outside this filter.",
                "نام‌های روتر، IP، MAC، ایمیل و الگوهای شناخته‌شدهٔ کلید پوشانده می‌شوند. فایل و درخواست تغییر چت مسدود می‌شوند. فیلتر روی صوت و گزارش محلی اعمال نمی‌شود.",
              )}
            </small>
            <B
              disabled={busy}
              onClick={() =>
                act(async () => {
                  await api("governance/controls", data.controls, "PUT");
                  show(t("Saved", "ذخیره شد"));
                })
              }
            >
              {t("Save workspace policy", "ذخیرهٔ سیاست فضای کاری")}
            </B>
          </>
        )}
        {mode === "vault" && data && (
          <>
            <Select
              label={t("Encrypted connection", "اتصال رمزگذاری‌شده")}
              options={data.vault.map((v) => [
                v.key,
                v.name + " · " + v.adapter,
              ])}
              value={profile}
              onChange={(v) => {
                P(v);
                S("");
              }}
            />
            {entry?.rotatable ? (
              <>
                <Input
                  type="password"
                  autoComplete="new-password"
                  label={t("New key", "کلید جدید")}
                  value={secret}
                  onChange={S}
                />
                <B
                  disabled={busy || !secret}
                  onClick={() => {
                    if (
                      confirm(
                        t(
                          "Rotate key and invalidate shared grants and scheduled access?",
                          "کلید عوض و دسترسی‌های اشتراکی و زمان‌بندی‌شده باطل شوند؟",
                        ),
                      )
                    )
                      void act(async () => {
                        await api("governance/rotate", {
                          key: entry.key,
                          revision: entry.revision,
                          secret,
                        });
                        S("");
                        await reload();
                        show(t("Rotated", "تعویض شد"));
                      });
                  }}
                >
                  {t("Rotate credential", "تعویض کلید")}
                </B>
              </>
            ) : (
              <small>
                {t(
                  "Choose an encrypted API or MCP connection. Manage custom headers and local launches in Apps.",
                  "اتصال رمزگذاری‌شده را انتخاب کنید. سربرگ‌ها و اجرای محلی در Apps مدیریت می‌شوند.",
                )}
              </small>
            )}
          </>
        )}
        {message && <p role="status">{message}</p>}
      </div>
    </details>
  );
}
