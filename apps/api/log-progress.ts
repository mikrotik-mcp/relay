import { logPacket } from "../../packages/core/pulse";

const historyPage = logPacket.pick({ rows: true });

// Only retry the post-collection inventory check, never the paid inference.
export async function verifyWatchInventory(
  timeout: number,
  delay: number,
  read: (signal: AbortSignal) => Promise<string[]>,
  transient: (e: unknown) => boolean,
) {
  for (let attempt = 0; ; attempt++) {
    const signal = AbortSignal.timeout(timeout);
    try {
      return await read(signal);
    } catch (e) {
      if (attempt >= 2 || (!signal.aborted && !transient(e))) throw e;
      await Bun.sleep(delay);
    }
  }
}

// A quiet router and a stalled MCP socket both stop sending frames. Compare
// the tail with a fresh read before interrupting an otherwise healthy stream.
export function guardLogProgress(
  timeout: number,
  history: (signal: AbortSignal) => Promise<unknown>,
  receive: (packet: unknown) => void,
  reconnect: () => void,
) {
  let latest: string | undefined;
  let pending: AbortController | undefined;
  let timer = setTimeout(reconnect, timeout);
  const key = (row: { id: string; timestamp: number | null }) =>
    JSON.stringify([row.id, row.timestamp]);

  function stop() {
    clearTimeout(timer);
    pending?.abort();
  }
  async function check() {
    const request = new AbortController();
    pending = request;
    try {
      const data = await history(
        AbortSignal.any([request.signal, AbortSignal.timeout(timeout)]),
      );
      if (request.signal.aborted) return;
      const { rows } = historyPage.parse(data);
      const last = rows.at(-1);
      if (last && key(last) !== latest) {
        receive({ type: "snapshot", rows });
        reconnect();
      } else {
        timer = setTimeout(check, timeout);
      }
    } catch {
      if (!request.signal.aborted) reconnect();
    }
  }
  return {
    stop,
    accept(packet: unknown) {
      const { rows, type } = logPacket.parse(packet);
      receive(packet);
      const last = rows.at(-1);
      const cursor = last && key(last);
      if (type === "append" && !last) return;
      if (latest !== undefined && cursor === latest) return;
      stop();
      latest = cursor;
      timer = setTimeout(check, timeout);
    },
  };
}
