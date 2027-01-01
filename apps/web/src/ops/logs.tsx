import { useEffect, useState } from "react";
import { usePageVisible } from "../live-state";
import { Button as B, Input, useLang, type State } from "../ui";
import { Ask, facts, type Server } from "./incident";
import type { DeskProps } from "./desk";
import { Fleet, type Frame } from "./fleet";
import { cluster } from "../../../../packages/core/logs";
type Picker = () => Promise<FileSystemFileHandle[]>;
export function Logs(props: DeskProps) {
  return (
    <Fleet {...props} single>
      {(server, [row]) => (
        <LogView row={row} server={server} state={props.state} />
      )}
    </Fleet>
  );
}
function LogView({
  row,
  server,
  state,
}: {
  row: Frame;
  server: Server;
  state: State;
}) {
  const t = useLang(),
    [lines, set] = useState<string[]>([]),
    [search, filter] = useState(""),
    [handle, follow] = useState<FileSystemFileHandle>(),
    [error, say] = useState(false);
  const picker = (window as Window & { showOpenFilePicker?: Picker })
    .showOpenFilePicker;
  const visible = usePageVisible();
  useEffect(() => {
    if (!handle || !visible) return;
    let valid = true;
    const load = async () => {
      try {
        const file = await handle.getFile(),
          raw = await file.slice(-1000000).text();
        if (valid) {
          set(raw.split(/\r?\n/).slice(-5000));
          say(false);
        }
      } catch {
        if (valid) {
          say(true);
          follow(undefined);
        }
      }
    };
    void load();
    const timer = setInterval(load, 3000);
    return () => {
      valid = false;
      clearInterval(timer);
    };
  }, [handle, visible]);
  const groups = cluster(lines, search);
  const peak = Math.max(1, ...groups.map(([, g]) => g.count));
  const records = groups.slice(0, 56).map(([pattern, count], i) => ({
    source: "S" + (i + 9),
    value: JSON.stringify({ pattern, ...count }),
  }));
  return (
    <div className="op-stack">
      <section className="op-panel">
        <small>
          {t(
            "Open a syslog or MCP text export locally. Only event categories, counts, times and numeric history enter the model preview.",
            "متن خروجی Syslog یا MCP را باز کنید. فقط دسته، تعداد، زمان و سابقهٔ عددی وارد پیش‌نمایش مدل می‌شود.",
          )}
        </small>
        <input
          aria-label="Syslog"
          type="file"
          disabled={!!handle}
          onChange={async (e) => {
            const f = e.target.files?.[0];
            if (f)
              try {
                set(
                  (await f.slice(-1000000).text()).split(/\r?\n/).slice(-5000),
                );
                say(false);
              } catch {
                say(true);
              }
            e.target.value = "";
          }}
        />
        {picker && (
          <B
            variant="outline"
            onClick={async () => {
              if (handle) return follow(undefined);
              try {
                const [f] = await picker.call(window);
                follow(f);
              } catch {
                say(true);
              }
            }}
          >
            {handle
              ? t("Stop following", "توقف")
              : t("Follow a local file", "پیگیری فایل محلی")}
          </B>
        )}
        {error && (
          <output role="alert">
            {t("File unavailable", "فایل در دسترس نیست")}
          </output>
        )}
        <Input
          label={t("Search local lines", "جست‌وجوی محلی")}
          value={search}
          onChange={filter}
        />
        <dl className="op-facts op-events">
          {groups.map(([name, v]) => (
            <div key={name}>
              <dt>{name}</dt>
              <progress aria-label={name} value={v.count} max={peak} />
              <dd dir="ltr">
                {v.first ?? "—"} → {v.last ?? "—"} · ×{v.count}
              </dd>
            </div>
          ))}
        </dl>
        <B
          variant="ghost"
          onClick={() => {
            follow(undefined);
            set([]);
            filter("");
          }}
        >
          {t("Clear", "پاک کردن")}
        </B>
      </section>
      {!!groups.length && (
        <Ask
          state={state}
          devices={[row.device]}
          server={server}
          purpose="logs"
          records={[...facts([row]), ...records]}
          initial={t(
            "Explain recurring log events and check if they align with measured symptoms.",
            "رخدادهای تکراری و هم‌زمانی احتمالی با نشانه‌های ثبت‌شده را بررسی کن.",
          )}
        />
      )}
    </div>
  );
}
