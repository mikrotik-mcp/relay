import type { Profile } from "./contracts";

// Each local server can queue requests internally, even when it accepts parallel HTTP streams.
const inFlight = new Map<string, number>();

export function localStream(
  provider: Pick<Profile, "url" | "runtime" | "timeoutMs">,
) {
  if (!provider.runtime) return;
  const server = new URL(provider.url).origin;
  const active = (inFlight.get(server) ?? 0) + 1;
  inFlight.set(server, active);
  const chunkMs = provider.timeoutMs;
  // Allow one window for loading and one per overlapping request for prompt processing.
  const firstChunkMs = chunkMs * (active + 1);
  let closed = false;
  return {
    timeout: { firstChunkMs, chunkMs },
    // The SDK starts firstChunkMs after the HTTP response opens. Bound the
    // preceding wait separately and retire this timer as soon as headers arrive.
    wrap(send: typeof fetch): typeof fetch {
      return Object.assign(
        async (input: RequestInfo | URL, init?: RequestInit) => {
          const opening = new AbortController();
          const timer = setTimeout(
            () =>
              opening.abort(
                new DOMException("Model did not respond", "TimeoutError"),
              ),
            firstChunkMs,
          );
          try {
            const parent =
              init?.signal ??
              (input instanceof Request ? input.signal : undefined);
            return await send(input, {
              ...init,
              signal: parent
                ? AbortSignal.any([parent, opening.signal])
                : opening.signal,
            });
          } finally {
            clearTimeout(timer);
          }
        },
        { preconnect: send.preconnect },
      );
    },
    close() {
      if (closed) return;
      closed = true;
      const remaining = inFlight.get(server)! - 1;
      if (remaining) inFlight.set(server, remaining);
      else inFlight.delete(server);
    },
  };
}
