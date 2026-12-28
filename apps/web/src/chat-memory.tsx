import { useEffect, useState } from "react";
import { Dialog } from "radix-ui";
import { BookMarked, BookmarkPlus, Check, X } from "lucide-react";
import { api, useLang, type State, type Row, type MemoryReceipt } from "./ui";

export type Memo = { row?: Row; suggestion?: boolean };
type Item = { id: number; kind: string; content: string; createdAt: number };

export function MemoryActions({
  row,
  open,
}: {
  row: Row;
  open: (memo: Memo) => void;
}) {
  const t = useLang();
  const draft = row.config.memoryDraft;
  return (
    <div className="memory-actions">
      {draft && !row.config.memoryReceipts?.some((x) => x.suggestion) && (
        <div className="note-preview">
          <strong>
            <BookMarked />
            {t("Suggested memory", "پیشنهاد برای حافظه")} ·{" "}
            <bdi>{row.config.devices[0]}</bdi>
          </strong>
          <p dir="auto">{draft.content}</p>
          <button onClick={() => open({ row, suggestion: true })}>
            {t("Review & save", "بازبینی و ذخیره")}
          </button>
        </div>
      )}
      {row.config.memoryReceipts?.map((r) => (
        <span key={[r.mcp, r.device, r.id, r.suggestion].join(":")}>
          <Check />
          {t("Saved to MCP", "ذخیره در MCP")} ·{" "}
          <bdi>
            {r.device} #{r.id}
          </bdi>
          {(r.retired > 0 || r.conflicts > 0) &&
            t(" · Check previous notes", " · یادداشت‌های قبلی را بررسی کنید")}
        </span>
      ))}
      {row.output && (
        <button onClick={() => open({ row })}>
          <BookmarkPlus />
          {t("Save answer to MCP", "ذخیرهٔ پاسخ در MCP")}
        </button>
      )}
    </div>
  );
}

