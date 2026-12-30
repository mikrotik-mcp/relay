import { useEffect, useState } from "react";
import { api, Button as B, Input, download, useLang } from "../ui";
import { FieldSelect } from "@/components/ui/field-select";
import type { DeskProps } from "./desk";
type Org = {
  name: string;
  domain: string;
  color: string;
  limit: number;
  cents: number;
  month: string;
  requests: number;
  total: number;
  revision: string;
  members: { login: string; role: string; active: boolean }[];
  sso?: {
    issuer: string;
    clientId: string;
    links: { subject: string; login: string }[];
  };
};
export function Organizations({ state, go }: DeskProps) {
  const t = useLang();
  if (state.login !== "owner" || state.role !== "admin")
    return (
      <div className="op-panel">
        <h3>{state.organization?.name ?? state.login}</h3>
        <span>
          {state.organization?.domain} · {state.role}
        </span>
        {state.role === "admin" && (
          <B onClick={() => go("settings", "workspace")}>
            {t("Members & roles", "اعضا و نقش‌ها")}
          </B>
        )}
      </div>
    );
  return <Directory />;
}
function Directory() {
  const t = useLang(),
    [rows, set] = useState<Org[]>([]),
    [domain, choose] = useState(""),
    [month, select] = useState(new Date().toISOString().slice(0, 7)),
    [failed, fail] = useState(false),
    [revision, reload] = useState(0);
  useEffect(() => {
    let alive = true;
    fail(false);
    api("organizations?month=" + month)
      .then((r) => {
        if (alive) set(r);
      })
      .catch(() => {
        if (alive) fail(true);
      });
    return () => {
      alive = false;
    };
  }, [month, revision]);
  const org = rows.find((o) => o.domain === domain);
  return (
    <div className="op-stack">
      <div className="op-controls">
        <FieldSelect
          label={t("Organization", "سازمان")}
          value={domain || "new"}
          options={[
            ["new", t("New organization", "سازمان جدید")],
            ...rows.map(
              (o) => [o.domain, o.name + " · " + o.domain] as [string, string],
            ),
          ]}
          onChange={(v) => choose(v === "new" ? "" : v)}
        />
        <FieldSelect
          label={t("Billing month · UTC", "ماه صورتحساب")}
          value={month}
          onChange={select}
          options={Array.from({ length: 24 }, (_, i) => {
            const d = new Date();
            d.setUTCMonth(d.getUTCMonth() - i, 1);
            const m = d.toISOString().slice(0, 7);
            return [m, m];
          })}
        />
      </div>
      {failed && <p role="alert">{t("Load failed", "خطا در دریافت")}</p>}
      {org && (
        <section className="op-panel">
          <h3>
            <span style={{ color: org.color }}>● </span>
            {org.name}
          </h3>
          <div className="op-bill">
            <span>
              {org.month} · {org.requests} / {org.limit}
            </span>
            <b>USD {(org.total / 100).toFixed(2)}</b>
            <B
              onClick={() =>
                download(
                  org.domain + "-" + org.month + ".csv",
                  "domain,month,requests,total_cents_usd\n" +
                    [org.domain, org.month, org.requests, org.total].join(","),
                )
              }
            >
              {t("Statement CSV", "صورت‌حساب CSV")}
            </B>
          </div>
          {org.limit > 0 && (
            <progress
              aria-label={t("Monthly requests", "درخواست‌های ماهانه")}
              value={org.requests}
              max={org.limit}
            />
          )}
          {org.members.map((m) => (
            <p className="op-member" key={m.login} data-ok={m.active}>
              {m.login} · {m.role} ·{" "}
              {m.active ? t("Active", "فعال") : t("Disabled", "غیرفعال")}
            </p>
          ))}
        </section>
      )}
      <Editor
        key={org?.revision ?? "new"}
        org={org}
        saved={(d) => {
          choose(d);
          reload(revision + 1);
        }}
      />
    </div>
  );
}
function Editor({ org, saved }: { org?: Org; saved: (d: string) => void }) {
  const t = useLang(),
    [name, title] = useState(org?.name ?? ""),
    [domain, set] = useState(org?.domain ?? ""),
    [color, tint] = useState(org?.color ?? "#52d6bb"),
    [limit, quota] = useState(String(org?.limit ?? 10000)),
    [cents, price] = useState(String(org?.cents ?? 0)),
    [admin, login] = useState(""),
    [password, pass] = useState(""),
    [issuer, url] = useState(org?.sso?.issuer ?? ""),
    [clientId, client] = useState(org?.sso?.clientId ?? ""),
    [links, map] = useState(JSON.stringify(org?.sso?.links ?? [], null, 2)),
    [busy, lock] = useState(false),
    [error, fail] = useState(false);
  return (
    <form
      className="op-panel op-stack"
      onSubmit={async (e) => {
        e.preventDefault();
        lock(true);
        fail(false);
        try {
          const result = await api("organizations", {
            name,
            domain,
            color,
            limit: Number(limit),
            cents: Number(cents),
            ...(org ? { revision: org.revision } : { admin, password }),
            ...(issuer || clientId
              ? { sso: { issuer, clientId, links: JSON.parse(links) } }
              : {}),
          });
          pass("");
          saved(result.domain);
        } catch {
          fail(true);
        } finally {
          lock(false);
        }
      }}
    >
      <p>
        {t(
          "Only provision trusted administrators. Workspaces share the host and network. The domain selects an organization for sign-in.",
          "فقط برای مدیران مورد اعتماد حساب بسازید. میزبان و شبکه مشترک‌اند. دامنه برای انتخاب سازمان هنگام ورود است.",
        )}
      </p>
      <div className="op-split">
        <Input
          label={t("Organization name", "نام سازمان")}
          value={name}
          onChange={title}
          isRequired
        />
        <Input
          label={t("Organization domain", "دامنه سازمان")}
          value={domain}
          onChange={set}
          isDisabled={!!org}
          isRequired
        />
      </div>
      <Input
        label={t("Brand color · #RRGGBB", "رنگ برند · #RRGGBB")}
        value={color}
        onChange={tint}
        isRequired
      />
      {!org && (
        <div className="op-split">
          <Input
            label={t("Administrator login", "نام کاربری مدیر")}
            value={admin}
            onChange={login}
            isRequired
          />
          <Input
            label={t(
              "Initial password · 14+ characters",
              "رمز اولیه · حداقل ۱۴ نویسه",
            )}
            type="password"
            value={password}
            onChange={pass}
            minLength={14}
            isRequired
          />
        </div>
      )}
      <div className="op-split">
        <Input
          label={t("Monthly requests", "درخواست ماهانه")}
          value={limit}
          onChange={quota}
          isRequired
        />
        <Input
          label={t("USD cents per request", "سنت برای هر درخواست")}
          value={cents}
          onChange={price}
          isRequired
        />
      </div>
      <details open={!!org?.sso}>
        <summary>{t("Single sign-on · OIDC", "ورود یکپارچه · OIDC")}</summary>
        <p dir="ltr">PKCE · {location.origin}/sso/callback</p>
        <Input label="Issuer" value={issuer} onChange={url} />
        <Input label="Client ID" value={clientId} onChange={client} />
        <label>
          {t("Account mapping", "اتصال حساب‌ها")}
          <code dir="ltr">
            {'[{"login":"user","subject":"id-at-provider"}]'}
          </code>
          <textarea
            dir="ltr"
            value={links}
            onChange={(e) => map(e.target.value)}
            rows={5}
            style={{ width: "100%" }}
          />
        </label>
      </details>
      {error && (
        <p role="alert">
          {t(
            "Check the domain, unique login, mappings and limits. Refresh if another administrator edited this record.",
            "دامنه، نام کاربری یکتا، نگاشت و سقف را بررسی کنید. در صورت تغییر هم‌زمان صفحه را تازه کنید.",
          )}
        </p>
      )}
      <B type="submit" disabled={busy}>
        {org
          ? t("Save organization", "ذخیره سازمان")
          : t("Create organization", "ایجاد سازمان")}
      </B>
    </form>
  );
}
