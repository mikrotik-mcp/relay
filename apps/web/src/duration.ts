// RouterOS reports uptime as both 2w1d19h30m55s and 2w1d19:30:55.
export const durationTokens =
  /(?<![\p{L}\p{N}_./:-])(?:\d{1,9}(?:ms|[wdhms])){0,5}(?:\d{1,9}:\d\d:\d\d(?:\.\d{1,9})?|\d{1,9}(?:\.\d{1,9})?(?:ms|[wdhms]))(?![\p{L}\p{N}_/:-]|\.[\p{N}\p{L}])/gu;

const units =
  /^(?:(\d+)w)?(?:(\d+)d)?(?:(\d+)h)?(?:(\d+)m)?(?:(\d+(?:\.\d+)?)s)?(?:(\d+)ms)?$/;
const clock = /^(?:(\d+)w)?(?:(\d+)d)?(\d+):([0-5]\d):([0-5]\d(?:\.\d+)?)$/;

export function parseDuration(raw: string, context = false) {
  if (!raw || raw.length > 64) return;
  const parts = raw.includes(":") ? raw.match(clock) : raw.match(units);
  if (!parts) return;
  const [, w, d, h, m, s, ms] = parts;
  // Avoid clock times, measurements, and ordinary single-unit text outside uptime fields.
  if (
    !context &&
    (raw.includes(":") ? !w && !d : parts.slice(1).filter(Boolean).length < 2)
  )
    return;
  if (ms && s?.includes(".")) return;
  const total =
    (((Number(w || 0) * 7 + Number(d || 0)) * 24 + Number(h || 0)) * 60 +
      Number(m || 0)) *
      60 +
    Math.floor(Number(s || 0)) +
    Math.floor(Number(ms || 0) / 1000);
  if (!Number.isSafeInteger(total)) return;
  const fraction = (
    ms ? String(Number(ms) % 1000).padStart(3, "0") : (s?.split(".")[1] ?? "")
  ).replace(/0+$/, "");
  const days = Math.floor(total / 86400);
  const hours = Math.floor(total / 3600) % 24,
    minutes = Math.floor(total / 60) % 60,
    seconds = total % 60;
  const time =
    [hours, minutes, seconds].map((v) => String(v).padStart(2, "0")).join(":") +
    (fraction ? "." + fraction : "");
  return {
    days,
    hours,
    minutes,
    seconds,
    fraction,
    time,
    progress: (total % 86400) / 86400,
  };
}

export function durationContext(text: string, index: number) {
  return /(?:\buptime|\bduration|\belapsed|زمان (?:کارکرد|روشن بودن)|آپ‌تایم)\s*[:=]?\s*$/iu.test(
    text.slice(Math.max(0, index - 32), index),
  );
}

export function durationLabel(days: number, fa: boolean) {
  return days + " " + (fa ? "روز" : days === 1 ? "day" : "days");
}

export function readableDurations(text: string, fa: boolean) {
  return text.replace(durationTokens, (raw, i) => {
    const elapsed = parseDuration(raw, durationContext(text, i));
    if (!elapsed) return raw;
    return (
      (elapsed.days ? durationLabel(elapsed.days, fa) + " · " : "") +
      "\u2066" +
      elapsed.time +
      "\u2069"
    );
  });
}
