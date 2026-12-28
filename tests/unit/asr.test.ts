import { test, expect } from "bun:test";
import {
  languages,
  languageFor,
  languageLabel,
  speechLocale,
} from "../../apps/web/src/asr";
import { tinyPacks } from "../../packages/core/tinyasr";

test("TinyASR preserves all pinned model codes and both Norwegian written standards", () => {
  expect(new Set(tinyPacks.map((p) => p.id)).size).toBe(38);
  expect(new Set(tinyPacks.map((p) => p.sha256)).size).toBe(38);
  expect(languages.length).toBe(97);
  expect(new Set(languages.map((l) => l.code)).size).toBe(94);
  expect(new Set(languages.map((l) => l.key)).size).toBe(languages.length);
  const declared =
    "af am ar as az ba be bg bn bs cs da de el en es et fa fi fr gu he hi hr hu hy id is it ja ka kk km kn ko ku ky lo lt lv mk ml mn mr ms my nb nl nn or pa pl pt ro ru si sk sl sq sr sv ta te tg th tk tr tt uk ur uz vi yue zh".split(
      " ",
    );
  const supported = new Set(
    languages.map((l) => speechLocale(l.key).split("-")[0]),
  );
  expect(declared.filter((l) => !supported.has(l))).toEqual([]);
  for (const { key, pack } of languages) {
    expect(languageFor(key)?.pack).toBe(pack);
    expect(languageLabel(key, true)).toBeTruthy();
    expect(languageLabel(key, false)).toBeTruthy();
  }
  expect(languageFor("ar-Gulf")?.pack).toBe(languageFor("ar-EG")?.pack);
  expect(languageFor("fa")?.pack.id).toBe("fa");
  expect(languageFor("en")?.pack.id).toBe("en-fa");
  expect(languageFor("bn")?.pack.id).toBe("bn");
  expect(languageFor("../ar")).toBeUndefined();
});
