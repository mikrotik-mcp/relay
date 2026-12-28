import { useEffect, useState } from "react";
import {
  api,
  Button as B,
  Input,
  Pick,
  useLang,
  useFieldPrompt,
  type State,
} from "./ui";
export function Admin({
  state,
  reload,
}: {
  state: State;
  reload: () => Promise<void>;
}) {
  const t = useLang();
  const ask = useFieldPrompt();
  const [members, S] = useState<
      { login: string; role: string; active: boolean }[]
    >([]),
    [role, R] = useState("viewer"),
    [selected, P] = useState(""),
    [text, T] = useState(state.policy.instructions),
    [memory, Memory] = useState(!!state.policy.memory),
    [cap, C] = useState(
      state.policy.cap == null ? "" : String(state.policy.cap / 1e6),
    ),
    [limit, L] = useState(String(state.policy.limit));
  async function refresh() {
    S(await api("admin/members"));
  }
  useEffect(() => {
    void refresh();
  }, []);
  const profiles = state.profiles.filter(
    (p) => !["lab", "demo"].includes(p.key),
  );
  return (
    <div className="stack">
      <h2>{t("Workspace policy", "سیاست فضای کاری")}</h2>
      <Input
        label={t("Workspace instructions", "دستورهای فضای کاری")}
        value={text}
        onChange={T}
      />
      <Input
        label={t(
          "Monthly model requests per member",
          "سقف ماهانه درخواست مدل برای هر عضو",
        )}
        value={limit}
        onChange={L}
      />
      <B
        variant="outline"
        aria-pressed={memory}
        onClick={() => Memory(!memory)}
      >
        {t(
          "Allow admins to search incidents and review or save MCP device notes",
          "اجازهٔ جست‌وجوی رخدادها و مشاهده و ذخیرهٔ یادداشت‌های دستگاه در MCP به مدیران",
        )}{" "}
        {memory ? "✓" : "—"}
      </B>
      <Input
        label={t(
          "Monthly USD per member · blank for unlimited",
          "سقف ماهانه دلار برای هر عضو · خالی برای نامحدود",
        )}
        value={cap}
        onChange={C}
      />
      <B
        onClick={async () => {
          if (cap.trim() && (!Number.isFinite(Number(cap)) || Number(cap) < 0))
            throw Error("cap");
          await api("admin/policy", {
            memory,
            cap: cap.trim() ? Math.round(Number(cap) * 1e6) : null,
            instructions: text,
            limit: Number(limit),
          });
          await reload();
        }}
      >
        {t("Save policy", "ذخیره سیاست")}
      </B>
      <h2>{t("Members", "اعضا")}</h2>
      <form
        className="stack"
        onSubmit={async (e) => {
          e.preventDefault();
          const f = e.currentTarget;
          await api("admin/members", {
            role,
            ...Object.fromEntries(new FormData(f)),
          });
          f.reset();
          await refresh();
        }}
      >
        <Input name="login" label={t("Username", "نام کاربری")} isRequired />
        <Input
          type="password"
          autoComplete="new-password"
          name="password"
          label={t("Password · 14+ characters", "گذرواژه · حداقل ۱۴ نویسه")}
          isRequired
        />
        <Pick
          value={role}
          set={R}
          label={t("Role", "نقش")}
          options={[
            ["viewer", t("Viewer", "مشاهده‌گر")],
            ["operator", t("Operator", "اپراتور")],
          ]}
        />
        <B type="submit">{t("Add member", "افزودن عضو")}</B>
      </form>
      {!!profiles.length && (
        <Pick
          label={t("Connection", "اتصال")}
          value={selected}
          set={P}
          options={profiles.map((v) => [v.key, v.name])}
        />
      )}
      {members
        .filter((m) => m.role !== "admin")
        .map((m) => {
          const url = "admin/members/" + m.login;
          return (
            <div key={m.login} className="panel-row">
              <strong>
                {m.login} · {m.role}
              </strong>
              <B
                variant="outline"
                onClick={async () => {
                  await api(url, { action: "access", active: !m.active });
                  await refresh();
                }}
              >
                {m.active
                  ? t("Disable", "غیرفعال‌سازی")
                  : t("Enable", "فعال‌سازی")}
              </B>
              {selected && (
                <>
                  <B
                    onClick={async () => {
                      const p = profiles.find((v) => v.key === selected);
                      const grant =
                        p?.adapter === "mcp"
                          ? await ask(
                              t("Permitted aliases", "روترهای مجاز"),
                              p.devices.join(","),
                            )
                          : "";
                      if (grant !== null) {
                        await api(url, {
                          action: "grant",
                          profile: selected,
                          devices: grant
                            .split(",")
                            .map((d) => d.trim())
                            .filter(Boolean),
                        });
                        P("");
                      }
                    }}
                  >
                    {t("Grant connection", "اعطای اتصال")}
                  </B>
                  <B
                    variant="outline"
                    onClick={async () => {
                      await api(url, { action: "revoke", profile: selected });
                      P("");
                    }}
                  >
                    {t("Revoke", "لغو")}
                  </B>
                </>
              )}
            </div>
          );
        })}
    </div>
  );
}
