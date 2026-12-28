import {
  detectionLanguages,
  installedModels,
  languageFor,
  modelBytes,
} from "../asr";
import type { Row } from "../ui";
import type { Trace } from "./live";

type VoiceChat = {
  rows: Row[];
  busy: boolean;
  send: (text: string, key: string, session: string) => Promise<void>;
  interrupt: (key: string) => void;
};

type Events = {
  wake?: (armed: boolean) => void;
  chat: () => VoiceChat;
  ready: () => void;
  fail: (kind: "model" | "unclear") => void;
  warn: (kind: "tts" | "chat" | "review" | "tool") => void;
  partial: (text: string) => void;
  line: (role: "agent" | "user", text: string, replace: boolean) => void;
  trace: (trace: Trace) => void;
  speaking: (active: boolean) => void;
  thinking: (active: boolean) => void;
};

// The browser sends complete utterances to the normal chat pipeline, never PCM.
export function neonCall(
  audio: AudioContext,
  output: GainNode,
  lang: string,
  events: Events,
) {
  const worker = new Worker("/asr-worker.js");
  const session = crypto.randomUUID();
  const lifetime = new AbortController();
  const { signal } = lifetime;
  let playing = new AbortController();
  let player: AudioBufferSourceNode | undefined;
  let speed = 1;
  let speech = Promise.resolve();
  let quiet = false,
    muted = false,
    transcribing = false,
    ready = false;
  let active = "",
    pending = "",
    previous = "",
    spoken = 0,
    announced = false,
    interrupted = false;
  let pause: ReturnType<typeof setTimeout> | undefined;
  let wakeTimer: ReturnType<typeof setTimeout> | undefined;
  let armed = false;
  let queued = 0;
  function reset() {
    clearTimeout(wakeTimer);
    clearTimeout(pause);
    armed = transcribing = false;
    pause = undefined;
    pending = "";
    events.partial("");
    events.wake?.(false);
  }
  const seen = new Set<string>();
  const timeout = setTimeout(() => events.fail("model"), 45000);

  function silence() {
    queued = 0;
    playing.abort();
    player?.stop();
    player = undefined;
    events.speaking(false);
    playing = new AbortController();
    speech = Promise.resolve();
  }

  function say(text: string) {
    text = text
      .replace(/[*_#\x60~|>]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    if (!text || quiet || interrupted || signal.aborted) return;
    const run = active,
      cancel = playing.signal;
    queued++;
    // Prefetch the next sentence while the previous one is playing.
    const sound = fetch("/api/speech", {
      method: "POST",
      headers: { "X-Relay": "1", "Content-Type": "application/json" },
      body: JSON.stringify({ run, text: text.slice(0, 480) }),
      signal: cancel,
    })
      .then(async (r) => {
        if (!r.ok) throw Error();
        return audio.decodeAudioData(await r.arrayBuffer());
      })
      .catch(() => null);
    speech = speech
      .then(async () => {
        const buffer = await sound;
        if (cancel.aborted) return;
        if (!buffer) return events.warn("tts");
        const source = audio.createBufferSource();
        source.buffer = buffer;
        source.playbackRate.value = speed;
        source.connect(output);
        player = source;
        events.speaking(true);
        await new Promise<void>((resolve) => {
          source.onended = () => resolve();
          source.start();
        });
        source.disconnect();
        if (player === source) {
          player = undefined;
          events.speaking(false);
        }
      })
      .catch(() => {
        if (!cancel.aborted) events.warn("tts");
      })
      .finally(() => {
        if (!cancel.aborted) queued--;
      });
  }

  function dispatch() {
    const chat = events.chat();
    if (!pending || transcribing || pause || chat.busy || signal.aborted)
      return;
    const text = pending;
    reset();
    events.line("user", text, false);
    const key = crypto.randomUUID();
    active = key;
    previous = "";
    spoken = 0;
    announced = interrupted = false;
    events.thinking(true);
    void chat.send(text, key, session).catch(() => {
      if (!signal.aborted && active === key) {
        active = "";
        events.thinking(false);
        events.warn("chat");
      }
    });
  }

  function receive(text: string, final: boolean) {
    if (muted || signal.aborted || !text.trim()) return;
    if (events.wake) {
      const prefix =
        /^(?:hey[\s,]+relay|ه[یي][\s،]+ر(?:[یي]ل[یي]|له|ل[یي]))(?=$|[\s،,.!؟?])/iu;
      text = text.trim();
      if (!armed && !prefix.test(text)) return;
      armed = true;
      events.wake(true);
      clearTimeout(wakeTimer);
      wakeTimer = setTimeout(reset, 8000);
      text = text.replace(prefix, "").replace(/^[\s،,.!؟?]+/, "");
    }
    if (!interrupted) {
      interrupted = true;
      silence();
    }
    clearTimeout(pause);
    pause = undefined;
    transcribing = !final;
    events.partial((pending + " " + text).trim());
    if (!final || (!text && !pending)) return;
    clearTimeout(wakeTimer);
    if (active) events.chat().interrupt(active);
    pending = (pending + " " + text).trim();
    // Join adjacent ASR segments before submitting a single tool-capable turn.
    pause = setTimeout(
      () => {
        pause = undefined;
        dispatch();
      },
      /[.?!؟]$/.test(pending)
        ? 250
        : /(?:^|\s)(?:and|or|then|و|یا|بعد|که)[،,]?$/i.test(pending)
          ? 1000
          : 450,
    );
  }

  function update() {
    if (signal.aborted) return;
    const row = events.chat().rows.find((r) => r.key === active);
    if (row) {
      const running = row.status === "running";
      events.thinking(running);
      for (const call of row.timeline) {
        if (call.type !== "call") continue;
        const evidence = row.evidence.find(
          (e) => e.modelCall === call.modelCall,
        );
        const review = row.timeline.some(
          (e) => e.type === "approval" && e.modelCall === call.modelCall,
        );
        const status = review
          ? "review"
          : evidence
            ? "done"
            : running
              ? "running"
              : "failed";
        const key = row.key + "/" + call.modelCall;
        if (!seen.has(key + status)) {
          seen.add(key + status);
          events.trace({
            key,
            operation: call.operation,
            device: call.device,
            source: call.source ?? "MikroTik MCP",
            status,
            value: evidence?.value,
          });
          if (!announced && running && !row.output) {
            announced = true;
            const fa = /[\u0600-\u06ff]/.test(row.input);
            say(
              fa
                ? "دارم وضعیت روتر را بررسی می‌کنم."
                : "I'm checking the router now.",
            );
          }
        }
      }
      const text = row.output;
      if (text && text !== previous) {
        events.line("agent", text, !!previous);
        previous = text;
      }
      if (row.status === "review" && !seen.has(row.key)) {
        seen.add(row.key);
        events.warn("review");
        say(
          /[\u0600-\u06ff]/.test(row.input)
            ? "تغییر پیشنهادی منتظر تأیید شماست."
            : "The proposed change is waiting for review.",
        );
      } else if (
        !running &&
        row.status !== "done" &&
        !interrupted &&
        !seen.has(row.key)
      ) {
        seen.add(row.key);
        const missing = row.timeline.some(
          (e) =>
            e.type === "call" &&
            !row.evidence.some((item) => item.modelCall === e.modelCall),
        );
        events.warn(missing ? "tool" : "chat");
        const fa = /[\u0600-\u06ff]/.test(row.input);
        say(
          missing
            ? fa
              ? "پاسخی از ابزار روتر نگرفتم. لطفاً دوباره تلاش کنید."
              : "The router tool did not return a result. Please try again."
            : fa
              ? "نتوانستم پاسخ را کامل کنم. دوباره تلاش کنید."
              : "I couldn't finish the answer. Please try again.",
        );
      }
      if (!interrupted && (running || row.status === "done")) {
        const limit = Math.min(text.length, 1440);
        while (spoken < limit) {
          const chunk = text.slice(spoken, Math.min(limit, spoken + 480));
          // Start with one sentence, then batch the rest to bound synthesis requests.
          const boundary =
            spoken === 0 ? chunk.match(/[.!?؟。](?=\s)|\n/) : null;
          if (running && !boundary && chunk.length < 480) break;
          const end = boundary && running ? boundary.index! + 1 : chunk.length;
          say(chunk.slice(0, end));
          spoken += end;
        }
      }
    }
    dispatch();
  }

  async function init() {
    const choices = detectionLanguages(
      lang === "detect" ? await installedModels() : [],
    );
    async function load(code: string) {
      const choice = choices.size ? choices.get(code) : languageFor(code);
      if (!choice) throw Error();
      const weights = await modelBytes(
        choice.pack,
        signal,
        choices.size ? "cached" : undefined,
      );
      if (!signal.aborted)
        worker.postMessage(
          {
            init: !choices.size,
            use: !!choices.size,
            lang: choice.code,
            weights,
          },
          [weights],
        );
    }
    if (signal.aborted) return;
    worker.onerror = () => events.fail("model");
    worker.onmessage = ({ data }) => {
      if (signal.aborted) return;
      if (data.error) return events.fail("model");
      if (data.uncertain) return events.fail("unclear");
      if (data.detected) {
        void load(data.detected).catch(() => {
          if (!signal.aborted) events.fail("model");
        });
      } else if (data.ready && !ready) {
        ready = true;
        clearTimeout(timeout);
        events.ready();
      } else if (data.partial) receive(data.partial, false);
      else if (data.text) receive(data.text, true);
    };
    if (choices.size)
      worker.postMessage({ init: true, codes: [...choices.keys()] });
    else await load(lang === "detect" ? "fa" : lang);
  }
  void init().catch(() => {
    if (!signal.aborted) events.fail("model");
  });
  return {
    update,
    report(text: string) {
      const chat = events.chat();
      if (
        muted ||
        quiet ||
        queued ||
        armed ||
        interrupted ||
        pending ||
        transcribing ||
        signal.aborted ||
        chat.busy ||
        !active ||
        !chat.rows.some((r) => r.key === active && r.status === "done")
      )
        return false;
      say(text);
      return true;
    },
    push: (pcm: Int16Array) => {
      if (!muted && !signal.aborted) worker.postMessage(pcm);
    },
    mute: (value: boolean) => {
      muted = value;
      if (value) reset();
    },
    speed(rate: number) {
      speed = rate;
      if (player) player.playbackRate.value = rate;
    },
    quiet: (value: boolean) => {
      quiet = value;
      if (value) silence();
    },
    close() {
      lifetime.abort();
      clearTimeout(wakeTimer);
      clearTimeout(timeout);
      clearTimeout(pause);
      worker.terminate();
      silence();
      if (active) events.chat().interrupt(active);
    },
  };
}