export function MemoryDialog({
  memo,
  servers,
  mcp,
  device,
  close,
  saved,
}: {
  memo: Memo;
  servers: State["profiles"];
  mcp: string;
  device: string;
  close: () => void;
  saved: (r: MemoryReceipt) => void;
}) {
  const t = useLang(),
    { row, suggestion } = memo;
  const targets = servers.flatMap((p) => {
    const group = row?.config.mentions?.find((g) => g.mcp === p.key);
    const rev = group?.revision ?? row?.config.mcpRevision;
    const devices = row?.config.devices.length
      ? row.config.mentions
        ? (group?.devices ?? [])
        : row.config.mcp === p.key
          ? row.config.devices
          : []
      : p.devices;
    return devices
      .filter((d) => p.devices.includes(d) && (!rev || rev === p.revision))
      .map((d) => ({
        key: [p.key, p.revision, d].join(":"),
        name: p.name,
        device: d,
        mcp: p.key,
        revision: p.revision,
      }));
  });
  const draft = suggestion ? row?.config.memoryDraft : undefined;
  const [selection, select] = useState(() => {
    if (targets.length === 1 && (!row || row.config.devices.length === 1))
      return targets[0].key;
    if (row) return "";
    return targets.find((x) => x.mcp === mcp && x.device === device)?.key ?? "";
  });
  const [content, edit] = useState(draft?.content ?? row?.output ?? "");
  const [kind, choose] = useState<string>(draft?.kind ?? "fact");
  const [items, setItems] = useState<Item[]>(),
    [error, fail] = useState(false),
    [busy, setBusy] = useState(false);
  const [receipt, confirm] = useState<MemoryReceipt>(),
    [refresh, reload] = useState(0);
  const target = targets.find((x) => x.key === selection);
  const args = target && {
    mcp: target.mcp,
    revision: target.revision,
    device: target.device,
  };
  const query = JSON.stringify(args);
  useEffect(() => {
    let active = true;
    setItems(undefined);
    fail(false);
    if (query)
      void api("memory", { ...JSON.parse(query), action: "review" })
        .then((x) => {
          if (active) setItems(x.items);
        })
        .catch(() => {
          if (active) fail(true);
        });
    return () => {
      active = false;
    };
  }, [query, refresh]);
  async function save() {
    if (!args || busy || !items || error) return;
    setBusy(true);
    try {
      const r = await api("memory", {
        ...args,
        action: "save",
        confirmed: true,
        run: row?.key,
        suggestion,
        note: { kind, content },
      });
      saved(r);
      confirm(r);
    } catch {
      fail(true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog.Root open onOpenChange={(v) => !v && !busy && close()}>
      <Dialog.Portal>
        <Dialog.Overlay className="provider-shade" />
        <Dialog.Content
          className="provider-dialog memory-dialog"
          dir={t("ltr", "rtl")}
        >
          <header>
            <Dialog.Title>
              <BookMarked />
              {t("MCP Memory", "حافظهٔ MCP")}
            </Dialog.Title>
            <Dialog.Close disabled={busy} aria-label={t("Close", "بستن")}>
              <X />
            </Dialog.Close>
          </header>
          <Dialog.Description>
            {t(
              "Device notes are shared with others who can access this MCP. Exclude secrets. A conflicting fact may archive an earlier one.",
              "یادداشت دستگاه برای دیگر کاربران مجاز این MCP قابل مشاهده است. اطلاعات محرمانه را حذف کنید. ثبت اطلاعات متناقض ممکن است یادداشت قبلی را بایگانی کند.",
            )}
          </Dialog.Description>
          {receipt ? (
            <div role="status" className="note-preview">
              <strong>
                <Check />
                {t("Saved to MCP", "در MCP ذخیره شد")} ·{" "}
                <bdi>
                  {receipt.device} #{receipt.id}
                </bdi>
              </strong>
              <p dir="auto">{content}</p>
              <small>
                {t("Archived", "بایگانی‌شده")} {receipt.retired} ·{" "}
                {t("Possible conflicts", "تعارض احتمالی")} {receipt.conflicts}
              </small>
              <Dialog.Close>{t("Done", "تمام")}</Dialog.Close>
            </div>
          ) : (
            <>
              <div className="note-target">
                <label>
                  {t("Server & device", "سرور و دستگاه")}
                  <select
                    dir="ltr"
                    disabled={busy}
                    value={target?.key ?? ""}
                    onChange={(e) => select(e.target.value)}
                  >
                    <option disabled value="">
                      {targets.length
                        ? t("Choose device", "انتخاب دستگاه")
                        : t("No matching device", "دستگاه منطبق یافت نشد")}
                    </option>
                    {targets.map((x) => (
                      <option value={x.key} key={x.key}>
                        {x.name} · {x.device}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  {t("Type", "نوع")}
                  <select
                    disabled={busy}
                    value={kind}
                    onChange={(e) => choose(e.target.value)}
                  >
                    {Object.entries({
                      fact: t("Fact", "اطلاعات"),
                      lesson: t("Lesson", "تجربه"),
                      preference: t("Preference", "ترجیح"),
                      constraint: t("Constraint", "محدودیت"),
                      procedure: t("Procedure", "روش اجرا"),
                    }).map(([key, label]) => (
                      <option key={key} value={key}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <label>
                {draft
                  ? t("Suggested note", "یادداشت پیشنهادی")
                  : row
                    ? t("Answer", "پاسخ")
                    : t("Note", "یادداشت")}
                <textarea
                  dir="auto"
                  disabled={busy}
                  value={content}
                  rows={6}
                  onChange={(e) => edit(e.target.value)}
                />
              </label>
              {error ? (
                <div role="alert">
                  {t(
                    "Memory unconfirmed. Check access, remove secrets and review recent notes before retrying.",
                    "حافظه تأیید نشد. دسترسی، اطلاعات حساس و یادداشت‌های اخیر را قبل از تلاش دوباره بررسی کنید.",
                  )}{" "}
                  <button onClick={() => reload((v) => v + 1)}>
                    {t("Reload notes", "بارگیری مجدد")}
                  </button>
                </div>
              ) : (
                target && (
                  <details open={!row}>
                    <summary>
                      {items
                        ? t("Recent notes", "یادداشت‌های اخیر") +
                          " · " +
                          items.length
                        : t("Loading…", "در حال دریافت…")}
                    </summary>
                    {items?.map((x) => (
                      <div key={x.id}>
                        <small>
                          {x.kind} ·{" "}
                          {new Date(x.createdAt).toLocaleDateString(
                            t("en-GB", "fa-IR"),
                          )}
                        </small>
                        <p dir="auto">{x.content}</p>
                      </div>
                    ))}
                  </details>
                )
              )}
              <footer>
                <span dir="ltr" data-over={content.length > 8000}>
                  {content.length} / 8000
                </span>
                <button
                  className="note-save"
                  disabled={
                    busy ||
                    error ||
                    !target ||
                    !items ||
                    !content.trim() ||
                    content.length > 8000
                  }
                  onClick={save}
                >
                  {busy
                    ? t("Saving…", "در حال ذخیره…")
                    : t("Confirm & save", "تأیید و ذخیره")}
                </button>
              </footer>
            </>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
