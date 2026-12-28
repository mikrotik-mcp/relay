import { Dialog } from "radix-ui";
import { useState } from "react";
import { useReducedMotion } from "motion/react";
import { X } from "lucide-react";
import { VoiceAgentSession } from "@/components/voice-agents/session";
import { ShimmeringText } from "@/components/voice-agents/elevenlabs/shimmering-text";
import { BarVisualizer } from "@/components/voice-agents/elevenlabs/bar-visualizer";
import { Persona } from "@/components/ai-elements/persona";
import {
  Transcription,
  TranscriptionSegment,
} from "@/components/ai-elements/transcription";
import { Liquid } from "@/components/effects/liquid-gooey";
import { Button as B, useLang } from "../ui";
import { ScrollArea } from "@/components/ui/scroll-area";
import "../../styles/workspace.css";
export type Segment = {
  text: string;
  startSecond: number;
  endSecond: number;
  at: number;
};
export default function Session({
  status,
  stream,
  segments,
  busy,
  reply,
  muted,
  speaker,
  playback,
  setSpeaker,
  mute,
  end,
  close,
}: {
  status: string;
  stream: MediaStream;
  segments: Segment[];
  busy: boolean;
  reply: string;
  muted: boolean;
  speaker: boolean;
  playback: boolean;
  setSpeaker: (v: boolean) => void;
  mute: (v: boolean) => void;
  end: () => void;
  close: () => void;
}) {
  const t = useLang(),
    quiet = useReducedMotion();
  const [copied, mark] = useState(-1);
  const state = muted ? "idle" : busy ? "thinking" : "listening";
  const latest = segments.at(-1);
  const messages = segments.map((s, i) => ({
    id: String(i),
    timestamp: s.at,
    from: { isLocal: true },
    message: s.text,
  }));
  if (reply && latest)
    messages.push({
      id: "answer",
      timestamp: latest.at,
      from: { isLocal: false },
      message: reply,
    });
  return (
    <Dialog.Root
      open
      onOpenChange={(v) => {
        if (!v) close();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="kit-shade" />
        <Dialog.Content
          className="kit kit-compose kit-session"
          aria-describedby={undefined}
        >
          <div className="run-head">
            <Persona state={muted ? "asleep" : state} />
            <Dialog.Title>{t("Voice session", "مکالمه صوتی")}</Dialog.Title>
            <Dialog.Close asChild>
              <B
                size="icon"
                variant="ghost"
                aria-label={t("Minimize", "کوچک کردن")}
              >
                <X />
              </B>
            </Dialog.Close>
          </div>
          <ScrollArea className="run-scroll">
            <div className="run-view kit-stack">
              <VoiceAgentSession
                name="Relay"
                state={state === "idle" ? "listening" : state}
                messages={messages}
                microphoneEnabled={!muted}
                speakerEnabled={speaker && playback}
                playback={playback}
                onMicrophoneChange={(v) => mute(!v)}
                onSpeakerChange={setSpeaker}
                onDisconnect={end}
                statusText={muted ? t("Muted", "بی‌صدا") : status}
              />
              <div className="kit-line">
                {quiet || muted ? (
                  <span>{muted ? t("Muted", "بی‌صدا") : status}</span>
                ) : (
                  <ShimmeringText
                    text={
                      busy
                        ? t("Responding…", "در حال پاسخ…")
                        : t("Listening…", "در حال شنیدن…")
                    }
                  />
                )}
                <BarVisualizer
                  mediaStream={stream}
                  className="kit-volume"
                  barCount={24}
                  state="listening"
                  demo={false}
                />
              </div>
              {segments.length > 0 && (
                <>
                  <small>
                    {copied === -2
                      ? t("Copy unavailable", "کپی در دسترس نیست")
                      : copied < 0
                        ? t(
                            "Select a segment to copy it.",
                            "برای کپی، قطعهٔ متن را انتخاب کنید.",
                          )
                        : t("Copied", "کپی شد")}
                  </small>
                  <Transcription
                    segments={segments}
                    currentTime={latest?.endSecond ?? 0}
                  >
                    {(segment, index) => (
                      <TranscriptionSegment
                        key={index}
                        index={index}
                        segment={segment}
                        onClick={async () => {
                          try {
                            await navigator.clipboard.writeText(segment.text);
                            mark(index);
                          } catch {
                            mark(-2);
                          }
                        }}
                      />
                    )}
                  </Transcription>
                </>
              )}
              <Liquid className="kit-liquid" fill="var(--tint)">
                <Liquid.Item radius={18}>
                  <B variant="ghost" onClick={close}>
                    {t("Back to chat", "بازگشت به چت")}
                  </B>
                </Liquid.Item>
                <Liquid.Item radius={18}>
                  <B variant="ghost" onClick={end}>
                    {t("End session", "پایان مکالمه")}
                  </B>
                </Liquid.Item>
              </Liquid>
            </div>
          </ScrollArea>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
