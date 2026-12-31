import { LibraryBig } from "lucide-react";
import {
  parseSkill,
  skillFile,
  type Definition,
} from "../../../packages/core/skill-file";
import { download } from "./ui";
import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogTitle,
} from "@/components/ai-elements/_ui/dialog";
import { TextArea } from "@/components/affect/text-area";
import { TextField } from "@/components/affect/text-field";
import { FieldCheckbox } from "@/components/ui/field-checkbox";
import { ScrollArea } from "@/components/ui/scroll-area";
import { reads } from "../../../packages/core/catalog";
import {
  Activity,
  Cable,
  Route,
  ShieldCheck,
  Settings2,
  Blocks,
  Download,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import { api, Button as B, Input, Pick, useLang, type State } from "./ui";

const icons: Record<string, typeof Blocks> = {
  system: Activity,
  links: Cable,
  routes: Route,
  vpn: ShieldCheck,
  config: Settings2,
};

type Skill = State["skills"][number];

function SkillEditor({
  skill,
  close,
  saved,
}: {
  skill?: Skill;
  close: () => void;
  saved: () => void;
}) {
  const t = useLang();
  const [name, setName] = useState(skill?.name ?? "");
  const [instruction, setInstruction] = useState(skill?.instruction ?? "");
  const [tools, select] = useState<Skill["tools"]>(skill?.tools ?? []);
  const [busy, saving] = useState(false),
    [error, fail] = useState("");
  const [path, url] = useState(""),
    [preview, show] = useState<Definition & { version?: string }>(),
    [history, versions] = useState<Definition[]>([]);
  async function load(file?: File) {
    try {
      if (file && file.size > 16000) throw Error();
      show(
        parseSkill(
          file ? await file.text() : (await api("skill-file", { path })).text,
        ),
      );
      fail("");
    } catch {
      show(undefined);
      fail(
        t(
          "Invalid SKILL.md or unsupported tool.",
          "فایل نامعتبر یا ابزار پشتیبانی‌نشده است.",
        ),
      );
    }
  }
  const valid =
    name.trim() && instruction.trim() && tools.length > 0 && tools.length <= 8;
  async function submit() {
    if (!valid || busy) return;
    saving(true);
    fail("");
    try {
      const definition = { name, instruction, tools };
      if (skill)
        await api(
          "skills/" + skill.id,
          { version: skill.version, definition },
          "PUT",
        );
      else await api("skills", definition);
      saved();
    } catch (e) {
      fail(
        e instanceof Error && e.message === "409"
          ? skill
            ? t(
                "This version has changed. Refresh before editing.",
                "نسخه تغییر کرده است. پیش از ویرایش صفحه را تازه کنید.",
              )
            : t(
                "Your library is full. Delete a personal skill first.",
                "کتابخانه پر است. ابتدا یک مهارت شخصی را حذف کنید.",
              )
          : t(
              "Could not save this skill. Try again.",
              "ذخیرهٔ مهارت انجام نشد. دوباره تلاش کنید.",
            ),
      );
      saving(false);
    }
  }
  return (
    <Dialog
      open
      onOpenChange={(v) => {
        if (!v && !busy) close();
      }}
    >
      <DialogContent
        className="field-dialog skill-editor"
        showCloseButton={!busy}
        aria-describedby={undefined}
      >
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <DialogTitle>
            {skill
              ? t("Edit skill", "ویرایش مهارت")
              : t("Add skill", "افزودن مهارت")}
          </DialogTitle>
          <details>
            <summary>SKILL.md · GitHub · {t("Versions", "نسخه‌ها")}</summary>
            <input
              type="file"
              aria-label="SKILL.md"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void load(f);
              }}
            />
            <Input
              label="raw.githubusercontent.com / SKILL.md"
              value={path}
              onChange={url}
            />
            <B type="button" disabled={!path} onClick={() => load()}>
              {t("Check GitHub file", "بررسی فایل گیت‌هاب")}
            </B>
            {skill && (
              <B
                type="button"
                onClick={() =>
                  api("skills/" + skill.id + "/versions")
                    .then(versions)
                    .catch(() => fail("Unavailable"))
                }
              >
                {t("Earlier versions", "نسخه‌های قبل")}
              </B>
            )}
            {history.map((h, i) => (
              <B type="button" key={i} onClick={() => show(h)}>
                v{(skill?.version ?? 0) - history.length + i}
              </B>
            ))}
            {preview && (
              <div className="stack">
                <b>
                  {preview.name} · {preview.version}
                </b>
                <p dir="auto">{preview.instruction}</p>
                <code>{preview.tools.join(", ")}</code>
                <B
                  type="button"
                  onClick={() => {
                    setName(preview.name);
                    setInstruction(preview.instruction);
                    select(preview.tools);
                    show(undefined);
                  }}
                >
                  {t("Load into editor", "بارگذاری در ویرایشگر")}
                </B>
              </div>
            )}
          </details>
          <TextField
            autoFocus
            required
            label={t("Skill name", "نام مهارت")}
            value={name}
            onChange={(e) => setName(e.currentTarget.value)}
            maxLength={100}
            dir="auto"
            placeholder={t("Morning router check", "بررسی صبحگاهی روتر")}
          />
          <TextArea
            required
            label={t("Instructions", "دستورالعمل")}
            value={instruction}
            onChange={(e) => setInstruction(e.currentTarget.value)}
            minRows={3}
            maxRows={6}
            maxLength={4000}
            counter
            dir="auto"
            placeholder={t(
              "Compare memory use across routers and highlight missing readings.",
              "مصرف حافظهٔ روترها را مقایسه کن و داده‌های ناموجود را مشخص کن.",
            )}
          />
          <small>
            {t(
              "Instructions go to the selected model when used. Leave out passwords and keys.",
              "هنگام استفاده، دستورالعمل به مدل انتخابی ارسال می‌شود. رمز یا کلید وارد نکنید.",
            )}
          </small>
          <fieldset>
            <legend>
              {t("Read-only MCP tools", "ابزارهای فقط خواندنی MCP")}{" "}
              <bdi>{tools.length} / 8</bdi>
            </legend>
            <small>
              {t(
                "Select at least one. Each runs once per router, up to 8 reads per message.",
                "حداقل یک ابزار انتخاب کنید. هر ابزار روی هر روتر یک‌بار اجرا می‌شود. سقف هر پیام ۸ خواندن است.",
              )}
            </small>
            <ScrollArea className="skill-choices">
              <div dir="ltr">
                {reads.map((tool) => (
                  <FieldCheckbox
                    key={tool}
                    label={tool}
                    checked={tools.includes(tool)}
                    disabled={
                      busy || (!tools.includes(tool) && tools.length >= 8)
                    }
                    onChange={(e) =>
                      select(
                        e.currentTarget.checked
                          ? [...tools, tool]
                          : tools.filter((x) => x !== tool),
                      )
                    }
                  />
                ))}
              </div>
            </ScrollArea>
          </fieldset>
          {error && <p role="alert">{error}</p>}
          <div className="row">
            <B type="submit" disabled={!valid || busy}>
              {skill
                ? t("Save changes", "ذخیره تغییرات")
                : t("Create and install", "ساخت و نصب")}
            </B>
            <B type="button" disabled={busy} variant="ghost" onClick={close}>
              {t("Cancel", "انصراف")}
            </B>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function Skills({
  state,
  reload,
  useSkill,
}: {
  state: State;
  reload: () => Promise<void>;
  useSkill: (key: string) => void;
}) {
  const t = useLang();
  const [query, search] = useState(""),
    [group, filter] = useState("all"),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(false);
  const [editor, edit] = useState<Skill | "new" | null>(null);
  const [deleting, remove] = useState<Skill | null>(null);
  const installed = state.skills.filter((s) => s.enabled !== null);
  const visible = state.skills.filter(
    (s) =>
      (group === "all" ||
        group === s.group ||
        (group === "installed" && s.enabled !== null)) &&
      [s.name, s.fa, s.instruction, s.descriptionFa, ...s.tools]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  async function update(id: string, enabled: boolean | null) {
    setBusy(true);
    setError(false);
    try {
      await api("skills/" + id, { enabled });
      remove(null);
      await reload();
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="stack skill-library">
      {editor && (
        <SkillEditor
          skill={editor === "new" ? undefined : editor}
          close={() => edit(null)}
          saved={() => {
            edit(null);
            search("");
            filter("all");
            setError(false);
            void reload().catch(() => setError(true));
          }}
        />
      )}
      {deleting && (
        <Dialog
          open
          onOpenChange={(v) => {
            if (!v && !busy) remove(null);
          }}
        >
          <DialogContent className="field-dialog" aria-describedby={undefined}>
            <div className="stack">
              <DialogTitle>{t("Delete skill?", "حذف مهارت؟")}</DialogTitle>
              <p>
                <bdi>{deleting.name}</bdi> ·{" "}
                {t(
                  "This removes your personal skill. Previous messages keep their version.",
                  "این مهارت شخصی حذف می‌شود. نسخهٔ استفاده‌شده در پیام‌های قبلی باقی می‌ماند.",
                )}
              </p>
              {error && (
                <p role="alert">{t("Delete failed.", "حذف انجام نشد.")}</p>
              )}
              <div className="row">
                <B disabled={busy} onClick={() => update(deleting.id, null)}>
                  {t("Delete", "حذف")}
                </B>
                <B disabled={busy} variant="ghost" onClick={() => remove(null)}>
                  {t("Cancel", "انصراف")}
                </B>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      )}
      <div className="row skill-intro op-strip" data-group="workspace">
        <span className="op-symbol"><LibraryBig/></span><p>
          {t(
            "Install a skill, then select it for one chat message. Each skill runs only the listed reads on your selected routers.",
            "مهارت را نصب و برای یک پیام چت انتخاب کنید. هر مهارت فقط ابزارهای خواندنی فهرست‌شده را روی روترهای انتخابی اجرا می‌کند.",
          )}
        </p>
        <B disabled={busy} onClick={() => edit("new")}>
          <Plus />
          {t("Add skill", "افزودن مهارت")}
        </B>
      </div>
      <div className="row toolbar">
        <Input
          label={t("Search skills or MCP tools", "جستجوی مهارت یا ابزار MCP")}
          value={query}
          onChange={search}
        />
        <Pick
          value={group}
          set={filter}
          label={t("Show", "نمایش")}
          options={[
            [
              "all",
              t("All skills", "همهٔ مهارت‌ها") +
                " (" +
                state.skills.length +
                ")",
            ],
            [
              "installed",
              t("Installed", "نصب‌شده") + " (" + installed.length + ")",
            ],
            ["custom", t("My skills", "مهارت‌های من")],
            ["system", t("System", "سیستم")],
            ["links", t("Interfaces & DHCP", "رابط‌ها و DHCP")],
            ["routes", t("Routing", "مسیریابی")],
            ["vpn", "VPN"],
            ["config", t("Configuration", "پیکربندی")],
          ]}
        />
      </div>
      {error && (
        <p role="alert">
          {t(
            "Could not save. Refresh and retry.",
            "ذخیره نشد. صفحه را تازه و دوباره تلاش کنید.",
          )}
        </p>
      )}
      {!visible.length && (
        <p role="status">{t("No matching skills.", "مهارتی پیدا نشد.")}</p>
      )}
      <div className="skill-grid">
        {visible.map((s) => {
          const Icon = icons[s.group] ?? Blocks;
          return (
            <article
              key={s.id}
              className="sheet"
              data-group={s.group}
              data-skill={s.id}
            >
              <h3 className="row">
                <Icon />
                <bdi>{t(s.name, s.fa)}</bdi> <small>v{s.version}</small>
                {s.group === "custom" && (
                  <small className="skill-tag">{t("Personal", "شخصی")}</small>
                )}
              </h3>
              <ScrollArea className="max-h-[12em]"><p dir="auto">{t(s.instruction, s.descriptionFa)}</p></ScrollArea>
              <div className="skill-tools">
                {s.tools.map((tool) => (
                  <code key={tool}>{tool}</code>
                ))}
              </div>
              <div className="row flex-wrap">
                <B
                  variant="ghost"
                  onClick={() =>
                    download(
                      "SKILL.md",
                      skillFile({ ...s, tools: [...s.tools] }, s.version),
                    )
                  }
                >
                  SKILL.md ↓
                </B>
                {s.enabled === null ? (
                  <B
                    variant="outline"
                    disabled={busy}
                    onClick={() => update(s.id, true)}
                  >
                    <Download />
                    {t("Install", "نصب")}
                  </B>
                ) : (
                  <>
                    {s.enabled && (
                      <B disabled={busy} onClick={() => useSkill(s.id)}>
                        {t("Use in chat", "استفاده در چت")}
                      </B>
                    )}
                    <B
                      variant="outline"
                      disabled={busy}
                      onClick={() => update(s.id, !s.enabled)}
                    >
                      {s.enabled
                        ? t("Disable", "غیرفعال‌سازی")
                        : t("Enable", "فعال‌سازی")}
                    </B>
                    {s.group === "custom" && (
                      <B
                        variant="outline"
                        disabled={busy}
                        onClick={() => edit(s)}
                      >
                        <Pencil />
                        {t("Edit", "ویرایش")}
                      </B>
                    )}
                    <B
                      variant="ghost"
                      disabled={busy}
                      onClick={() => {
                        if (s.group === "custom") {
                          setError(false);
                          remove(s);
                        } else void update(s.id, null);
                      }}
                    >
                      <Trash2 />
                      {s.group === "custom"
                        ? t("Delete", "حذف")
                        : t("Uninstall", "حذف")}
                    </B>
                  </>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
