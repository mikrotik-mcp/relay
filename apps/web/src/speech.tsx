import { Mic, Volume2, Monitor } from "lucide-react";
import { languageFor } from "./asr";
import { lazy, Suspense, useState } from "react";
import { Input, Button as B, Pick, useLang } from "./ui";

const ModelLibrary = lazy(() => import("./workspace/asr-models"));
const Devices = lazy(() => import("./workspace/devices"));
export const defaults = {
  mic: "",
  rate: 1,
  autoplay: true,
  voice: "",
  engine: "tiny",
  lang: "detect",
  mode: "draft",
  model: "",
  url: "",
};
type Speech = typeof defaults;
function valid(p: Speech, demo: boolean) {
  if (
    [p.mic, p.voice].some(
      (value) => typeof value !== "string" || value.length > 512,
    ) ||
    (!["interface", "en", "fa"].includes(p.lang) &&
      (p.engine !== "tiny" || (p.lang !== "detect" && !languageFor(p.lang)))) ||
    typeof p.autoplay !== "boolean" ||
    ![0.75, 1, 1.25, 1.5, 2].includes(p.rate) ||
    !["draft", "chat"].includes(p.mode)
  )
    return false;
  if (
    p.engine === "tiny" ||
    (!demo && p.engine === "vosk") ||
    (demo && p.engine === "demo")
  )
    return true;
  if (
    !["local", "cloud"].includes(p.engine) ||
    typeof p.url !== "string" ||
    typeof p.model !== "string" ||
    !/^[\w.\-/]{1,120}$/.test(p.model) ||
    !URL.canParse(p.url) ||
    p.url.length > 512
  )
    return false;
  const u = new URL(p.url);
  if (u.username || u.password || u.search || u.hash) return false;
  const local = ["localhost", "127.0.0.1"].includes(u.hostname);
  return p.engine === "local"
    ? local && ["ws:", "wss:"].includes(u.protocol)
    : !local && u.protocol === "wss:";
}

export function preferences(login: string, demo: boolean) {
  try {
    const p = JSON.parse(
      localStorage.getItem("relay:" + login + ":speech") ?? "null",
    );
    const saved = { ...defaults, ...p };
    if (saved.lang === "auto")
      saved.lang = saved.engine === "tiny" ? "fa" : "interface";
    if (p && valid(saved, demo)) return saved as Speech;
  } catch {
    /* Corrupt preferences must never route audio off-device. */
  }
  return defaults;
}

