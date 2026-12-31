import { ScrollArea } from "@/components/ui/scroll-area";
import { useCallback, useEffect, useRef, useState } from "react";
import { Popover } from "radix-ui";
import { ChartArea, Eye, EyeOff, RefreshCw } from "lucide-react";
import { IconBrandOpenai } from "@tabler/icons-react";
import type { PlanAccount } from "../../../packages/core/subscription";
import { api, useLang } from "./ui";
import "../styles/plan.css";

export function usePlan(active: boolean) {
  const [data, setData] = useState<PlanAccount>();
  const [busy, setBusy] = useState(false);
  const request = useRef(0);
  const fetched = useRef(0);
  const refresh = useCallback(async () => {
    if (!active) return;
    const id = ++request.current;
    fetched.current = Date.now();
    setBusy(true);
    try {
      const account = await api("subscription/account", {});
      if (request.current === id) setData(account);
    } catch {
      if (request.current === id) setData(undefined);
    } finally {
      if (request.current === id) setBusy(false);
    }
  }, [active]);
  useEffect(() => {
    if (!active) {
      setData(undefined);
      setBusy(false);
      return;
    }
    void refresh();
    const update = () => {
      if (!document.hidden && Date.now() - fetched.current >= 300000)
        void refresh();
    };
    const timer = setInterval(update, 60000);
    document.addEventListener("visibilitychange", update);
    return () => {
      request.current++;
      document.removeEventListener("visibilitychange", update);
      clearInterval(timer);
    };
  }, [active, refresh]);
  return { data: active ? data : undefined, busy, refresh };
}
export type Plan = ReturnType<typeof usePlan>;
type Limit = PlanAccount["windows"][number];
const remaining = (w: Limit) => Math.round(100 - w.usedPercent);
function countdown(seconds: number, fa: boolean) {
  const total = Math.ceil(seconds / 60 - Date.now() / 60000);
  if (total <= 0) return fa ? "در حال تمدید" : "Reset pending";
  const d = Math.floor(total / 1440),
    h = Math.floor((total % 1440) / 60),
    m = total % 60;
  const parts = [
    [d, fa ? " روز" : "d"],
    [h, fa ? " ساعت" : "h"],
    [m, fa ? " دقیقه" : "m"],
  ] as const;
  return (
    (fa ? "تا تمدید " : "Resets in ") +
    parts
      .filter(([n]) => n)
      .slice(0, 2)
      .map(([n, u]) => n + u)
      .join(fa ? " و " : " ")
  );
}
function windowLabel(minutes: number | null | undefined, fa: boolean) {
  if (minutes === 10080) return fa ? "هفتگی" : "Weekly";
  if (minutes === 43200) return fa ? "ماهانه" : "Monthly";
  if (minutes === 300) return fa ? "۵ ساعته" : "5-hour";
  if (minutes === 1440) return fa ? "روزانه" : "Daily";
  if (!minutes) return fa ? "سهمیه" : "Quota";
  return minutes % 60 === 0
    ? minutes / 60 + (fa ? " ساعته" : "h")
    : minutes + (fa ? " دقیقه" : "m");
}

