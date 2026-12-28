import type { State } from "./ui";
export type Provider = State["profiles"][number];
export type Selection = {
  key: string;
  model: string;
  disabled: string[];
  hidden: string[];
};
export function choices(login: string): Selection {
  const fallback = { key: "", model: "", disabled: [], hidden: [] };
  try {
    const data = JSON.parse(
      localStorage.getItem("relay:" + login + ":providers") || "null",
    );
    return data &&
      typeof data.key === "string" &&
      typeof data.model === "string" &&
      Array.isArray(data.hidden) &&
      Array.isArray(data.disabled)
      ? data
      : fallback;
  } catch {
    return fallback;
  }
}
export const ids = (p: Provider) =>
  [
    ...new Set([
      p.model,
      ...(p.models ?? []).map((m) => m.id),
      ...(p.discovery?.models ?? []),
    ]),
  ].filter(Boolean);
export function visibleProviders(state: State, prefs: Selection) {
  return state.profiles.flatMap((p) => {
    if (p.adapter === "mcp" || prefs.disabled.includes(p.key)) return [];
    const visible = ids(p).filter(
      (id) => !prefs.hidden.includes(p.key + ":" + id),
    );
    return visible.length
      ? [
          {
            ...p,
            model: visible[0],
            models: p.models?.filter((m) => visible.includes(m.id)),
            discovery: p.discovery
              ? { ...p.discovery, models: visible }
              : undefined,
          },
        ]
      : [];
  });
}
export function preferred(all: Provider[], prefs: Selection) {
  const p = all.find((p) => p.key === prefs.key) ?? all[0];
  return {
    key: p?.key ?? "",
    model:
      p && p.key === prefs.key && ids(p).includes(prefs.model)
        ? prefs.model
        : (p?.model ?? ""),
  };
}
