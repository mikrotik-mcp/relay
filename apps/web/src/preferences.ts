import { reads } from "../../../packages/core/catalog";
import { useEffect, useLayoutEffect, useState } from "react";

const defaults = {
  send: "enter",
  sort: "recent",
  previews: true,
  steps: false,
  compact: false,
  accent: "",
  bubbles: "solid",
  backdrop: "default",
  font: "default",
  code: "system",
  size: "normal",
  spacing: "normal",
  reduce: false,
  blur: true,
  hiddenCharts: [] as string[],
};
type Options = typeof defaults;
export function usePreferences() {
  const [values, set] = useState<Options>(() => {
    try {
      const data = JSON.parse(localStorage.getItem("relay:display") || "{}");
      return Object.fromEntries(
        Object.entries(defaults).map(([k, v]) => [
          k,
          k === "hiddenCharts"
            ? reads.filter(
                (tool) => Array.isArray(data[k]) && data[k].includes(tool),
              )
            : typeof data[k] === typeof v
              ? data[k]
              : v,
        ]),
      ) as Options;
    } catch {
      return defaults;
    }
  });
  const [theme, setTheme] = useState<string>(() => {
    const saved = localStorage.getItem("theme");
    return saved === "light" || saved === "dark" ? saved : "system";
  });
  const [fa, setFa] = useState(localStorage.lang === "fa");
  const [system, setSystem] = useState(
    () => matchMedia("(prefers-color-scheme: dark)").matches,
  );
  const dark = theme === "system" ? system : theme === "dark";
  useEffect(() => {
    const mq = matchMedia("(prefers-color-scheme: dark)");
    const change = () => setSystem(mq.matches);
    change();
    mq.addEventListener("change", change);
    return () => mq.removeEventListener("change", change);
  }, []);
  useLayoutEffect(() => {
    localStorage.theme = theme;
    localStorage.lang = fa ? "fa" : "en";
    localStorage.setItem("relay:display", JSON.stringify(values));
    const root = document.documentElement;
    Object.assign(root, {
      lang: localStorage.lang,
      dir: fa ? "rtl" : "ltr",
      className: dark ? "dark" : "light",
    });
    Object.assign(root.dataset, {
      font: values.font,
      code: values.code,
      reduce: values.reduce,
      blur: values.blur,
    });
    root.style.setProperty(
      "--chat-color",
      /^#[a-f0-9]{6}$/i.test(values.accent) ? values.accent : "var(--bubble)",
    );
  }, [values, theme, dark, fa]);
  function update(patch: Partial<Options>) {
    set((current) => ({ ...current, ...patch }));
  }
  return { values, update, theme, setTheme, fa, setFa, dark };
}
export type Preferences = ReturnType<typeof usePreferences>;
