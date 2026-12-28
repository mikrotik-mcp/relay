import { localVoice } from "../asr";
import { useEffect, useRef, useState } from "react";
import {
  MicSelector,
  MicSelectorTrigger,
  MicSelectorContent,
  MicSelectorItem,
  MicSelectorList,
  MicSelectorLabel,
  MicSelectorValue,
} from "@/components/ai-elements/mic-selector";
import {
  VoiceSelector,
  VoiceSelectorTrigger,
  VoiceSelectorContent,
  VoiceSelectorInput,
  VoiceSelectorList,
  VoiceSelectorItem,
  VoiceSelectorName,
} from "@/components/ai-elements/voice-selector";
import { VoicePicker } from "@/components/voice-agents/elevenlabs/voice-picker";
import {
  AudioPlayer,
  AudioPlayerElement,
  AudioPlayerControlBar,
  AudioPlayerPlayButton,
  AudioPlayerTimeDisplay,
  AudioPlayerMuteButton,
} from "@/components/ai-elements/audio-player";
import {
  ScrubBarContainer,
  ScrubBarTrack,
  ScrubBarProgress,
  ScrubBarThumb,
  ScrubBarTimeLabel,
} from "@/components/voice-agents/elevenlabs/scrub-bar";
import { BarVisualizer } from "@/components/voice-agents/elevenlabs/bar-visualizer";
import { Button as B, useLang } from "../ui";

export default function Devices({
  mic,
  voice,
  lang,
  change,
}: {
  mic: string;
  voice: string;
  lang: string;
  change: (p: { mic?: string; voice?: string }) => void;
}) {
  const t = useLang();
  const [voices, load] = useState<SpeechSynthesisVoice[]>([]),
    [dialog, set] = useState(false);
  useEffect(() => {
    const refresh = () =>
      load(
        window.speechSynthesis
          ?.getVoices()
          .filter((v) => v.localService && localVoice(v.lang, lang)) ?? [],
      );
    refresh();
    window.speechSynthesis?.addEventListener("voiceschanged", refresh);
    return () =>
      window.speechSynthesis?.removeEventListener("voiceschanged", refresh);
  }, [lang]);
  const label = t("System default", "پیش‌فرض سیستم");
  const options = [
    { name: label, voiceId: "default" },
    ...voices.map((v) => ({ name: v.name, voiceId: v.voiceURI })),
  ];
  const selected = options.find((v) => v.voiceId === voice) ?? options[0];
  const mobile = matchMedia("(max-width:640px)").matches;
  return (
    <div className="kit kit-stack speech-devices">
      <h3>{t("Microphone", "میکروفون")}</h3>
      {navigator.mediaDevices && (
        <MicSelector
          value={mic || "default"}
          onValueChange={(v) => change({ mic: v ?? "" })}
        >
          <MicSelectorTrigger>
            <MicSelectorValue>
              {mic && mic !== "default" ? undefined : label}
            </MicSelectorValue>
          </MicSelectorTrigger>
          <MicSelectorContent>
            <MicSelectorList>
              {(devices) => (
                <>
                  <MicSelectorItem value="default">{label}</MicSelectorItem>
                  {devices
                    .filter((d) => d.deviceId && d.deviceId !== "default")
                    .map((d) => (
                      <MicSelectorItem key={d.deviceId} value={d.deviceId}>
                        <MicSelectorLabel device={d} />
                      </MicSelectorItem>
                    ))}
                </>
              )}
            </MicSelectorList>
          </MicSelectorContent>
        </MicSelector>
      )}
      <Sample key={mic} mic={mic} />
      <h3>{t("Local playback voice", "صدای محلی پاسخ")}</h3>
      {lang === "detect" ? (
        <small>
          {t(
            "Playback follows the detected language when a local voice is available.",
            "در صورت وجود صدای محلی، پاسخ به زبان تشخیص‌داده‌شده خوانده می‌شود.",
          )}
        </small>
      ) : mobile ? (
        <VoiceSelector open={dialog} onOpenChange={set}>
          <VoiceSelectorTrigger asChild>
            <B variant="outline">{selected.name}</B>
          </VoiceSelectorTrigger>
          <VoiceSelectorContent title={t("Voice", "صدا")}>
            <VoiceSelectorInput placeholder={t("Search", "جستجو")} />
            <VoiceSelectorList>
              {options.map((v) => (
                <VoiceSelectorItem
                  key={v.voiceId}
                  value={v.name + " " + v.voiceId}
                  onSelect={() => {
                    change({ voice: v.voiceId });
                    set(false);
                  }}
                >
                  <VoiceSelectorName>{v.name}</VoiceSelectorName>
                </VoiceSelectorItem>
              ))}
            </VoiceSelectorList>
          </VoiceSelectorContent>
        </VoiceSelector>
      ) : (
        <VoicePicker
          voices={options}
          value={selected.voiceId}
          onValueChange={(voice) => change({ voice })}
        />
      )}
      {lang !== "detect" && !voices.length && (
        <small>
          {t(
            "No offline voice installed for this language. Responses will be text only.",
            "صدای آفلاین برای این زبان نصب نشده است. پاسخ متنی خواهد بود.",
          )}
        </small>
      )}
    </div>
  );
}

