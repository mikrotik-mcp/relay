import { useEffect, useRef, useState } from "react";
import { AudioLines, MicOff, Square } from "lucide-react";
import { Button as B, useLang, type Row } from "./ui";
export function Voice({
  rows,
  send,
  interrupt,
  demo,
}: {
  rows: Row[];
  send: (text: string) => void;
  interrupt: () => void;
  demo: boolean;
}) {
  const t = useLang();
  const [on, O] = useState(false),
    [muted, M] = useState(false),
    [status, S] = useState("");
  const session = useRef<{
    audio: AudioContext;
    stream: MediaStream;
    ws: WebSocket;
  } | null>(null);
  const callbacks = useRef({ send, interrupt });
  callbacks.current = { send, interrupt };
  const awaiting = useRef(false),
    last = rows.at(-1);
  function end() {
    const s = session.current;
    session.current = null;
    awaiting.current = false;
    s?.ws.close();
    s?.stream.getTracks().forEach((x) => x.stop());
    void s?.audio.close();
    window.speechSynthesis?.cancel();
    O(false);
    M(false);
    S("");
  }
  useEffect(() => () => end(), []);
  useEffect(() => {
    if (!on || !awaiting.current || !last || last.status === "running") return;
    awaiting.current = false;
    if (last.status !== "done" || !last.output) return;
    const synth = window.speechSynthesis,
      lang = document.documentElement.lang;
    const voice = synth
      ?.getVoices()
      .find((v) => v.localService && v.lang.startsWith(lang));
    if (!voice) {
      S(
        t("No local voice. Text only.", "صدای محلی موجود نیست. پاسخ متنی است."),
      );
      return;
    }
    const msg = new SpeechSynthesisUtterance(last.output.slice(0, 2000));
    msg.voice = voice;
    msg.lang = voice.lang;
    synth.speak(msg);
  }, [last?.key, last?.status]);
  async function begin() {
    if (
      !confirm(
        demo
          ? t(
              "Microphone demo sends one synthetic CPU question. Speech is simulated.",
              "دموی میکروفون یک پرسش آزمایشی CPU می‌فرستد. تشخیص گفتار شبیه‌سازی شده است.",
            )
          : t(
              "Stream audio to your configured Vosk server?",
              "صدا به سرور Vosk تنظیم‌شده ارسال شود؟",
            ),
      )
    )
      return;
    O(true);
    let stream: MediaStream | undefined;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true },
      });
      const audio = new AudioContext({ sampleRate: 16000 });
      const ws = new WebSocket(
        location.origin.replace(/^http/, "ws") +
          "/api/voice/" +
          document.documentElement.lang,
      );
      session.current = { stream, audio, ws };
      ws.onclose = () => {
        if (session.current?.ws === ws) {
          end();
          S(
            t(
              "Disconnected. Tap to reconnect.",
              "قطع شد. برای اتصال دوباره بزنید.",
            ),
          );
        }
      };
      ws.onmessage = async (e) => {
        const msg = JSON.parse(e.data);
        if (msg.ready) {
          await audio.audioWorklet.addModule("/pcm.js");
          const node = new AudioWorkletNode(audio, "pcm");
          node.port.onmessage = (e) => {
            if (
              !stream?.getAudioTracks()[0]?.enabled ||
              ws.readyState !== 1 ||
              ws.bufferedAmount > 64000
            )
              return;
            if (
              (e.data as Int16Array).some((n) => Math.abs(n) > 4500) &&
              window.speechSynthesis?.speaking
            )
              window.speechSynthesis.cancel();
            ws.send(e.data);
          };
          audio
            .createMediaStreamSource(stream!)
            .connect(node)
            .connect(audio.destination);
          S(t("Listening…", "در حال شنیدن…"));
        }
        if (msg.partial) {
          window.speechSynthesis?.cancel();
          if (awaiting.current) callbacks.current.interrupt();
          S(msg.partial);
        }
        if (msg.text?.trim()) {
          S(msg.text);
          awaiting.current = true;
          callbacks.current.send(msg.text);
        }
      };
    } catch {
      stream?.getTracks().forEach((t) => t.stop());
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
          onClick={() => {
            session.current?.stream
              .getAudioTracks()
              .forEach((x) => (x.enabled = muted));
            M(!muted);
          }}
        >
          <MicOff />
        </B>
      )}
      <B
        type="button"
        size="icon"
        variant="ghost"
        aria-label={
          on ? t("End voice", "پایان مکالمه") : t("Voice", "مکالمه صوتی")
        }
        onClick={on ? end : begin}
      >
        {on ? <Square /> : <AudioLines />}
      </B>
      {status && (
        <small className="voice" role="status">
          {status}
        </small>
      )}
    </>
  );
}
