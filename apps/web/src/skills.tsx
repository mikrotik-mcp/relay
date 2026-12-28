import { useState } from "react";
import { Blocks, Download, Trash2 } from "lucide-react";
import { api, Button as B, Input, Pick, useLang, type State } from "./ui";

export function Skills({
  state,
  reload,
  useSkill,
}: {
  state: State;
  reload: () => Promise<void>;
  useSkill: (key: string) => void;
}) {
  const t = useLang();
  const [query, search] = useState(""),
    [group, filter] = useState("all"),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(false);
  const installed = state.skills.filter((s) => s.enabled !== null);
  const visible = state.skills.filter(
    (s) =>
      (group === "all" ||
        group === s.group ||
        (group === "installed" && s.enabled !== null)) &&
      [s.name, s.fa, s.instruction, s.descriptionFa, ...s.tools]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  async function update(id: string, enabled: boolean | null) {
    setBusy(true);
    setError(false);
    try {
      await api("skills/" + id, { enabled });
      await reload();
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="stack skill-library">
      <p>
        {t(
          "Install a skill, then select it for one chat message. Each skill runs only the listed reads on your selected routers.",
          "مهارت را نصب و برای یک پیام چت انتخاب کنید. هر مهارت فقط ابزارهای خواندنی فهرست‌شده را روی روترهای انتخابی اجرا می‌کند.",
        )}
      </p>
      <div className="row toolbar">
        <Input
          label={t("Search skills or MCP tools", "جستجوی مهارت یا ابزار MCP")}
          value={query}
          onChange={search}
        />
        <Pick
          value={group}
          set={filter}
          label={t("Show", "نمایش")}
          options={[
            [
              "all",
              t("All skills", "همهٔ مهارت‌ها") +
                " (" +
                state.skills.length +
                ")",
            ],
            [
              "installed",
              t("Installed", "نصب‌شده") + " (" + installed.length + ")",
            ],
            ["system", t("System", "سیستم")],
            ["links", t("Interfaces & DHCP", "رابط‌ها و DHCP")],
            ["routes", t("Routing", "مسیریابی")],
            ["vpn", "VPN"],
            ["config", t("Configuration", "پیکربندی")],
          ]}
        />
      </div>
      {error && (
        <p role="alert">
          {t(
            "Could not save. Refresh and retry.",
            "ذخیره نشد. صفحه را تازه و دوباره تلاش کنید.",
          )}
        </p>
      )}
      {!visible.length && (
        <p role="status">{t("No matching skills.", "مهارتی پیدا نشد.")}</p>
      )}
      <div className="skill-grid">
        {visible.map((s) => (
          <article key={s.id} className="sheet" data-skill={s.id}>
            <h3 className="row">
              <Blocks />
              {t(s.name, s.fa)} <small>v{s.version}</small>
            </h3>
            <p>{t(s.instruction, s.descriptionFa)}</p>
            <div className="skill-tools">
              {s.tools.map((tool) => (
                <code key={tool}>{tool}</code>
              ))}
            </div>
            <div className="row">
              {s.enabled === null ? (
                <B
                  variant="outline"
                  disabled={busy}
                  onClick={() => update(s.id, true)}
                >
                  <Download />
                  {t("Install", "نصب")}
                </B>
              ) : (
                <>
                  {s.enabled && (
                    <B disabled={busy} onClick={() => useSkill(s.id)}>
                      {t("Use in chat", "استفاده در چت")}
                    </B>
                  )}
                  <B
                    variant="outline"
                    disabled={busy}
                    onClick={() => update(s.id, !s.enabled)}
                  >
                    {s.enabled
                      ? t("Disable", "غیرفعال‌سازی")
                      : t("Enable", "فعال‌سازی")}
                  </B>
                  <B
                    variant="ghost"
                    disabled={busy}
                    onClick={() => update(s.id, null)}
                  >
                    <Trash2 />
                    {t("Uninstall", "حذف")}
                  </B>
                </>
              )}
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
