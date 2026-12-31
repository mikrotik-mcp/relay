import { useNavigate, useRouterState } from "@tanstack/react-router";

// Scope nested tabs to their own key so they never replace the page tab.
export function useUrlTab<T extends string>(
  fallback: T,
  options: readonly T[],
  key = "tab",
  clearOnClose: readonly string[] = [],
) {
  const navigate = useNavigate();
  const raw = useRouterState({
    select: (state) => {
      const value = state.location.search[key];
      return typeof value === "string" ? value : undefined;
    },
  });
  const selected = options.find((id) => id === raw) ?? fallback;
  function select(id: T) {
    if ((!id && !raw) || id === raw || (id && !options.includes(id))) return;
    void navigate({
      to: ".",
      search: (prev) => {
        const next = { ...prev, [key]: id || undefined };
        if (!id) for (const child of clearOnClose) delete next[child];
        return next;
      },
      hash: true,
      resetScroll: false,
    });
  }
  return [selected, select, raw === selected] as const;
}