export function SpeechSettings({
  login,
  demo,
}: {
  login: string;
  demo: boolean;
}) {
  const t = useLang();
  const [p, set] = useState(() => preferences(login, demo));
  const [available, ready] = useState(false);
  const [saved, done] = useState(false);
  const custom = ["local", "cloud"].includes(p.engine);
  function edit(fields: Partial<Speech>) {
    done(false);
    set({ ...p, ...fields });
  }
  const engine =
    p.engine === "tiny"
      ? "Telegram TinyASR"
      : custom
        ? p.model || t("Custom model", "مدل دلخواه")
        : p.engine === "demo"
          ? t("Microphone demo", "آزمایش میکروفون")
          : "Vosk";
  return (
    <section className="voice-settings">
      <div className="voice-models">
        <div>
          <div>
            <Mic />
            {t("Speech recognition", "تشخیص گفتار")}
          </div>
          <h3 dir="auto">{engine}</h3>
          <small>
            <Monitor />
            {p.engine === "tiny" || p.engine === "demo"
              ? t("On this device", "روی این دستگاه")
              : p.engine === "cloud"
                ? t("Cloud streaming", "پخش ابری")
                : t("Speech server", "سرور گفتار")}
          </small>
          <div className="voice-choice">
            <Pick
              label={t("Speech model", "مدل گفتار")}
              value={p.engine}
              set={(engine) =>
                edit({
                  engine,
                  url: "",
                  model: "",
                  lang: ["interface", "fa", "en"].includes(p.lang)
                    ? p.lang
                    : "fa",
                })
              }
              options={[
                ["tiny", "Telegram TinyASR · " + t("On device", "روی دستگاه")],
                ["local", t("Custom local model", "مدل محلی دلخواه")],
                ["cloud", t("Custom cloud model", "مدل ابری دلخواه")],
                demo
                  ? ["demo", t("Microphone demo", "آزمایش شبیه‌سازی‌شده")]
                  : ["vosk", t("Server Vosk", "سرور Vosk")],
              ]}
            />
          </div>
        </div>
        <div>
          <div>
            <Volume2 />
            {t("Reply voice", "صدای پاسخ")}
          </div>
          <h3>{t("System speech", "گفتار سیستم")}</h3>
          <small>
            <Monitor />
            {t(
              "Local playback for dictated chat",
              "پخش محلی پاسخ پیام‌های گفتاری",
            )}
          </small>
          <div className="voice-choice">
            <B
              variant="outline"
              onClick={() => document.getElementById("playback")?.focus()}
            >
              {t("Playback settings", "تنظیمات پخش")}
            </B>
          </div>
        </div>
      </div>
      <section className="pref-group">
        <h3>{t("Dictation", "تبدیل گفتار به متن")}</h3>
        <div className="voice-fields stack">
          {p.engine === "tiny" && (
            <>
              <Suspense>
                <ModelLibrary
                  selected={p.lang}
                  select={(lang) => edit({ lang, voice: "" })}
                  ready={ready}
                />
              </Suspense>
              <small dir="ltr">
                <a href="/tinyasr/LICENSE.txt">TinyASR · GPLv3+</a> ·{" "}
                <a href="/tinyasr/Silero.txt">Silero VAD · MIT</a>
              </small>
            </>
          )}
          {custom && (
            <>
              <Input
                label={t("Speech model ID", "شناسهٔ مدل گفتار")}
                value={p.model}
                onChange={(model) => edit({ model })}
              />
              <Input
                label={t("Streaming WebSocket URL", "نشانی وب‌سوکت زنده")}
                placeholder={
                  p.engine === "local"
                    ? "ws://127.0.0.1:2700"
                    : "wss://speech.example.com/asr"
                }
                value={p.url}
                onChange={(url) => edit({ url })}
              />
              <p>
                {t(
                  "Audio streams directly to a trusted Vosk-compatible endpoint. Use a model-specific path without keys or query parameters.",
                  "صدا مستقیماً به سرویس مطمئن سازگار با Vosk فرستاده می‌شود. مسیر مربوط به مدل را بدون کلید و پارامتر وارد کنید.",
                )}
              </p>
              <small>
                {p.engine === "local"
                  ? t(
                      "Only localhost or loopback addresses.",
                      "فقط آدرس محلی همین دستگاه.",
                    )
                  : t(
                      "Cloud requires wss:// and may incur charges.",
                      "سرویس ابری به wss:// نیاز دارد و ممکن است هزینه داشته باشد.",
                    )}
              </small>
            </>
          )}
          {p.engine !== "tiny" && (
            <Pick
              label={t("Speech language", "زبان گفتار")}
              value={p.lang}
              set={(lang) => edit({ lang })}
              options={[
                ["interface", t("Match interface", "همان زبان رابط")],
                ["fa", "فارسی"],
                ["en", "English"],
              ]}
            />
          )}
          <Pick
            label={t("After recognition", "پس از تشخیص")}
            value={p.mode}
            set={(mode) => edit({ mode })}
            options={[
              ["draft", t("Review draft", "بازبینی پیش‌نویس")],
              ["chat", t("Send automatically", "ارسال خودکار")],
            ]}
          />
          <small>
            {t(
              "Saved for your account on this browser. Sending a message shares the text with the selected chat provider.",
              "برای حساب شما در این مرورگر ذخیره می‌شود. با ارسال پیام، متن به سرویس چت انتخابی می‌رسد.",
            )}
          </small>
        </div>
      </section>
      <section className="pref-group">
        <h3 tabIndex={-1} id="playback">
          {t("Spoken replies", "پاسخ‌های صوتی")}
        </h3>
        <div>
          <div className="pref-row">
            <div>
              {t("Read replies aloud", "خواندن پاسخ با صدا")}
              <p>
                {t(
                  "For automatically sent dictation with a matching offline voice. Voice Agent uses its own audio controls.",
                  "برای پیام‌های گفتاری با ارسال خودکار و صدای آفلاین سازگار است. کنترل صدای عامل صوتی جداست.",
                )}
              </p>
            </div>
            <button
              className="pref-switch"
              type="button"
              aria-label={t("Read replies aloud", "خواندن پاسخ با صدا")}
              role="switch"
              aria-checked={p.autoplay}
              onClick={() => edit({ autoplay: !p.autoplay })}
            />
          </div>
          <div className="pref-row">
            {t("Speed", "سرعت")}
            <div dir="ltr" className="voice-rate">
              {[0.75, 1, 1.25, 1.5, 2].map((rate) => (
                <button
                  type="button"
                  key={rate}
                  aria-pressed={p.rate === rate}
                  onClick={() => edit({ rate })}
                >
                  {rate}×
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>
      <Suspense>
        <Devices
          mic={p.mic}
          voice={p.voice}
          lang={p.lang === "interface" ? document.documentElement.lang : p.lang}
          change={edit}
        />
      </Suspense>
      <div className="row">
        <B
          disabled={!valid(p, demo) || (p.engine === "tiny" && !available)}
          onClick={() => {
            localStorage.setItem(
              "relay:" + login + ":speech",
              JSON.stringify(p),
            );
            done(true);
          }}
        >
          {t("Save voice settings", "ذخیره تنظیمات صدا")}
        </B>
        {saved && <span role="status">{t("Saved", "ذخیره شد")}</span>}
      </div>
    </section>
  );
}
