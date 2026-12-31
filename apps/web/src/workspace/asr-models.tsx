import { ScrollArea } from "@/components/ui/scroll-area";
import { useEffect, useRef, useState } from "react";
import { Check, Download, HardDrive, Trash2, X } from "lucide-react";
import {
  bundled,
  tinyPacks,
  type TinyPack,
} from "../../../../packages/core/tinyasr";
import {
  installedModels,
  languages,
  languageFor,
  languageLabel,
  modelBytes,
  removeModel,
  speechLocale,
} from "../asr";
import { Button as B, Input, Pick, useLang } from "../ui";
import "../../styles/asr.css";

const size = (n: number) => (n / 1048576).toFixed(1) + " MiB";
const normalize = (text: string) =>
  text
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replaceAll("ي", "ی")
    .replaceAll("ك", "ک");
const rows = tinyPacks.map((pack) => {
  const choices = languages
    .filter((l) => l.pack === pack)
    .map(({ key }) => {
      const locale = speechLocale(key);
      const native = new Intl.DisplayNames(locale, { type: "language" }).of(
        locale,
      );
      const en = languageLabel(key, false),
        fa = languageLabel(key, true);
      return { key, en, fa, native };
    });
  return {
    pack,
    choices,
    search: normalize(
      [pack.id, ...choices.flatMap((c) => [c.key, c.native, c.en, c.fa])].join(
        " ",
      ),
    ),
  };
});
export default function ModelLibrary({
  selected,
  select,
  ready,
}: {
  selected: string;
  select: (v: string) => void;
  ready: (v: boolean) => void;
}) {
  const t = useLang(),
    lang = t("en", "fa") === "fa" ? "fa" : "en";
  const [models, setModels] = useState<TinyPack[]>([]);
  const [query, search] = useState(""),
    [only, filter] = useState(false),
    [error, report] = useState("");
  const [busy, working] = useState(""),
    [percent, progress] = useState(0);
  const transfer = useRef<AbortController | null>(null);
  const active = languageFor(selected === "interface" ? lang : selected)?.pack;
  const unavailable = t(
    "Browser storage is unavailable.",
    "فضای ذخیره‌سازی مرورگر در دسترس نیست.",
  );
  useEffect(() => {
    const reload = () =>
      installedModels()
        .then(setModels)
        .catch(() => report(unavailable));
    void reload();
    window.addEventListener("focus", reload);
    return () => {
      window.removeEventListener("focus", reload);
      transfer.current?.abort();
    };
  }, [unavailable]);
  const usable =
    selected === "detect"
      ? models.length > 0
      : !!active && (bundled(active) || models.includes(active));
  useEffect(() => ready(usable), [ready, usable]);
  const options: [string, string][] = [
    ["detect", t("Auto-detect", "تشخیص خودکار")],
    ["interface", t("Match interface", "همان زبان رابط")],
  ];
  for (const { pack, choices } of rows) {
    if (!models.includes(pack) && !bundled(pack) && pack !== active) continue;
    for (const choice of choices)
      options.push([
        choice.key,
        choice[lang] + (choice.key.includes(":") ? " · " + pack.id : ""),
      ]);
  }
  async function update(pack: TinyPack, remove: boolean) {
    if (transfer.current) return;
    if (
      remove &&
      !confirm(
        t(
          "Delete this model from this browser for all these languages?",
          "مدل این زبان‌ها از این مرورگر حذف شود؟",
        ) +
          "\n" +
          pack.codes.map((c) => languageLabel(c, lang === "fa")).join(" · ") +
          "\n" +
          size(pack.bytes),
      )
    )
      return;
    const controller = new AbortController();
    transfer.current = controller;
    working(pack.id);
    progress(0);
    report("");
    try {
      if (remove) await removeModel(pack);
      else await modelBytes(pack, controller.signal, progress);
      setModels(await installedModels());
    } catch (e) {
      if (!controller.signal.aborted)
        report(
          e instanceof DOMException && e.name === "QuotaExceededError"
            ? t(
                "Not enough space. Delete an unused model first.",
                "فضای کافی نیست. یکی از مدل‌های بلااستفاده را حذف کنید.",
              )
            : remove
              ? t("Could not remove the model.", "حذف مدل انجام نشد.")
              : t(
                  "Download or verification failed. Try again.",
                  "دانلود یا بررسی صحت مدل ناموفق بود. دوباره تلاش کنید.",
                ),
        );
    } finally {
      transfer.current = null;
      working("");
    }
  }
  const visible = rows.filter(
    ({ pack, search }) =>
      pack.id === busy ||
      ((!only || models.includes(pack)) &&
        search.includes(normalize(query.trim()))),
  );
  return (
    <>
      <Pick
        label={t("Speech language", "زبان گفتار")}
        value={selected}
        set={select}
        options={options}
      />
      {selected === "detect" ? (
        <small role="status">
          {models.length
            ? t(
                "Each recording starts by identifying the language from your downloaded models.",
                "در شروع هر ضبط، زبان گفتار از بین مدل‌های دانلودشده تشخیص داده می‌شود.",
              )
            : t(
                "Download a model to start automatic detection.",
                "برای تشخیص خودکار، ابتدا یک مدل دانلود کنید.",
              )}
        </small>
      ) : (
        !usable && (
          <small role="status">
            {t(
              "Download the selected model or choose another language.",
              "مدل زبان انتخابی را دانلود یا زبان دیگری انتخاب کنید.",
            )}
          </small>
        )
      )}
      <section className="asr-library" aria-label="TinyASR">
        <div className="asr-title">
          <h3>{t("Language models", "مدل‌های زبان")}</h3>
          <span dir="ltr">
            <HardDrive size={15} />
            {models.length} / {tinyPacks.length} ·{" "}
            {size(models.reduce((sum, m) => sum + m.bytes, 0))}
          </span>
        </div>
        <p>
          {t(
            "Download the models you need and save. Models are shared by users of this browser. Audio stays on this device.",
            "مدل‌های موردنیاز را دانلود و تنظیمات را ذخیره کنید. مدل‌ها بین کاربران این مرورگر مشترک‌اند. صدا روی دستگاه می‌ماند.",
          )}
        </p>
        <div className="asr-tools">
          <Input
            type="search"
            aria-label={t("Search languages", "جستجوی زبان")}
            placeholder={t("Search languages or codes…", "جستجوی زبان یا کد…")}
            value={query}
            onChange={search}
          />
          <B
            type="button"
            variant="outline"
            aria-pressed={only}
            onClick={() => filter(!only)}
          >
            {only && <Check />}
            {t("Downloaded", "دانلودشده")}
          </B>
        </div>
        {error && <p role="alert">{error}</p>}
        <ScrollArea className="asr-list" key={query + only}>
          {!visible.length && <p>{t("No matching models", "مدلی پیدا نشد")}</p>}
          {visible.map(({ pack, choices }) => {
            const installed = models.includes(pack),
              pending = busy === pack.id;
            return (
              <div key={pack.id} className="asr-pack" data-model={pack.id}>
                <div>
                  <div className="asr-langs">
                    {choices.map((c) => (
                      <button
                        key={c.key}
                        type="button"
                        title={c.native + " · " + c.key}
                        aria-pressed={selected === c.key}
                        disabled={!installed && !bundled(pack)}
                        onClick={() => select(c.key)}
                      >
                        {selected === c.key && <Check size={14} />}
                        <bdi>{c[lang]}</bdi>
                      </button>
                    ))}
                  </div>
                  <small>
                    <bdi>
                      {pack.id} · {size(pack.bytes)}
                    </bdi>
                    {installed
                      ? " · " + t("On device", "روی دستگاه")
                      : bundled(pack)
                        ? " · " +
                          t("Loads on first use", "دانلود در اولین استفاده")
                        : ""}
                  </small>
                  {pending && !installed && (
                    <progress value={percent} max={100} aria-label={pack.id} />
                  )}
                </div>
                {pending && !installed ? (
                  <B
                    type="button"
                    variant="ghost"
                    onClick={() => transfer.current?.abort()}
                  >
                    <X />
                    {percent}% {t("Cancel", "لغو")}
                  </B>
                ) : (
                  <B
                    type="button"
                    disabled={!!busy}
                    variant={installed ? "ghost" : "outline"}
                    onClick={() => void update(pack, installed)}
                  >
                    {installed ? (
                      <>
                        <Trash2 />
                        {t("Delete", "حذف")}
                      </>
                    ) : (
                      <>
                        <Download />
                        {t("Download", "دانلود")}
                      </>
                    )}
                  </B>
                )}
              </div>
            );
          })}
        </ScrollArea>
      </section>
    </>
  );
}
