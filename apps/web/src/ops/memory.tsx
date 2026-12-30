import { ToolNotice } from "./visuals";
import { LockKeyhole, NotebookPen } from "lucide-react";
import { useState } from "react";
import { api, Button as B, useLang, Input } from "../ui";
import { FieldSelect } from "@/components/ui/field-select";
import type { DeskProps } from "./desk";
import type { Server } from "./incident";
import { Fleet } from "./fleet";
import { categories, networkNote } from "../../../../packages/core/notes";
import { Answer } from "../answer";
export function Memory(props: DeskProps) {
  const t = useLang();
  if (props.state.role !== "admin" || !props.state.policy.memory)
    return (
      <ToolNotice
        icon={LockKeyhole}
        title={t("Memory access restricted", "دسترسی به حافظه محدود است")}
      >
        {t(
          "MCP memory requires an administrator and workspace consent.",
          "حافظهٔ MCP به مدیر و مجوز فضای کاری نیاز دارد.",
        )}
      </ToolNotice>
    );
  return (
    <Fleet {...props} single>
      {(server, [row]) => (
        <Notes server={server} device={row.device} target={props.target} />
      )}
    </Fleet>
  );
}
function Notes({
  server,
  device,
  target,
}: {
  server: Server;
  device: string;
  target: DeskProps["target"];
}) {
  const t = useLang(),
    [text, type] = useState(""),
    [category, pick] = useState<keyof typeof categories>("role"),
    [review, set] = useState(false),
    [items, show] = useState<{ id: number; kind: string; content: string }[]>(),
    [message, say] = useState(""),
    [busy, lock] = useState(false);
  const peers = server.devices.filter((x) => x !== device),
    [peer, select] = useState(peers[0] ?? "");
  const note = networkNote(category, text, peer);
  async function run(save = false) {
    lock(true);
    say("");
    try {
      const r = await api("memory", {
        mcp: server.key,
        revision: server.revision,
        device,
        ...(save
          ? { action: "save", note, confirmed: true }
          : { action: "review" }),
      });
      if (save) {
        type("");
        set(false);
        show(undefined);
        say(
          t("Saved", "ذخیره شد") +
            " #" +
            r.id +
            " · " +
            t("Conflicts", "تعارض") +
            " " +
            r.conflicts,
        );
      } else show(r.items);
    } catch {
      say(
        t(
          "Check MCP memory permissions and content.",
          "دسترسی حافظه و محتوا را بررسی کنید.",
        ),
      );
    } finally {
      lock(false);
    }
  }
  return (
    <div className="op-stack">
      <div className="row flex-wrap">
        <B disabled={busy} onClick={() => run()}>
          {t("Read recent notes", "خواندن یادداشت‌های اخیر")}
        </B>
        <B variant="outline" onClick={() => target(server.key, device)}>
          {t("Chat", "گفت‌وگو")}
        </B>
      </div>
      {items?.length === 0 && (
        <ToolNotice
          icon={NotebookPen}
          title={t("No active notes", "یادداشت فعالی نیست")}
        />
      )}
      {items?.map((n) => (
        <section key={n.id} className="op-panel">
          <b>
            #{n.id} · {n.kind}
          </b>
          <div className="answer">
            <Answer>{n.content}</Answer>
          </div>
        </section>
      ))}
      <section className="op-panel">
        <h3>{device}</h3>
        {review ? (
          <>
            <p dir="auto">{note.content}</p>
            <small>
              {note.kind} · {server.name}
            </small>
            <B disabled={busy} onClick={() => run(true)}>
              {t("Confirm save to MCP memory", "تأیید ذخیره در حافظهٔ MCP")}
            </B>
            <B disabled={busy} onClick={() => set(false)}>
              {t("Back", "بازگشت")}
            </B>
          </>
        ) : (
          <>
            <FieldSelect
              label={t("Category", "دسته")}
              value={category}
              options={Object.keys(categories).map((k, i) => [
                k,
                t(k, ["نقش", "وابستگی", "راهکار", "رویه", "ترجیح"][i]),
              ])}
              onChange={(v) => pick(v as keyof typeof categories)}
            />
            {category === "dependency" && (
              <FieldSelect
                label={t("Depends on", "وابسته به")}
                value={peer}
                options={peers.map((p) => [p, p])}
                onChange={select}
              />
            )}
            <Input
              label={t("Note", "یادداشت")}
              value={text}
              onChange={type}
              maxLength={7600}
            />
            <B
              disabled={
                !text.trim() || busy || (category === "dependency" && !peer)
              }
              onClick={() => set(true)}
            >
              {t("Review", "بازبینی")}
            </B>
          </>
        )}
        <output>{message}</output>
      </section>
    </div>
  );
}
