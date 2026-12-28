import {
  tinyPacks,
  bundled,
  type TinyPack,
} from "../../../packages/core/tinyasr";

// Keep existing fa/en settings. Only an alternate decoder for the same language needs a prefix.
export const languages = tinyPacks.flatMap((pack) =>
  pack.codes.map((code) => ({
    pack,
    code,
    key:
      tinyPacks.find((p) => p.codes.includes(code)) === pack
        ? code
        : pack.id + ":" + code,
  })),
);
// Prefer the catalog's primary decoder when two installed packs share a code.
export function detectionLanguages(packs: TinyPack[]) {
  const choices = new Map<string, (typeof languages)[number]>();
  for (const language of languages)
    if (packs.includes(language.pack) && !choices.has(language.code))
      choices.set(language.code, language);
  return choices;
}

export const languageFor = (key: string) =>
  languages.find((l) => l.key === key);

const locales: Record<string, string> = {
  "ar-Levantine": "ar",
  "ar-Gulf": "ar",
  "uz-Latin-Russian": "uz-Latn",
  "ku-Sorani": "ckb",
  "ku-Kurmanji": "ku",
  sr_latn: "sr-Latn",
  "no-Bokmål": "nb",
  "no-Nynorsk": "nn",
};
export function speechLocale(key: string) {
  const code = languageFor(key)?.code ?? key;
  return locales[code] ?? code;
}
export function localVoice(tag: string, key: string) {
  const locale = speechLocale(key).toLowerCase();
  return tag.toLowerCase().split(/[-_]/)[0] === locale.split("-")[0];
}
const names: Record<string, [string, string]> = {
  "ar-Levantine": ["Levantine Arabic", "عربی شامی"],
  "ar-Gulf": ["Gulf Arabic", "عربی خلیج فارس"],
  "uz-Latin-Russian": ["Uzbek (Latin + Russian)", "ازبکی (لاتین و روسی)"],
  "ku-Kurmanji": ["Kurdish (Kurmanji)", "کردی کرمانجی"],
  "ku-Sorani": ["Kurdish (Sorani)", "کردی سورانی"],
  "no-Bokmål": ["Norwegian Bokmål", "نروژی بوکمول"],
  "no-Nynorsk": ["Norwegian Nynorsk", "نروژی نینورسک"],
  sr: ["Serbian (Cyrillic)", "صربی (سیریلیک)"],
};
const display = ["en", "fa"].map(
  (locale) =>
    new Intl.DisplayNames(locale, {
      type: "language",
      languageDisplay: "standard",
    }),
);
export function languageLabel(key: string, fa: boolean) {
  const code = languageFor(key)?.code ?? key,
    index = fa ? 1 : 0;
  return names[code]?.[index] ?? display[index].of(speechLocale(key)) ?? code;
}

const store = () => caches.open("relay-tinyasr-v1");
const url = (pack: TinyPack) => "/tinyasr/weights/" + pack.sha256;
export async function installedModels() {
  const keys = new Set(
    (await (await store()).keys()).map((r) => new URL(r.url).pathname),
  );
  return tinyPacks.filter((pack) => keys.has(url(pack)));
}
export async function removeModel(pack: TinyPack) {
  await (await store()).delete(url(pack));
}
export async function modelBytes(
  pack: TinyPack,
  signal: AbortSignal,
  progress?: ((percent: number) => void) | "cached",
) {
  const key = url(pack);
  const auto = !progress && bundled(pack);
  // Built-in dictation can still run when private browsing disables persistent storage.
  const cache = await store().catch((error) => {
    if (!auto) throw error;
  });
  const saved = await cache?.match(key);
  let bytes: ArrayBuffer;
  if (saved) bytes = await saved.arrayBuffer();
  else {
    // Only the two bundled files may be loaded automatically on first dictation.
    if (progress === "cached" || (!progress && !bundled(pack)))
      throw Error("missing");
    const source = bundled(pack)
      ? "/tinyasr/" + pack.id + ".bin"
      : "/api/tinyasr/" + pack.id;
    const response = await fetch(source, { cache: "no-store", signal });
    if (!response.ok || !response.body) throw Error("download");
    const reader = response.body.getReader(),
      data = new Uint8Array(pack.bytes);
    let length = 0,
      previous = -1;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (length + value.length > data.length) {
        await reader.cancel();
        throw Error("size");
      }
      data.set(value, length);
      length += value.length;
      const percent = Math.floor((100 * length) / data.length);
      if (percent !== previous) progress?.(percent);
      previous = percent;
    }
    if (length !== pack.bytes) throw Error("size");
    bytes = data.buffer;
  }
  signal.throwIfAborted();
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  if (
    bytes.byteLength !== pack.bytes ||
    Array.from(digest, (x) => x.toString(16).padStart(2, "0")).join("") !==
      pack.sha256
  ) {
    if (saved) await cache?.delete(key);
    throw Error("integrity");
  }
  signal.throwIfAborted();
  if (!saved && cache) {
    await cache.put(key, new Response(bytes)).catch((error) => {
      if (!auto) throw error;
    });
    if (signal.aborted) {
      await cache.delete(key);
      signal.throwIfAborted();
    }
  }
  return bytes;
}
