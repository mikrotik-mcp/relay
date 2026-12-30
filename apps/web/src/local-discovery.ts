import { useEffect, useRef, useState } from "react";
import {
  type ModelRuntime,
  validProviderBase,
} from "../../../packages/core/local-providers";
import { api, type State } from "./ui";

type Server = { url: string; models: string[]; runtime?: ModelRuntime };
// A native server advertises a port. Its suggested OpenAI base is always editable.
export function studioBase(port?: number) {
  return port ? "http://127.0.0.1:" + port + "/v1" : undefined;
}
export function useDiscovery(
  state: State,
  reload: () => Promise<void>,
  detail: string,
) {
  const key = "relay:" + state.login + ":detect";
  const [enabled, enable] = useState(localStorage.getItem(key) !== "false");
  const [address, setAddress] = useState(
    () => localStorage.getItem(key + ":urls")?.split("\n") ?? [""],
  );
  const [found, setFound] = useState<Server[]>();
  const [scanning, scan] = useState(false);
  const [failed, fail] = useState(false);
  const generation = useRef(0);
  const subscription = state.subscription;
  const latest = useRef({
    subscription,
    address,
    reload,
    profiles: state.profiles,
  });
  latest.current = {
    subscription,
    address,
    reload,
    profiles: state.profiles,
  };

  async function detect() {
    if (!enabled || state.role !== "admin") return;
    const { subscription, address, reload, profiles } = latest.current;
    const id = ++generation.current;
    scan(true);
    fail(false);
    let port = subscription?.host?.lmStudioPort;
    if (subscription) {
      try {
        const next = await api("subscription/detect", {});
        if (id !== generation.current) return;
        port = next.host?.lmStudioPort;
        if (
          next.online !== subscription.online ||
          JSON.stringify(next.host) !== JSON.stringify(subscription.host)
        )
          await reload();
      } catch {
        if (id === generation.current) fail(true);
      }
    }
    if (id !== generation.current) return;
    const targets = new Map<string, ModelRuntime | undefined>();
    for (const v of address)
      if (validProviderBase(v.trim())) targets.set(v.trim(), undefined);
    const studio = studioBase(port);
    if (studio) targets.set(studio, "lmstudio");
    for (const p of profiles) targets.delete(p.url);
    const results = await Promise.all(
      Array.from(targets, async ([url, runtime]): Promise<Server | null> => {
        try {
          const { models } = await api("provider-models", {
            url,
            name: "Local",
            adapter: "openai",
            model: "",
            tools: true,
            timeoutMs: 4000,
          });
          return { url, models, runtime };
        } catch {
          return null;
        }
      }),
    );
    if (id === generation.current) setFound(results.filter((r) => r !== null));
    if (id === generation.current) scan(false);
  }
  useEffect(() => {
    if (!enabled || state.role !== "admin" || (detail && detail !== "chatgpt"))
      return;
    void detect();
    // A user can start the host helper or sign in while this page is open.
    const check = () => {
      if (!document.hidden) void detect();
    };
    window.addEventListener("focus", check);
    async function reloadIfLinked() {
      const id = generation.current;
      try {
        const status = await api("subscription/detect", {});
        if (id === generation.current && (status.online || status.host))
          await latest.current.reload();
      } catch {
        if (id === generation.current) fail(true);
      }
    }
    const timer = subscription
      ? window.setInterval(() => {
          const current = latest.current.subscription;
          if (current && !current.online && !current.host && !document.hidden)
            void reloadIfLinked();
        }, 10000)
      : undefined;
    return () => {
      clearInterval(timer);
      generation.current++;
      window.removeEventListener("focus", check);
    };
  }, [enabled, detail, state.login, state.role]);
  function save(arr: string[]) {
    generation.current++;
    scan(false);
    setAddress(arr);
    localStorage.setItem(key + ":urls", arr.join("\n"));
    setFound(undefined);
  }
  function toggle() {
    generation.current++;
    enable(!enabled);
    scan(false);
    setFound(undefined);
    localStorage.setItem(key, String(!enabled));
  }
  return { address, enabled, toggle, found, detect, scanning, save, failed };
}
export type Discovery = ReturnType<typeof useDiscovery>;
