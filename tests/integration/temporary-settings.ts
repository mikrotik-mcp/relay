import { entries } from "../../packages/db";
import {
  defaults,
  replaceSettings,
  serverSettings,
  type ServerSettings,
} from "../../packages/core/server-settings";

// Refuse to overwrite a configured server, even if a test points at the wrong database.
export async function temporarySettings(patch: Partial<ServerSettings>) {
  const current = await serverSettings();
  if (current.revision)
    throw Error("Run against an empty integration database");
  const saved = await replaceSettings({
    ...current,
    settings: { ...defaults, ...patch },
  });
  if (!saved) throw Error("Concurrent settings update");
  return async () => {
    await entries.deleteOne({
      scope: "system",
      kind: "settings",
      key: "runtime",
      "data.revision": saved.revision,
    });
  };
}
