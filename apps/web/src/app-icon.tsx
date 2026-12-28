import { Plug } from "lucide-react";
import { useState } from "react";
import type { State } from "./ui";

export function AppIcon({
  server,
  refresh = 0,
}: {
  server?: State["profiles"][number];
  refresh?: number;
}) {
  const [failed, fail] = useState("");
  const url =
    server && server.key !== "lab"
      ? "/api/apps/" +
        server.key +
        "/icon?v=" +
        server.revision +
        (refresh ? "&refresh=" + refresh : "")
      : "";
  return url && url !== failed ? (
    <img
      className="app-logo"
      alt=""
      src={url}
      loading="lazy"
      onError={() => fail(url)}
    />
  ) : (
    <Plug aria-hidden="true" />
  );
}
