import { FieldSelect } from "@/components/ui/field-select";
import { neonCall } from "./neon";
import { CallMonitor } from "./call-monitor";
import { EvidenceCharts } from "../metrics";
import { languageFor } from "../asr";
import { useState, useRef, useEffect } from "react";
import { Dialog } from "radix-ui";
import {
  AudioLines,
  GripVertical,
  Maximize2,
  Minimize2,
  Mic,
  MicOff,
  PhoneOff,
  Volume2,
  VolumeX,
  Router,
  ShieldCheck,
  X,
  Activity,
  ShieldAlert,
  Check,
  LoaderCircle,
} from "lucide-react";
import { useLang, type Row, type State } from "../ui";
import { preferences } from "../speech";
import {
  neonVoice,
  livePrefix,
  directLive,
  liveModel,
} from "../../../../packages/core/live";
import type { Mention } from "../../../../packages/core/contracts";
import { VoiceOrb } from "./voice-orb";
import "../../styles/live.css";

export type LiveProps = {
  state: State;
  avatar: string;
  servers: State["profiles"];
  mcp: string;
  device: string;
  mentions: Mention[];
  change: boolean;
  review: () => void;
  rows: Row[];
  busy: boolean;
  sendAgent: (
    text: string,
    key: string,
    session: string,
    provider: string,
    groups: Mention[],
    preview: boolean,
  ) => Promise<void>;
  interruptAgent: (key: string) => void;
};
type Connection = {
  audio: AudioContext;
  socket?: WebSocket;
  neon?: ReturnType<typeof neonCall>;
  stream?: MediaStream;
  output: GainNode;
};
type Line = { role: "user" | "agent"; text: string };
export type Trace = {
  key: string;
  device: string;
  operation: string;
  source: string;
  value?: string;
  status: "running" | "done" | "review" | "failed";
};
export default function Live({
  state,
  avatar,
  servers,
  mcp,
  device,
  mentions,
  change,
  review,
  rows,
  busy,
  sendAgent,
  interruptAgent,
  close,
}: LiveProps & { close: () => void }) {
  const t = useLang(),
    prefs = preferences(state.login, state.demo);
  const providers = [
    ...state.profiles
      .filter(neonVoice)
      .map((p) => ({ ...p, key: "neon:" + p.key })),
    ...(state.directLive
      ? [{ key: directLive, revision: "owner", name: "OpenAI" }]
      : []),
    ...state.profiles
      .filter((p) => livePrefix(p) !== undefined)
      .sort((a, b) => a.url.localeCompare(b.url)),
  ];
  const [providerId, selectProvider] = useState(providers[0]?.key);
  const provider = providers.find((p) => p.key === providerId);
  const neon = !!provider?.key.startsWith("neon:");
  const [selected, select] = useState(device);
  const server = servers.find((p) => p.key === mcp);
  const [pinned, pin] = useState<Mention[]>();
  const groups =
    pinned ??
    (mentions.length
      ? mentions
      : server && selected
        ? [{ mcp, revision: server.revision, devices: [selected], tools: [] }]
        : []);
  const speechCode =
    prefs.lang === "detect" ? "fa" : languageFor(prefs.lang)?.code;
  const [lang, language] = useState(
    speechCode === "fa" || speechCode === "en"
      ? speechCode
      : document.documentElement.lang,
  );
  const [partial, partialText] = useState("");
  const [wake, setWake] = useState(false),
    [armed, arm] = useState(false);
  const [reports, setReports] = useState(false);
  const memoryKey =
    "relay.voice.note." + JSON.stringify([state.login, providerId, groups]);
  const [note, edit] = useState(""),
    [include, attach] = useState(false);
  useEffect(() => {
    attach(false);
    edit(localStorage.getItem(memoryKey) ?? "");
  }, [memoryKey]);
  const [thinking, think] = useState(false);
  const latest = useRef({ rows, busy, sendAgent, interruptAgent });
  latest.current = { rows, busy, sendAgent, interruptAgent };
  const [status, set] = useState<"idle" | "connecting" | "active" | "ended">(
    "idle",
  );
  const [error, warn] = useState(""),
    [muted, mute] = useState(false),
    [quiet, silence] = useState(false),
    [speaking, speak] = useState(false);
  const [seconds, time] = useState(0),
    [lines, caption] = useState<Line[]>([]),
    [traces, log] = useState<Trace[]>([]);
  const [history, show] = useState(false);
  const [compact, shrink] = useState(false),
    [rate, speed] = useState(1);
  const docked = compact && status === "active";
  const dock = useRef<HTMLDivElement>(null);
  const offset = useRef<{ x: number; y: number } | undefined>(undefined);
  function move(x: number, y: number) {
    const el = dock.current;
    if (!el) return;
    const half = el.offsetWidth / 2;
    el.style.setProperty(
      "--center",
      Math.max(half + 8, Math.min(innerWidth - half - 8, x)) + "px",
    );
    el.style.setProperty(
      "--dock-top",
      Math.max(8, Math.min(innerHeight - el.offsetHeight - 8, y)) + "px",
    );
  }
  useEffect(() => {
    if (!docked) return;
    const chat = document.querySelector(".conversation");
    if (!chat) return;
    const position = () => {
      const r = chat.getBoundingClientRect();
      move(r.x + r.width / 2, 52);
    };
    const watch = new ResizeObserver(position);
    watch.observe(chat);
    position();
    return () => watch.disconnect();
  }, [docked]);
  const wave = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!docked || !wave.current) return;
    const bars = Array.from(wave.current.children) as HTMLElement[];
    const timer = setInterval(() => {
      const sample = muted && !speaking ? 0 : level.current;
      for (let i = 0; i < bars.length - 1; i++)
        bars[i].style.height = bars[i + 1].style.height;
      bars[bars.length - 1].style.height = 2 + Math.min(18, sample * 20) + "px";
    }, 60);
    return () => clearInterval(timer);
  }, [docked, muted, speaking]);
  const level = useRef(0),
    transcript = useRef<HTMLDivElement>(null);
  const call = useRef<Connection | null>(null);
  const active = status === "active",
    open = active || status === "connecting";
  useEffect(() => {
    call.current?.neon?.update();
  }, [rows, busy]);
  const last = traces.at(-1),
    running = traces.some((x) => x.status === "running");
  function microphone(enabled: boolean) {
    const track = call.current?.stream?.getAudioTracks()[0];
    if (!track) return;
    track.enabled = enabled;
    call.current?.neon?.mute(!enabled);
    mute(!enabled);
    if (!enabled) level.current = 0;
  }
  function stop() {
    const s = call.current;
    call.current = null;
    s?.socket?.close();
    s?.neon?.close();
    s?.stream?.getTracks().forEach((x) => x.stop());
    void s?.audio.close();
    level.current = 0;
  }
  useEffect(() => {
    window.addEventListener("pagehide", stop);
    return () => {
      stop();
      window.removeEventListener("pagehide", stop);
    };
  }, []);
  useEffect(() => {
    if (!active) return;
    const start = Date.now();
    const timer = setInterval(
      () => time(Math.floor((Date.now() - start) / 1000)),
      1000,
    );
    return () => clearInterval(timer);
  }, [active]);
  useEffect(() => {
    const el = transcript.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [lines, history]);
  async function start() {
    if (!provider || !groups.length || call.current) return;
    warn("");
    speed(1);
    shrink(false);
    pin(groups);
    arm(false);
    partialText("");
    think(false);
    set("connecting");
    mute(false);
    silence(false);
    speak(false);
    time(0);
    log([]);
    caption([]);
    const disconnected = t(
      "GPT Live could not connect. Check Live WebSocket access and the API key.",
      "ارتباط با GPT Live برقرار نشد. دسترسی WebSocket و کلید سرویس را بررسی کنید.",
    );
    function end(message: string) {
      stop();
      pin(undefined);
      partialText("");
      think(false);
      set("ended");
      warn(message);
      speak(false);
    }
    try {
      const audio = new AudioContext({ sampleRate: 16000 });
      const output = audio.createGain();
      output.connect(audio.destination);
      const s: Connection = { audio, output };
      call.current = s;
      const current = () => call.current === s;
      const fail = (message: string) => {
        if (current()) end(message);
      };
      let next = 0;
      async function capture() {
        try {
          const stream = await navigator.mediaDevices.getUserMedia({
            audio: {
              ...(prefs.mic && prefs.mic !== "default"
                ? { deviceId: { exact: prefs.mic } }
                : {}),
              echoCancellation: true,
              noiseSuppression: true,
              channelCount: 1,
            },
          });
          if (!current()) {
            stream.getTracks().forEach((x) => x.stop());
            return;
          }
          s.stream = stream;
          stream.getAudioTracks()[0].onended = () =>
            fail(t("Microphone disconnected", "اتصال میکروفون قطع شد"));
          await audio.audioWorklet.addModule("/pcm.js");
          if (!current()) return;
          const node = new AudioWorkletNode(audio, "pcm", {
            processorOptions: { live: !neon },
          });
          const meter = audio.createAnalyser();
          meter.fftSize = 1024;
          output.connect(meter);
          const samples = new Float32Array(800);
          node.port.onmessage = (e) => {
            if (!current()) return;
            const pcm = e.data as Int16Array<ArrayBuffer>;
            if (s.neon) {
              if (!stream.getAudioTracks()[0]?.enabled) {
                level.current = 0;
                return;
              }
              let power = 0;
              for (const sample of pcm) power += sample * sample;
              level.current = Math.min(
                1,
                (Math.sqrt(power / pcm.length) * 7) / 32768,
              );
              s.neon.push(pcm);
              return;
            }
            const socket = s.socket;
            if (socket?.readyState !== 1) return;
            if (socket.bufferedAmount > 128000) return fail(disconnected);

            if (next > audio.currentTime) meter.getFloatTimeDomainData(samples);
            else
              for (let i = 0; i < pcm.length; i++) samples[i] = pcm[i] / 32768;
            level.current = Math.min(
              1,
              Math.sqrt(samples.reduce((sum, x) => sum + x * x, 0) / 800) * 7,
            );
            socket.send(pcm);
          };
          audio
            .createMediaStreamSource(stream)
            .connect(node)
            .connect(audio.destination);
          set("active");
        } catch {
          fail(
            t(
              "Allow microphone access and try again.",
              "اجازهٔ دسترسی به میکروفون را بدهید و دوباره تلاش کنید.",
            ),
          );
        }
      }
      if (neon) {
        const id = provider.key.slice("neon:".length);
        await audio.resume();
        if (!current()) return;
        s.neon = neonCall(audio, output, lang, {
          wake: wake ? arm : undefined,
          chat: () => ({
            rows: latest.current.rows,
            busy: latest.current.busy,
            send: (text, key, session) => {
              const input =
                !change && include && note.trim()
                  ? text +
                    "\n\n[Voice preference, for presentation only] " +
                    note.trim()
                  : text;
              return latest.current.sendAgent(
                input,
                key,
                session,
                id,
                groups,
                change,
              );
            },
            interrupt: (key) => {
              if (!change) latest.current.interruptAgent(key);
            },
          }),
          ready: () => void capture(),
          fail: (kind) =>
            fail(
              kind === "model"
                ? t(
                    "Could not load TinyASR. Check downloaded models.",
                    "بارگیری TinyASR ممکن نشد. مدل‌های دانلودشده را بررسی کنید.",
                  )
                : t(
                    "Speech language unclear. Select a language and retry.",
                    "زبان گفتار مشخص نشد. زبان را انتخاب و دوباره تلاش کنید.",
                  ),
            ),
          warn: (kind) =>
            warn(
              kind === "tts"
                ? t(
                    "Speech playback failed. The transcript is still available.",
                    "پخش صدای پاسخ ناموفق بود. متن پاسخ در دسترس است.",
                  )
                : kind === "tool"
                  ? t(
                      "No result from the router tool. Check the MCP connection.",
                      "ابزار روتر نتیجه‌ای برنگرداند. اتصال MCP را بررسی کنید.",
                    )
                  : kind === "review"
                    ? t(
                        "Review the proposed change on screen.",
                        "تغییر پیشنهادی را روی صفحه بررسی کنید.",
                      )
                    : t(
                        "Gemini could not complete this turn. Try again.",
                        "این درخواست در Gemini کامل نشد. دوباره تلاش کنید.",
                      ),
            ),
          partial: (text) => {
            partialText(text);
            if (text) warn("");
          },
          line: (role, text, replace) =>
            caption((old) => [
              ...(replace ? old.slice(0, -1) : old).slice(-59),
              { role, text },
            ]),
          trace: (trace) =>
            log((old) => [
              ...old.filter((x) => x.key !== trace.key).slice(-59),
              trace,
            ]),
          speaking: speak,
          thinking: think,
        });
        return;
      }
      const socket = new WebSocket(
        location.origin.replace(/^http/, "ws") + "/api/live",
      );
      socket.binaryType = "arraybuffer";
      s.socket = socket;

      socket.onclose = (e) =>
        fail(
          e.code === 1000 ? t("Call ended", "تماس پایان یافت") : disconnected,
        );
      socket.onmessage = async ({ data }) => {
        if (!current()) return;
        if (data instanceof ArrayBuffer) {
          if (
            !data.byteLength ||
            data.byteLength % 2 ||
            next - audio.currentTime > 4
          )
            return fail(disconnected);
          const pcm = new Int16Array(data),
            buffer = audio.createBuffer(1, pcm.length, 16000);
          const samples = buffer.getChannelData(0);
          for (let i = 0; i < pcm.length; i++) samples[i] = pcm[i] / 32768;
          const player = audio.createBufferSource();
          player.buffer = buffer;
          player.connect(output);
          next = Math.max(next, audio.currentTime);
          player.start(next);
          next += buffer.duration;
          speak(true);
          player.onended = () => {
            player.disconnect();
            if (current() && audio.currentTime >= next - 0.002) speak(false);
          };
          return;
        }
        const msg = JSON.parse(data);
        if (msg.error) {
          if (msg.error === "response") {
            warn(t("Tool request interrupted.", "درخواست ابزار متوقف شد."));
            return;
          }
          if (msg.error === "unauthorized")
            return fail(
              t(
                "GPT Live authentication failed (HTTP 401). Check the API key for " +
                  provider.name +
                  ".",
                "احراز هویت GPT Live ناموفق بود (HTTP 401). کلید API اتصال «" +
                  provider.name +
                  "» را بررسی کنید.",
              ),
            );
          if (msg.error === "forbidden")
            return fail(
              "url" in provider && livePrefix(provider) === "openai/"
                ? t(
                    "Sotoon rejected WebSocket /v1/live/sessions (HTTP 403). Ask Sotoon about GPT Live access or use a direct OpenAI connection.",
                    "ستون اتصال WebSocket به ‎/v1/live/sessions‎ را رد کرد (HTTP 403). دسترسی GPT Live را از پشتیبانی ستون بپرسید یا از اتصال مستقیم OpenAI استفاده کنید.",
                  )
                : t(
                    "OpenAI rejected GPT Live (HTTP 403). Check Live access for this API project.",
                    "OpenAI اتصال GPT Live را رد کرد (HTTP 403). دسترسی Live پروژهٔ API را بررسی کنید.",
                  ),
            );
          fail(
            msg.error === "scope"
              ? t(
                  "Check the selected devices and connection.",
                  "انتخاب دستگاه‌ها و اتصال را بررسی کنید.",
                )
              : msg.error === "budget"
                ? t(
                    "Check workspace request and spending limits.",
                    "سقف درخواست و هزینهٔ فضای کاری را بررسی کنید.",
                  )
                : disconnected,
          );
          return;
        }
        if (msg.role) {
          warn("");
          caption((old) => {
            const prev = old.at(-1);
            return prev && prev.role === msg.role
              ? [
                  ...old.slice(0, -1),
                  { role: msg.role, text: (prev.text + msg.text).slice(-6000) },
                ]
              : [...old.slice(-59), msg];
          });
          return;
        }
        if (msg.status) {
          log((old) =>
            old.some((x) => x.key === msg.key)
              ? old.map((x) =>
                  x.key === msg.key
                    ? { ...x, ...msg, operation: x.operation }
                    : x,
                )
              : [...old, msg],
          );
          return;
        }
        if (!msg.ready) return;
        await capture();
      };
      socket.onopen = () =>
        socket.send(
          JSON.stringify({
            provider: provider.key,
            revision: provider.revision,
            groups,
            lang,
            change,
          }),
        );
      await audio.resume();
    } catch {
      end(disconnected);
    }
  }
  const title =
    status === "connecting"
      ? t("Connecting…", "در حال اتصال…")
      : active
        ? speaking
          ? t("Relay is speaking", "در حال پاسخ")
          : running
            ? t("Checking your router", "در حال بررسی روتر")
            : thinking
              ? t("Thinking…", "در حال پردازش…")
              : muted
                ? t("Microphone muted", "میکروفون خاموش است")
                : neon && wake && !armed
                  ? t("Say “Hey Relay”", "بگو «هی ریلی»")
                  : t("Listening", "گوش می‌دهم")
        : status === "ended"
          ? t("Disconnected", "تماس قطع شد")
          : t("Talk to your network", "با شبکه‌ات حرف بزن");
  const clock = [Math.floor(seconds / 60), seconds % 60]
    .map((x) => String(x).padStart(2, "0"))
    .join(":");
  const action = (x: Trace) => (
    <span className="live-action" data-status={x.status}>
      {x.status === "running" ? (
        <LoaderCircle className="animate-spin" />
      ) : x.status === "failed" ? (
        <X />
      ) : x.status === "review" ? (
        <ShieldAlert />
      ) : (
        <Check />
      )}
      <bdi>
        {x.device} · {x.operation}
      </bdi>
      <span>
        {
          {
            running: t("Running", "در حال اجرا"),
            done: t("Done", "انجام شد"),
            failed: t("Failed", "ناموفق"),
            review: t("Needs review", "نیاز به تأیید"),
          }[x.status]
        }
      </span>
    </span>
  );
  return (
    <Dialog.Root
      modal={!docked}
      open
      onOpenChange={(v) => {
        if (!v) close();
      }}
    >
      <Dialog.Portal>
        <Dialog.Content
          ref={dock}
          className="live-room"
          data-docked={docked}
          onInteractOutside={(e) => {
            if (docked) e.preventDefault();
          }}
          onEscapeKeyDown={(e) => {
            if (docked) {
              e.preventDefault();
              shrink(false);
            }
          }}
          dir={t("ltr", "rtl")}
          aria-describedby="live-disclosure"
        >
          <header>
            <Dialog.Title>
              <AudioLines />
              Voice Agent
            </Dialog.Title>
            <span dir="ltr">
              {!provider
                ? t("No provider", "بدون سرویس")
                : neon
                  ? "Gemini Neon"
                  : "GPT Live"}
            </span>
            <div>
              {change ? <ShieldAlert /> : <ShieldCheck />}
              {change
                ? t("Preview only", "پیش‌نمایش تغییر")
                : t("Read only", "فقط خواندن")}
            </div>
            {active && (
              <button
                aria-label={t("Minimize call", "کوچک کردن تماس")}
                title={t("Minimize call", "کوچک کردن تماس")}
                onClick={() => {
                  show(false);
                  shrink(true);
                }}
              >
                <Minimize2 />
              </button>
            )}
            <Dialog.Close aria-label={t("Close", "بستن")}>
              <X />
            </Dialog.Close>
          </header>
          <section className="live-stage" data-speaking={speaking}>
            <div className="live-targets">
              {mentions.length || (pinned && pinned.length > 1) ? (
                groups.map((g) => (
                  <span key={g.mcp}>
                    <Router />
                    <bdi>
                      {servers.find((p) => p.key === g.mcp)?.name} ·{" "}
                      {g.devices.join(" · ")}
                    </bdi>
                  </span>
                ))
              ) : (
                <label>
                  <Router />
                  <bdi>{server?.name}</bdi>
                  <FieldSelect
                    label={t("Router", "روتر")}
                    disabled={open}
                    value={selected}
                    onChange={select}
                    options={[
                      ["", t("Select router", "انتخاب روتر")],
                      ...(server?.devices ?? []).map((d): [string, string] => [
                        d,
                        d,
                      ]),
                    ]}
                  />
                </label>
              )}
            </div>
            <div className="live-signal">
              <VoiceOrb
                state={
                  speaking
                    ? "speaking"
                    : running || thinking || status === "connecting"
                      ? "thinking"
                      : active && !muted
                        ? "listening"
                        : "idle"
                }
                level={level}
              />
              <svg aria-hidden="true" viewBox="0 0 400 400">
                <circle cx="200" cy="200" r="155" strokeDasharray="1 9.145" />
                <circle cx="200" cy="200" r="173" opacity=".32" />
                <g className="live-orbit">
                  {[0, 120, 240].map((a) => (
                    <g key={a} transform={"rotate(" + a + " 200 200)"}>
                      <path d="M200 27a173 173 0 0 1 74 16.65" />
                      <circle cx="274" cy="43.65" r="3" fill="currentColor" />
                    </g>
                  ))}
                </g>
              </svg>
            </div>
            <div className="live-caption">
              {active && neon && pinned && (
                <CallMonitor
                  groups={pinned}
                  fa={
                    lang === "fa" ||
                    (lang === "detect" && t("en", "fa") === "fa")
                  }
                  report={
                    reports && !change
                      ? (text) => call.current?.neon?.report(text) ?? false
                      : undefined
                  }
                />
              )}
              <h2 role="status">
                {title}
                {active && (
                  <time aria-hidden dir="ltr">
                    {clock}
                  </time>
                )}
              </h2>
              {active && (partial || lines.length > 0) ? (
                <p dir="auto">{(partial || lines.at(-1)!.text).slice(-170)}</p>
              ) : (
                !open && (
                  <div className="live-options">
                    <FieldSelect
                      label={t("Language", "زبان")}
                      value={lang}
                      onChange={language}
                      options={Object.entries({
                        ...(neon
                          ? { detect: t("Auto-detect", "تشخیص خودکار") }
                          : {}),
                        fa: "فارسی",
                        en: "English",
                      })}
                    />
                    {provider && (
                      <FieldSelect
                        label={t("Voice provider", "سرویس تماس")}
                        value={provider.key}
                        onChange={(v) => {
                          if (lang === "detect" && !v.startsWith("neon:"))
                            language("fa");
                          selectProvider(v);
                          warn("");
                        }}
                        options={providers.map((p) => [
                          p.key,
                          p.name +
                            " · " +
                            (p.key.startsWith("neon:")
                              ? "Gemini Neon"
                              : liveModel),
                        ])}
                      />
                    )}
                  </div>
                )
              )}
              {neon && !open && (
                <>
                  <div className="live-preferences">
                    <label>
                      <input
                        type="checkbox"
                        checked={wake}
                        onChange={(e) => setWake(e.target.checked)}
                      />
                      {t(
                        "Require “Hey Relay” for each turn",
                        "هر فرمان با «هی ریلی»",
                      )}
                    </label>
                    {!change && (
                      <label>
                        <input
                          type="checkbox"
                          checked={reports}
                          onChange={(e) => setReports(e.target.checked)}
                        />
                        {t(
                          "Read new samples after first reply · billed TTS",
                          "خواندن نمونه‌های جدید پس از پاسخ اول با هزینهٔ صدا",
                        )}
                      </label>
                    )}
                  </div>
                  {!change && (
                    <details className="live-note">
                      <summary>
                        {t("Voice memory", "حافظهٔ تماس")}
                        {include ? " ✓" : ""}
                      </summary>
                      <textarea
                        maxLength={400}
                        rows={2}
                        dir="auto"
                        aria-label={t("Voice preference", "ترجیحات صوتی")}
                        value={note}
                        onChange={(e) => edit(e.target.value)}
                      />
                      <label>
                        <input
                          type="checkbox"
                          checked={include}
                          onChange={(e) => attach(e.target.checked)}
                        />
                        {t(
                          "Include in each chat message this call",
                          "در هر پیام این تماس اضافه شود",
                        )}
                      </label>
                      <div>
                        <button
                          disabled={!note.trim()}
                          onClick={() => {
                            localStorage.setItem(memoryKey, note.trim());
                            edit(note.trim());
                          }}
                        >
                          {t("Save on this device", "ذخیره روی این دستگاه")}
                        </button>
                        <button
                          onClick={() => {
                            localStorage.removeItem(memoryKey);
                            edit("");
                            attach(false);
                          }}
                        >
                          {t("Forget", "فراموش کن")}
                        </button>
                      </div>
                    </details>
                  )}
                </>
              )}
              <p id="live-disclosure" hidden={active || !!error}>
                {!provider
                  ? t(
                      "Connect a tool-enabled Sotoon or OpenAI provider in Settings → Providers.",
                      "در تنظیمات ارائه‌دهندگان، ستون یا OpenAI را با پشتیبانی ابزار متصل کنید.",
                    )
                  : neon
                    ? t(
                        "Telegram TinyASR runs locally. Sotoon receives transcripts and selected results for Gemini Neon and Flash TTS. Chat and speech are billed separately.",
                        "گفتار با TinyASR تلگرام روی دستگاه به متن تبدیل می‌شود. متن و نتایج انتخابی برای Gemini Neon و Flash TTS به ستون می‌رود. چت و صدا هزینهٔ جداگانه دارند.",
                      )
                    : t(
                        "Starting shares audio and selected router results with the provider. Usage is billed separately.",
                        "با شروع تماس، صدا و نتیجهٔ ابزارهای روترهای انتخابی به سرویس ارسال می‌شود. تماس هزینهٔ جداگانه دارد.",
                      )}
              </p>
              {error && <p role="alert">{error}</p>}
              {last && (
                <button className="last-action" onClick={() => show(true)}>
                  {action(last)}
                </button>
              )}
              {traces.some((x) => x.status === "review") && (
                <button
                  onClick={() => {
                    stop();
                    close();
                    review();
                  }}
                >
                  {t("End and review changes", "پایان و بررسی تغییرات")}
                </button>
              )}
            </div>
          </section>
          <footer>
            {docked && (
              <>
                <button
                  className="call-move"
                  aria-label={t("Move call", "جابجایی تماس")}
                  onPointerDown={(e) => {
                    const r = dock.current!.getBoundingClientRect();
                    offset.current = {
                      x: e.clientX - r.left - r.width / 2,
                      y: e.clientY - r.top,
                    };
                    e.currentTarget.setPointerCapture(e.pointerId);
                  }}
                  onPointerMove={(e) => {
                    if (
                      offset.current &&
                      e.currentTarget.hasPointerCapture(e.pointerId)
                    )
                      move(
                        e.clientX - offset.current.x,
                        e.clientY - offset.current.y,
                      );
                  }}
                  onKeyDown={(e) => {
                    const r = dock.current!.getBoundingClientRect();
                    const i = [
                      "ArrowUp",
                      "ArrowRight",
                      "ArrowDown",
                      "ArrowLeft",
                    ].indexOf(e.key);
                    if (i < 0) return;
                    e.preventDefault();
                    move(
                      r.left + r.width / 2 + [0, 24, 0, -24][i],
                      r.top + [-24, 0, 24, 0][i],
                    );
                  }}
                >
                  <GripVertical />
                </button>
                <button
                  className="call-expand"
                  aria-label={t("Expand call", "تمام‌صفحه")}
                  title={t("Expand call", "تمام‌صفحه")}
                  onClick={() => shrink(false)}
                >
                  <img src={avatar} alt="" />
                  <Maximize2 />
                </button>
                <span ref={wave} className="call-wave" aria-hidden>
                  {Array.from({ length: 18 }, (_, i) => (
                    <i key={i} />
                  ))}
                </span>
              </>
            )}
            {active && neon && (
              <button
                className="call-speed"
                aria-label={t("Playback speed", "سرعت پخش")}
                onClick={() => {
                  const next = rate === 2 ? 0.75 : rate + 0.25;
                  speed(next);
                  call.current?.neon?.speed(next);
                }}
              >
                {rate}×
              </button>
            )}
            {active && (
              <button
                aria-label={t("Mute microphone", "قطع میکروفون")}
                aria-pressed={muted}
                onClick={() => {
                  microphone(muted);
                }}
              >
                {muted ? <MicOff /> : <Mic />}
              </button>
            )}
            {open ? (
              <button
                className="live-end"
                aria-label={t("End call", "پایان تماس")}
                onClick={close}
              >
                <PhoneOff />
                <span>{t("End call", "پایان تماس")}</span>
              </button>
            ) : (
              <button
                className="live-connect"
                disabled={!provider || !groups.length}
                onClick={start}
              >
                <AudioLines />
                {t("Start call", "شروع تماس")}
              </button>
            )}
            {active && (
              <button
                aria-label={t("Mute speaker", "قطع بلندگو")}
                aria-pressed={quiet}
                onClick={() => {
                  if (call.current) {
                    call.current.neon?.quiet(!quiet);
                    call.current.output.gain.value = quiet ? 1 : 0;
                    silence(!quiet);
                  }
                }}
              >
                {quiet ? <VolumeX /> : <Volume2 />}
              </button>
            )}
            {(active || traces.length > 0 || lines.length > 0) && (
              <button
                aria-label={t("Call activity", "گزارش تماس")}
                onClick={() => {
                  shrink(false);
                  show(!history);
                }}
                aria-expanded={history}
              >
                <Activity />
              </button>
            )}
          </footer>
          {docked && (
            <div className="call-line" aria-live="polite">
              <bdi>
                {title} · {clock}
              </bdi>
              {(partial || last || lines.length > 0) && (
                <span dir="auto">
                  {partial ||
                    (running && last
                      ? last.operation
                      : lines.at(-1)?.text || last?.operation)}
                </span>
              )}
            </div>
          )}
          {history && (
            <section className="live-history">
              <header>
                <b>{t("Call activity", "گزارش تماس")}</b>
                <button
                  aria-label={t("Hide activity", "بستن گزارش")}
                  onClick={() => show(false)}
                >
                  <X />
                </button>
              </header>
              <div ref={transcript}>
                {lines.map((l, i) => (
                  <div key={i}>
                    <small>
                      {l.role === "user" ? t("You", "شما") : "Relay"}
                    </small>
                    <p dir="auto">{l.text}</p>
                  </div>
                ))}
              </div>
              <div>
                {neon && (
                  <EvidenceCharts
                    items={rows
                      .flatMap((row) =>
                        row.evidence.filter((e) =>
                          traces.some(
                            (trace) =>
                              trace.key === row.key + "/" + e.modelCall,
                          ),
                        ),
                      )
                      .reverse()}
                  />
                )}
                {traces.map((x) => (
                  <details key={x.key}>
                    <summary>{action(x)}</summary>
                    <bdi>{x.source}</bdi>
                    <p dir="auto">{x.value}</p>
                  </details>
                ))}
              </div>
            </section>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
