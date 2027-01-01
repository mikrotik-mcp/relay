import { useEffect, useState } from "react";
import { useLiveState } from "./live-state";
import { useLang } from "./ui";
import { format } from "./metrics";
import { OpenVpnUsage } from "./openvpn-usage";
import type { VpnSnapshot, openVpnUsage } from "../../../packages/core/openvpn";
import { usageDelta } from "../../../packages/core/pulse";
type Batch = {
  report: ReturnType<typeof openVpnUsage>;
  snapshot?: VpnSnapshot;
  at: number;
};
export function LiveVpn({
  device,
  mcp,
  revision,
  paused,
}: {
  device: string;
  mcp: string;
  revision: string;
  paused: boolean;
}) {
  const t = useLang(),
    [watch, set] = useLiveState(["vpn-watch", mcp, revision, device], false),
    [[data, previous], update] = useLiveState<Batch[]>(["vpn", mcp, revision, device], []),
    [error, fail] = useState(false);
  useEffect(() => {
    if (!watch || paused) return;
    const stop = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    async function refresh() {
      if (!document.hidden) {
        try {
          const r = await fetch("/api/pulse/" + mcp + "/private/openvpn", {
            method: "POST",
            headers: { "X-Relay": "1", "Content-Type": "application/json" },
            body: JSON.stringify({ device, revision }),
            signal: stop.signal,
          });
          if (!r.ok) throw Error();
          const result = await r.json();
          if (stop.signal.aborted) return;
          update((old) => [result, ...old.slice(0, 1)]);
          fail(false);
        } catch {
          if (stop.signal.aborted) return;
          fail(true);
          update([]);
        }
      }
      timer = setTimeout(refresh, 30000);
    }
    void refresh();
    return () => {
      stop.abort();
      clearTimeout(timer);
    };
  }, [watch, paused, device, mcp, revision]);
  const delta = data && usageDelta(data.report, previous?.report);
  return (
    <div className="pl-ov">
      <button
        className="ov-fetch"
        aria-pressed={watch}
        onClick={() => {
          set(!watch);
          update([]);
          fail(false);
        }}
      >
        {watch
          ? t("Close OpenVPN", "بستن OpenVPN")
          : t("Watch OpenVPN usage", "مصرف زندهٔ OpenVPN")}
      </button>
      {watch &&
        (error ? (
          <p role="status">
            {t(
              "OpenVPN unavailable · retrying",
              "گزارش در دسترس نیست، تلاش دوباره",
            )}
          </p>
        ) : data ? (
          <>
            <div className="pl-line">
              <strong>OpenVPN</strong>
              <small>
                {new Date(data.at).toLocaleTimeString()} ·{" "}
                {t("Refresh every 30 s", "به‌روزرسانی هر ۳۰ ثانیه")}
              </small>
            </div>
            {delta && (
              <div className="pl-line">
                <small>{t("Since last read", "از خواندن قبلی")}</small>
                <bdi dir="ltr">
                  ↓ {format(delta.down, true)} ↑ {format(delta.up, true)} ·{" "}
                  {delta.active > 0 ? "+" : ""}
                  {delta.active} {t("active", "فعال")}
                </bdi>
              </div>
            )}
            <OpenVpnUsage
              report={data.report}
              live={data.snapshot}
              format={format}
            />
          </>
        ) : (
          <small>{t("Reading usage…", "در حال دریافت مصرف…")}</small>
        ))}
    </div>
  );
}