function Sample({ mic }: { mic: string }) {
  const t = useLang();
  const [player, set] = useState(""),
    [time, seek] = useState(0),
    [length, duration] = useState(0);
  const [active, record] = useState(false),
    [error, fail] = useState(false),
    [stream, show] = useState<MediaStream>();
  const audio = useRef<HTMLAudioElement>(null);
  useEffect(() => {
    if (!active) return;
    let valid = true,
      live: MediaStream | undefined,
      rec: MediaRecorder | undefined,
      timer: ReturnType<typeof setTimeout>;
    const stop = () => live?.getTracks().forEach((x) => x.stop());
    async function capture() {
      live = await navigator.mediaDevices.getUserMedia({
        audio: mic && mic !== "default" ? { deviceId: { exact: mic } } : true,
      });
      if (!valid) {
        stop();
        return;
      }
      show(live);
      rec = new MediaRecorder(live);
      const start = performance.now();
      rec.ondataavailable = ({ data }) => {
        if (valid && !data.size) fail(true);
        if (valid && data.size) {
          set(URL.createObjectURL(data));
          duration((performance.now() - start) / 1000);
          seek(0);
        }
      };
      rec.onstop = () => {
        stop();
        if (valid) record(false);
      };
      rec.onerror = () => {
        if (valid) {
          fail(true);
          record(false);
        }
      };
      rec.start();
      timer = setTimeout(() => rec?.stop(), 5000);
    }
    capture().catch(() => {
      stop();
      if (valid) {
        fail(true);
        record(false);
      }
    });
    return () => {
      valid = false;
      clearTimeout(timer);
      if (rec?.state === "recording") rec.stop();
      stop();
    };
  }, [active, mic]);
  useEffect(
    () => () => {
      if (player) URL.revokeObjectURL(player);
    },
    [player],
  );
  return (
    <>
      <div className="kit-line">
        <B
          variant="outline"
          onClick={() => {
            fail(false);
            set("");
            record(!active);
          }}
        >
          {active
            ? t("Cancel test", "لغو آزمایش")
            : t("Record a 5s test", "ضبط آزمایشی ۵ ثانیه‌ای")}
        </B>
        <small>
          {t(
            "Stays in this tab until you leave.",
            "فقط تا خروج از این صفحه در مرورگر می‌ماند.",
          )}
        </small>
      </div>
      {error && (
        <p role="alert">
          {t("Microphone test unavailable", "آزمایش میکروفون در دسترس نیست")}
        </p>
      )}
      {active && stream && (
        <BarVisualizer
          className="h-14"
          mediaStream={stream}
          state="listening"
          demo={false}
        />
      )}
      {player && (
        <div dir="ltr">
          <AudioPlayer>
            <AudioPlayerElement
              ref={audio}
              src={player}
              onTimeUpdate={(e) => seek(e.currentTarget.currentTime)}
            />
            <AudioPlayerControlBar>
              <AudioPlayerPlayButton />
              <AudioPlayerTimeDisplay />
              <AudioPlayerMuteButton />
            </AudioPlayerControlBar>
          </AudioPlayer>
          <ScrubBarContainer
            duration={length}
            value={time}
            onScrub={(v) => {
              if (audio.current) audio.current.currentTime = v;
            }}
          >
            <ScrubBarTrack
              tabIndex={0}
              aria-label={t("Seek", "موقعیت پخش")}
              onKeyDown={(e) => {
                if (
                  audio.current &&
                  ["ArrowRight", "ArrowLeft"].includes(e.key)
                ) {
                  e.preventDefault();
                  audio.current.currentTime = Math.max(
                    0,
                    Math.min(length, time + (e.key === "ArrowRight" ? 1 : -1)),
                  );
                }
              }}
            >
              <ScrubBarProgress />
              <ScrubBarThumb />
            </ScrubBarTrack>
            <ScrubBarTimeLabel time={length} />
          </ScrubBarContainer>
        </div>
      )}
    </>
  );
}
