import { useEffect, useRef, useState } from "react";
import { AudioLines, MicOff, Square } from "lucide-react";
import { Button as B, useLang, type Row } from "./ui";
export function Voice({
  rows,
  send,
  interrupt,
  demo,
  busy,
}: {
  rows: Row[];
  busy: boolean;
  send: (text: string, key: string, session: string) => void;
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
  function end() {
    const s = session.current;
    session.current = null;
    attempt.current++;
    lastId.current = "";
    Queue([]);
    utterances.current.clear();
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
    if (!on || !last || !last.config.voice) return;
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
    const msg = new SpeechSynthesisUtterance(sentence);
    msg.voice = voice;
    msg.lang = voice.lang;
    synth.speak(msg);
  }, [on, last?.key, last?.status, last?.output]);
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
    const generation = ++attempt.current;
    O(true);
    let stream: MediaStream | undefined;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true },
      });
      if (generation !== attempt.current) {
        stream.getTracks().forEach((x) => x.stop());
        return;
      }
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
      let id = "";
      ws.onmessage = async (e) => {
        if (session.current?.ws !== ws) return;
        const msg = JSON.parse(e.data);
        if (msg.ready) {
          id = msg.session;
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
              stopPlayback();
            ws.send(e.data);
          };
          audio
            .createMediaStreamSource(stream!)
            .connect(node)
            .connect(audio.destination);
          S(t("Listening…", "در حال شنیدن…"));
        }
        if (!stream?.getAudioTracks()[0]?.enabled) return;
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
          S(msg.text);
          Queue((q) =>
            [...q, { key: msg.utterance, session: id, text: msg.text }].slice(
              -3,
            ),
          );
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
          <AudioLines />
        )}
      </B>
      {status && (
        <small className="voice" role="status">
          {status}
        </small>
      )}
    </>
  );
}
