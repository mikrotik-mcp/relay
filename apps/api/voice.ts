import { serverSettings } from "../../packages/core/server-settings";
import { upgradeWebSocket } from "@hono/bun";
import { uid, entries, entry } from "../../packages/db";
import { z } from "zod";
import { demo } from "../../packages/core/security";
import { active } from "../../packages/core/runner";
export const voice = upgradeWebSocket(async (c) => {
  const lang = c.req.param("lang");
  const { settings } = await serverSettings();
  const url = lang === "fa" ? settings.voskFa : settings.voskEn;
  const scope = c.get("scope");
  const session = uid(),
    started = Date.now();
  let upstream: WebSocket | undefined,
    timer: ReturnType<typeof setTimeout>,
    sent = 0,
    nextFrame = 0;
  return {
    onOpen(_, ws) {
      timer = setTimeout(() => ws.close(1000), 600000);
      if (demo) {
        ws.send(JSON.stringify({ ready: true, fixture: true, session }));
        return;
      }
      if (!url) {
        ws.close(1008);
        return;
      }
      upstream = new WebSocket(url);
      upstream.onopen = () => {
        upstream!.send(JSON.stringify({ config: { sample_rate: 16000 } }));
        ws.send(JSON.stringify({ ready: true, session }));
      };
      upstream.onmessage = (e) => {
        try {
          const msg = z
            .object({
              partial: z.string().max(2000).optional(),
              text: z.string().max(2000).optional(),
            })
            .parse(JSON.parse(String(e.data)));
          ws.send(
            JSON.stringify({
              ...msg,
              ...(msg.text?.trim() ? { utterance: uid() } : {}),
            }),
          );
        } catch {
          ws.close(1008);
        }
      };
      upstream.onerror = () => ws.close(1011);
      upstream.onclose = () => ws.close();
    },
    async onMessage(e, ws) {
      const now = Date.now();
      if (
        typeof e.data === "string" ||
        !(e.data instanceof ArrayBuffer || ArrayBuffer.isView(e.data)) ||
        e.data.byteLength !== 6400 ||
        ++sent > 3200 ||
        // A stalled browser can deliver one second of 200 ms frames together.
        nextFrame > now + 4 * 40
      ) {
        ws.close(1008);
        return;
      }
      nextFrame = Math.max(now, nextFrame) + 40;
      if (sent % 50 === 1)
        try {
          await active(scope);
        } catch {
          ws.close(1008);
          return;
        }
      if (demo) {
        if (sent === 3) ws.send(JSON.stringify({ partial: "CPU" }));
        if (sent === 8)
          ws.send(
            JSON.stringify({
              utterance: uid(),
              text:
                lang === "fa"
                  ? "مصرف CPU روتر lab-edge چقدره؟"
                  : "CPU lab-edge",
            }),
          );
      } else if (
        upstream?.readyState === WebSocket.OPEN &&
        upstream.bufferedAmount < 64000
      )
        upstream.send(
          e.data instanceof ArrayBuffer
            ? e.data
            : new Uint8Array(
                new Uint8Array(
                  e.data.buffer,
                  e.data.byteOffset,
                  e.data.byteLength,
                ),
              ),
        );
      else ws.close(1013);
    },
    onClose() {
      clearTimeout(timer);
      upstream?.close();
      void entries
        .insertOne(
          entry(scope, "usage", session, {
            model: demo ? "STT fixture" : "Vosk " + lang,
            state: "closed",
            audioMs: Math.min(sent, 3200) * 200,
            ms: Date.now() - started,
            micros: null,
            provider: "speech",
          }),
        )
        .catch(() => console.warn("Voice usage unavailable"));
    },
  };
});
