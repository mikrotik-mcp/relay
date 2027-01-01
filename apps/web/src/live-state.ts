import {
  createContext,
  useContext,
  useEffect,
  useState,
  useSyncExternalStore,
  type SetStateAction,
} from "react";

const slot = "relay:live:frames:v1";
const encoder = new TextEncoder();
const bytes = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
function base64(data: Uint8Array) {
  let result = "";
  for (let i = 0; i < data.length; i += 8192)
    result += String.fromCharCode(...data.subarray(i, i + 8192));
  return btoa(result);
}

// Keep only recent views. Neither the session key nor plaintext telemetry goes into storage.
export async function liveSession(login: string, secret?: string) {
  let key: CryptoKey | undefined;
  let views = new Map<string, string>();
  try {
    if (secret && crypto.subtle) {
      key = await crypto.subtle.importKey(
        "raw",
        bytes(secret),
        "AES-GCM",
        false,
        ["encrypt", "decrypt"],
      );
      const saved = sessionStorage.getItem(slot);
      if (saved) {
        const [iv, text] = saved.split(".");
        const raw = await crypto.subtle.decrypt(
          { name: "AES-GCM", iv: bytes(iv) },
          key,
          bytes(text),
        );
        views = new Map(JSON.parse(new TextDecoder().decode(raw)));
      }
    }
  } catch {
    // A previous login's cache cannot be opened in this session.
  }
  let version = 0,
    queued = false;
  async function flush() {
    queued = false;
    if (!key) return;
    const generation = ++version;
    try {
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const data = await crypto.subtle.encrypt(
        { name: "AES-GCM", iv },
        key,
        encoder.encode(JSON.stringify([...views])),
      );
      if (generation === version)
        sessionStorage.setItem(
          slot,
          base64(iv) + "." + base64(new Uint8Array(data)),
        );
    } catch {
      // Private browsing or quota limits can restrict the cache to this document.
    }
  }
  return {
    login,
    read<T>(id: string, initial: T): T {
      const value = views.get(id);
      return value === undefined ? initial : JSON.parse(value);
    },
    save(id: string, value: unknown) {
      const text = JSON.stringify(value);
      if (views.get(id) === text) return;
      views.delete(id);
      if (text !== undefined) views.set(id, text);
      let size = 0,
        count = 0;
      for (const [k, v] of [...views].reverse()) {
        const cost = k.length + v.length;
        if (size + cost > 1_500_000 || ++count > 200) views.delete(k);
        else size += cost;
      }
      if (!queued) {
        queued = true;
        queueMicrotask(flush);
      }
    },
    clear() {
      ++version;
      key = undefined;
      views.clear();
      try {
        sessionStorage.removeItem(slot);
      } catch {}
    },
  };
}

export const LiveSession = createContext<Awaited<
  ReturnType<typeof liveSession>
> | null>(null);

let current:
  { id: string; session: Awaited<ReturnType<typeof liveSession>> } | undefined;
export function clearLiveSession() {
  current?.session.clear();
  current = undefined;
}
export async function restoreLiveSession(
  login: string,
  role: string,
  secret?: string,
) {
  const id = JSON.stringify([login, role, secret]);
  if (current?.id !== id) {
    clearLiveSession();
    current = { id, session: await liveSession(login, secret) };
  }
  return current.session;
}

export function useLiveState<T>(scope: unknown[], initial: T) {
  const session = useContext(LiveSession);
  const id = JSON.stringify(scope);
  const load = () => ({
    id,
    session,
    changed: false,
    value: session ? session.read(id, initial) : initial,
  });
  const [state, set] = useState(load);
  if (state.id !== id || state.session !== session) set(load());
  useEffect(() => {
    if (state.changed) state.session?.save(state.id, state.value);
  }, [state]);
  function update(next: SetStateAction<T>) {
    set((old) => {
      if (old.id !== id || old.session !== session) return old;
      const value =
        typeof next === "function" ? (next as (v: T) => T)(old.value) : next;
      return Object.is(old.value, value)
        ? old
        : { ...old, value, changed: true };
    });
  }
  return [state.value, update] as const;
}

export function useLivePause(...scope: unknown[]) {
  const session = useContext(LiveSession);
  const id = "relay:pause:" + JSON.stringify([session?.login, ...scope]);
  const load = () => {
    try {
      return localStorage.getItem(id) === "1";
    } catch {
      return false;
    }
  };
  const [state, set] = useState(() => ({ id, paused: load() }));
  if (state.id !== id) set({ id, paused: load() });
  return [
    state.paused,
    (paused: boolean) => {
      set({ id, paused });
      try {
        if (paused) localStorage.setItem(id, "1");
        else localStorage.removeItem(id);
      } catch {}
    },
  ] as const;
}

let away = false;
function subscribe(change: () => void) {
  const hide = () => {
    away = true;
    change();
  };
  const show = () => {
    away = false;
    change();
  };
  document.addEventListener("visibilitychange", change);
  window.addEventListener("pagehide", hide);
  window.addEventListener("pageshow", show);
  return () => {
    document.removeEventListener("visibilitychange", change);
    window.removeEventListener("pagehide", hide);
    window.removeEventListener("pageshow", show);
  };
}
export function usePageVisible() {
  return useSyncExternalStore(subscribe, () => !away && !document.hidden);
}