export function PlanCard({ plan, usage }: { plan: Plan; usage?: () => void }) {
  const { data, busy, refresh } = plan;
  const t = useLang(),
    fa = t("en", "fa") === "fa";
  const [shown, show] = useState<string>();
  const reveal = !!data && data.email === shown;
  const [, tick] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => tick((v) => v + 1), 60000);
    return () => clearInterval(timer);
  }, []);
  const eye = reveal
    ? t("Hide account", "پنهان کردن حساب")
    : t("Show account", "نمایش حساب");
  return (
    <div className="plan-card" dir={fa ? "rtl" : "ltr"} aria-busy={busy}>
      <div className="plan-top">
        <IconBrandOpenai />
        <b>ChatGPT</b>
        <bdi dir="ltr">{data?.email.split("@")[0] ?? ""}</bdi>
        {data && (
          <button
            title={eye}
            aria-label={eye}
            aria-pressed={reveal}
            onClick={() => show(reveal ? undefined : data.email)}
          >
            {reveal ? <EyeOff /> : <Eye />}
          </button>
        )}
        <button
          title={t("Refresh usage", "به‌روزرسانی مصرف")}
          aria-label={t("Refresh usage", "به‌روزرسانی مصرف")}
          disabled={busy}
          onClick={refresh}
        >
          <RefreshCw />
        </button>
        {usage && (
          <button
            title={t("Open usage", "مشاهدهٔ مصرف")}
            aria-label={t("Open usage", "مشاهدهٔ مصرف")}
            onClick={usage}
          >
            <ChartArea />
          </button>
        )}
      </div>
      {data && (reveal || !usage) && (
        <div className="plan-account">
          {data.planType && <bdi>{data.planType}</bdi>}
          {reveal && <bdi dir="ltr">{data.email}</bdi>}
        </div>
      )}
      {!data?.windows.length && (
        <div role="status">
          {busy
            ? t("Refreshing…", "در حال به‌روزرسانی…")
            : t("Usage unavailable", "سهمیه در دسترس نیست")}
        </div>
      )}
      {data?.windows.map((w, i) => {
        const left = remaining(w),
          name = windowLabel(w.windowDurationMins, fa);
        return (
          <div className="plan-window" key={i}>
            <div>
              <bdi dir="ltr">{left}%</bdi>
              {fa ? name + " باقی‌مانده" : name + " left"}
              {w.resetsAt != null && (
                <time
                  dateTime={new Date(w.resetsAt * 1000).toISOString()}
                  title={new Date(w.resetsAt * 1000).toLocaleString(
                    fa ? "fa-IR" : "en-US",
                  )}
                >
                  {countdown(w.resetsAt, fa)}
                </time>
              )}
            </div>
            <progress value={left} max={100} aria-label={name} />
          </div>
        );
      })}
    </div>
  );
}

export function PlanRail({ plan, usage }: { plan: Plan; usage: () => void }) {
  const t = useLang(),
    fa = t("en", "fa") === "fa";
  const [open, setOpen] = useState(false);
  const pinned = useRef(false);
  const keyboard = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const stay = () => clearTimeout(timer.current);
  useEffect(() => stay, []);
  const hover = {
    onPointerEnter: (e: React.PointerEvent) => {
      if (e.pointerType === "mouse") {
        stay();
        setOpen(true);
      }
    },
    onPointerLeave: (e: React.PointerEvent) => {
      if (e.pointerType === "mouse" && !pinned.current)
        timer.current = setTimeout(() => setOpen(false), 240);
    },
  };
  const windows = plan.data?.windows ?? [];
  const label = t("ChatGPT usage", "مصرف ChatGPT");
  return (
    <Popover.Root
      open={open}
      onOpenChange={(v) => {
        pinned.current = v;
        setOpen(v);
      }}
    >
      <Popover.Trigger
        className="plan-ring"
        aria-label={label}
        {...hover}
        onClick={(e) => {
          keyboard.current = e.detail === 0;
          if (open && !pinned.current) {
            e.preventDefault();
            pinned.current = true;
            stay();
          }
        }}
      >
        <svg viewBox="0 0 36 36" aria-hidden="true">
          {(windows.length ? windows : [null]).map((w, i) => (
            <g key={i}>
              <circle cx="18" cy="18" r={16 - 3 * i} />
              {w && remaining(w) > 0 && (
                <circle
                  cx="18"
                  cy="18"
                  r={16 - 3 * i}
                  pathLength="100"
                  strokeDasharray={remaining(w) + " 100"}
                />
              )}
            </g>
          ))}
        </svg>
        <IconBrandOpenai />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          {...hover}
          side={fa ? "left" : "right"}
          align="end"
          sideOffset={8}
          collisionPadding={8}
          aria-label={label}
          className="plan-pop"
          onOpenAutoFocus={(e) => {
            if (!pinned.current) e.preventDefault();
          }}
          onCloseAutoFocus={(e) => {
            if (!keyboard.current) e.preventDefault();
          }}
        ><ScrollArea className="plan-scroll">
          <PlanCard
            plan={plan}
            usage={() => {
              pinned.current = false;
              setOpen(false);
              usage();
            }}
          />
        </ScrollArea></Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
