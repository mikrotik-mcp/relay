import {
  detectionLanguages,
  installedModels,
  languageFor,
  languageLabel,
  localVoice,
  modelBytes,
} from "./asr";
import { defaults, preferences } from "./speech";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { Mic, AudioLines, MicOff, Square } from "lucide-react";
import { Button as B, useLang, type Row } from "./ui";
import type { Segment } from "./workspace/session";
import type { LiveProps } from "./workspace/live";
const Live = lazy(() => import("./workspace/live"));
const Session = lazy(() => import("./workspace/session"));
export function Voice({
  call,
  rows,
  send,
  interrupt,
  login,
  append,
  demo,
  busy,
}: {
  call: LiveProps;
  rows: Row[];
  busy: boolean;
  send: (text: string, key: string, session: string) => void;
  interrupt: () => void;
  login: string;
  append: (text: string) => void;
  demo: boolean;
}) {
  const t = useLang();
  const [live, setLive] = useState(false);
  const [expanded, expand] = useState(false),
    [speaker, setSpeaker] = useState(() => preferences(login, demo).autoplay),
    [segments, setSegments] = useState<Segment[]>([]);
  const prefs = useRef<ReturnType<typeof preferences> | null>(null);
  const [on, O] = useState(false),
    [muted, M] = useState(false),
    [status, S] = useState(""),
    [detected, setDetected] = useState("");
  const caption = detected ? detected + " · " + status : status;
  const session = useRef<{
    audio: AudioContext;
    stream: MediaStream;
    close: () => void;
    discard: () => void;
    finish?: () => void;
    timeout?: ReturnType<typeof setTimeout>;
  } | null>(null);
  const callbacks = useRef({ send, interrupt, append });
  callbacks.current = { send, interrupt, append };
  const download = useRef<AbortController | null>(null);
  const attempt = useRef(0),
    lastId = useRef(""),
    spoken = useRef(0),
    utterances = useRef(new Set<string>());
  const [queue, Queue] = useState<
    { key: string; session: string; text: string }[]
  >([]);
  const last = rows.find((x) => x.key === lastId.current);
  function stopPlayback() {
    window.speechSynthesis?.cancel();
    if (lastId.current) callbacks.current.interrupt();
    lastId.current = "";
    spoken.current = 0;
  }
  useEffect(() => {
    if (!on || busy || !queue.length) return;
    const [item, ...rest] = queue;
    Queue(rest);
    lastId.current = item.key;
    spoken.current = 0;
    callbacks.current.send(item.text, item.key, item.session);
  }, [queue, busy, on]);
  function mute(v: boolean) {
    if (v) session.current?.discard();
    session.current?.stream.getAudioTracks().forEach((x) => (x.enabled = !v));
    M(v);
  }
  function end() {
    expand(false);
    setSegments([]);
    setSpeaker(preferences(login, demo).autoplay);
    prefs.current = null;
    setDetected("");
    const s = session.current;
    session.current = null;
    attempt.current++;
    download.current?.abort();
    download.current = null;
    lastId.current = "";
    Queue([]);
    utterances.current.clear();
    clearTimeout(s?.timeout);
    s?.close();
    s?.stream.getTracks().forEach((x) => x.stop());
    void s?.audio.close();
    window.speechSynthesis?.cancel();
    O(false);
    M(false);
    S("");
  }
  useEffect(() => () => end(), []);
  useEffect(() => {
    const p = prefs.current;
    if (!on || !p || !last || !last.config.voice) return;
    if (!["running", "done"].includes(last.status)) {
      stopPlayback();
      return;
    }
    const text = last.output.slice(0, 2000);
    const stop =
      last.status === "done"
        ? text.length
        : Math.max(
            ...Array.from(
              text.matchAll(/[.?!؟。](?=\s)|\n/g),
              (x) => x.index + 1,
            ),
            0,
          );
    if (stop <= spoken.current) return;
    const sentence = text.slice(spoken.current, stop);
    spoken.current = stop;
    if (!speaker) return;
    const synth = window.speechSynthesis,
      lang = p.lang === "interface" ? document.documentElement.lang : p.lang;
    const voices =
      synth
        ?.getVoices()
        .filter((v) => v.localService && localVoice(v.lang, lang)) ?? [];
    const voice = voices.find((v) => v.voiceURI === p.voice) ?? voices[0];
    if (!voice) {
      S(
        t("No local voice. Text only.", "صدای محلی موجود نیست. پاسخ متنی است."),
      );
      return;
    }
    const msg = new SpeechSynthesisUtterance(sentence);
    msg.voice = voice;
    msg.rate = p.rate;
    msg.lang = voice.lang;
    synth.speak(msg);
  }, [on, speaker, last?.key, last?.status, last?.output]);
  async function begin() {
    const generation = ++attempt.current;
    let p = preferences(login, demo);
    const candidates = detectionLanguages(
      p.lang === "detect" ? await installedModels().catch(() => []) : [],
    );
    if (generation !== attempt.current) return;
    const firstUse = p === defaults && !candidates.size;
    if (firstUse) p = { ...p, lang: "fa" };
    const automatic = p.lang === "detect";
    const missing = t(
      "Download a model in Settings → Voice before dictating.",
      "ابتدا یک مدل را از تنظیمات ← گفتار دانلود کنید.",
    );
    if (automatic && !candidates.size) return S(missing);
    const lang =
      p.lang === "interface" ? document.documentElement.lang : p.lang;
    const language = languageFor(lang);
    const direct = p.engine === "local" || p.engine === "cloud";
    const destination = direct
      ? p.model + " · " + new URL(p.url).href
      : p.engine === "tiny"
        ? "Telegram TinyASR · " + t("On device", "روی دستگاه")
        : p.engine === "demo"
          ? t("Simulated speech", "گفتار آزمایشی")
          : "Vosk";
    if (
      !confirm(
        destination +
          " · " +
          (firstUse
            ? t(
                "No downloaded models. Load Persian for this recording?",
                "مدلی دانلود نشده است. برای این ضبط مدل فارسی بارگیری شود؟",
              )
            : automatic
              ? t(
                  "Auto-detect from downloaded models",
                  "تشخیص خودکار از مدل‌های دانلودشده",
                )
              : lang === "fa"
                ? "فارسی"
                : lang === "en"
                  ? "English"
                  : languageLabel(lang, t("en", "fa") === "fa")) +
          "\n" +
          (direct || p.engine === "vosk"
            ? t(
                "Stream microphone audio to this service?",
                "صدا به این سرویس ارسال شود؟",
              ) + "\n"
            : "") +
          (p.mode === "draft"
            ? t(
                "Transcribe to an editable draft?",
                "متن به پیش‌نویس اضافه شود؟",
              )
            : t(
                "Automatically send recognized speech to chat?",
                "متن گفتار خودکار به چت ارسال شود؟",
              )),
      )
    )
      return;
    S(t("Starting speech recognition…", "در حال آماده‌سازی مدل گفتار…"));
    prefs.current = p;
    O(true);
    let weights: ArrayBuffer | undefined;
    if (p.engine === "tiny" && language) {
      const controller = new AbortController();
      download.current = controller;
      try {
        weights = await modelBytes(language.pack, controller.signal);
        if (generation !== attempt.current) return;
        download.current = null;
      } catch {
        if (generation !== attempt.current) return;
        end();
        S(missing);
        return;
      }
    }
    let recording: AudioContext | undefined;
    let stream: MediaStream | undefined;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          ...(p.mic && p.mic !== "default"
            ? { deviceId: { exact: p.mic } }
            : {}),
          echoCancellation: true,
          noiseSuppression: true,
        },
      });
      if (generation !== attempt.current) {
        stream.getTracks().forEach((x) => x.stop());
        return;
      }
      const audio = new AudioContext({ sampleRate: 16000 });
      recording = audio;
      await audio.resume();
      if (generation !== attempt.current) {
        stream.getTracks().forEach((x) => x.stop());
        void audio.close();
        return;
      }
      const worker =
        p.engine === "tiny" || direct ? new Worker("/asr-worker.js") : null;
      const ws = worker
        ? null
        : new WebSocket(
            location.origin.replace(/^http/, "ws") + "/api/voice/" + lang,
          );
      // AudioWorklet keeps producing frames while rendering blocks the UI thread.
      const frames: Int16Array<ArrayBuffer>[] = [];
      let pacing: ReturnType<typeof setTimeout> | undefined;
      function flush() {
        pacing = undefined;
        if (!ws || !frames.length || ws.readyState !== WebSocket.OPEN) return;
        if (ws.bufferedAmount <= 64000) ws.send(frames.shift()!);
        pacing = setTimeout(flush, 75);
      }
      const current: NonNullable<typeof session.current> = {
        stream,
        audio,
        discard() {
          frames.length = 0;
        },
        close() {
          clearTimeout(pacing);
          frames.length = 0;
          worker?.terminate();
          ws?.close();
        },
      };
      session.current = current;
      function failed() {
        if (session.current !== current) return;
        end();
        S(
          t(
            "Speech unavailable. Check voice settings and reconnect.",
            "تشخیص گفتار در دسترس نیست. تنظیمات گفتار و اتصال را بررسی کنید.",
          ),
        );
      }
      current.timeout = setTimeout(failed, 45000);
      let id: string = crypto.randomUUID();
      let finishing = false;
      let start = performance.now(),
        from = 0;
      async function capture() {
        await audio.audioWorklet.addModule("/pcm.js");
        if (session.current !== current) return;
        const node = new AudioWorkletNode(audio, "pcm");
        node.port.onmessage = (e) => {
          if (session.current !== current) return;
          if (finishing && worker) {
            if (e.data === null) worker.postMessage("finish");
            else worker.postMessage(e.data);
            return;
          }
          if (
            !stream?.getAudioTracks()[0]?.enabled ||
            (ws && (ws.readyState !== 1 || ws.bufferedAmount > 64000))
          )
            return;
          if (
            (e.data as Int16Array).some((n) => Math.abs(n) > 4500) &&
            window.speechSynthesis?.speaking
          )
            stopPlayback();
          if (worker) worker.postMessage(e.data);
          else if (ws) {
            if (frames.length >= 20) return failed();
            frames.push(e.data);
            if (!pacing) flush();
          }
        };
        audio
          .createMediaStreamSource(stream!)
          .connect(node)
          .connect(audio.destination);

        if (worker && p.mode === "draft")
          current.finish = () => {
            if (finishing) return end();
            finishing = true;
            if (stream?.getAudioTracks()[0]?.enabled)
              node.port.postMessage("flush");
            else worker.postMessage("finish");
            stream?.getTracks().forEach((x) => x.stop());
            clearTimeout(current.timeout);
            current.timeout = setTimeout(failed, 15000);
          };
      }
      async function receive(msg: {
        ready?: boolean;
        detected?: string;
        uncertain?: boolean;
        session?: string;
        error?: boolean;
        finished?: boolean;
        partial?: string;
        text?: string;
        utterance?: string;
      }) {
        if (session.current !== current) return;
        if (msg.error) return failed();
        if (msg.finished) return end();
        if (msg.uncertain) {
          end();
          return S(
            t(
              "Language unclear. Speak longer or check your downloaded models.",
              "زبان مشخص نشد. بیشتر صحبت کنید یا مدل‌های دانلودشده را بررسی کنید.",
            ),
          );
        }
        if (msg.detected && worker) {
          const match = candidates.get(msg.detected);
          if (!match) return failed();
          prefs.current = { ...p, lang: match.key };
          setDetected(languageLabel(match.key, t("en", "fa") === "fa"));
          S(t("Loading model…", "در حال بارگیری مدل…"));
          if (!finishing) current.timeout = setTimeout(failed, 15000);
          const controller = new AbortController();
          download.current = controller;
          try {
            const bytes = await modelBytes(
              match.pack,
              controller.signal,
              "cached",
            );
            if (session.current !== current) return;
            download.current = null;
            worker.postMessage(
              { use: true, lang: match.code, weights: bytes },
              [bytes],
            );
          } catch {
            if (session.current !== current) return;
            end();
            S(missing);
          }
          return;
        }
        if (msg.ready) {
          if (!automatic) start = performance.now();
          if (!finishing) clearTimeout(current.timeout);
          id = msg.session ?? id;
          if (p.engine !== "tiny") await capture();
          if (session.current === current && !finishing)
            S(
              automatic && prefs.current?.lang === "detect"
                ? t("Detecting language…", "در حال تشخیص زبان…")
                : t("Listening…", "در حال شنیدن…"),
            );
        }
        if (!finishing && !stream?.getAudioTracks()[0]?.enabled) return;
        if (msg.partial?.trim()) {
          stopPlayback();
          S(msg.partial);
        }
        if (
          msg.text?.trim() &&
          msg.utterance &&
          !utterances.current.has(msg.utterance)
        ) {
          stopPlayback();
          utterances.current.add(msg.utterance);
          const segment = {
            text: msg.text,
            at: Date.now(),
            startSecond: from,
            endSecond: (performance.now() - start) / 1000,
          };
          from = segment.endSecond;
          setSegments((history) => [...history.slice(-29), segment]);
          S(msg.text);
          if (p.mode === "draft") {
            callbacks.current.append(msg.text);
            return;
          }
          const item = { key: msg.utterance, session: id, text: msg.text };
          Queue((q) => [...q, item].slice(-3));
        }
      }
      if (worker) {
        worker.onerror = failed;
        worker.onmessage = (e) => void receive(e.data).catch(failed);
        worker.postMessage(
          {
            init: true,
            codes: automatic ? [...candidates.keys()] : undefined,
            lang: language?.code ?? lang,
            weights,
            url: direct ? p.url : "",
            model: direct ? p.model : "",
          },
          weights ? [weights] : [],
        );
        if (p.engine === "tiny") await capture();
      } else if (ws) {
        ws.onclose = failed;
        ws.onmessage = (e) => void receive(JSON.parse(e.data)).catch(failed);
      }
    } catch {
      stream?.getTracks().forEach((t) => t.stop());
      if (!session.current) void recording?.close();
      if (generation !== attempt.current) return;
      end();
      S(
        t(
          "Microphone unavailable. Use text.",
          "میکروفون در دسترس نیست. تایپ کنید.",
        ),
      );
    }
  }
  return (
    <>
      {on && (
        <B
          type="button"
          size="icon"
          variant="ghost"
          aria-pressed={muted}
          aria-label={t("Mute", "بی‌صدا")}
          onClick={() => mute(!muted)}
        >
          <MicOff />
        </B>
      )}
      <B
        className="voice-start"
        title={t("Dictate text", "تبدیل گفتار به متن")}
        type="button"
        size="icon"
        variant="ghost"
        aria-label={
          on ? t("End voice", "پایان مکالمه") : t("Voice", "مکالمه صوتی")
        }
        onClick={on ? () => (session.current?.finish ?? end)() : begin}
      >
        {on ? (
          <>
            <Square />
            {!muted && (
              <span className="wave" aria-hidden>
                <i />
                <i />
                <i />
                <i />
              </span>
            )}
          </>
        ) : (
          <Mic />
        )}
      </B>
      {!on && (
        <B
          type="button"
          className="live-start"
          variant="ghost"
          aria-label="Voice Agent"
          title="Voice Agent"
          disabled={busy || live}
          onClick={() => setLive(true)}
        >
          <AudioLines />
          <span>Voice Agent</span>
        </B>
      )}
      {live && (
        <Suspense fallback={<small role="status">Voice Agent…</small>}>
          <Live {...call} close={() => setLive(false)} />
        </Suspense>
      )}
      {on && session.current ? (
        <button
          type="button"
          className="voice voice-expand"
          aria-label={t("Voice session", "مکالمه صوتی")}
          onClick={() => expand(true)}
        >
          <AudioLines size={16} />
          <small role="status">{caption}</small>
        </button>
      ) : (
        status && (
          <small className="voice" role="status">
            {status}
          </small>
        )
      )}
      {expanded && on && session.current && (
        <Suspense>
          <Session
            stream={session.current.stream}
            status={caption}
            segments={segments}
            busy={busy}
            reply={last?.output ?? ""}
            muted={muted}
            speaker={speaker}
            playback={prefs.current?.mode === "chat"}
            setSpeaker={(v) => {
              if (!v) window.speechSynthesis?.cancel();
              setSpeaker(v);
            }}
            mute={mute}
            end={() => (session.current?.finish ?? end)()}
            close={() => expand(false)}
          />
        </Suspense>
      )}
    </>
  );
}
