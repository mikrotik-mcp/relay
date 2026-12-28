import { units, type Measure } from "../../../packages/core/history";
import { parseDuration, durationLabel } from "./duration";
export function metricValue(
  value: number | undefined,
  key: Measure,
  fa = false,
) {
  if (value === undefined) return "—";
  if (key === "uptime") {
    const d = parseDuration(Math.round(value) + "s", true);
    if (d) return (d.days ? durationLabel(d.days, fa) + " · " : "") + d.time;
  }
  if (units[key] === "bit/s") {
    const i = Math.min(4, Math.floor(Math.log10(Math.max(1, value)) / 3));
    return (
      +(value / 1000 ** i).toFixed(2) +
      " " +
      ["", "k", "M", "G", "T"][i] +
      "bit/s"
    );
  }
  return +value.toFixed(2) + units[key];
}
