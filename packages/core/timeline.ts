import { frameTime, type Sample } from "./history";
export function past(frames: Sample[], until: number) {
  return frames
    .filter((f) => frameTime(f) <= until)
    .sort((a, b) => frameTime(a) - frameTime(b));
}
