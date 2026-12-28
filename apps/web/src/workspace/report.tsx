import { Answer } from "../answer";
import { readableDurations } from "../duration";
import { useMemo, useState } from "react";
import { Download } from "lucide-react";
import {
  Artifact,
  ArtifactHeader,
  ArtifactTitle,
  ArtifactContent,
} from "@/components/ai-elements/artifact";
import {
  FileTree,
  FileTreeFolder,
  FileTreeFile,
} from "@/components/ai-elements/file-tree";
import {
  WebPreview,
  WebPreviewBody,
} from "@/components/ai-elements/web-preview";
import {
  JSXPreview,
  JSXPreviewContent,
} from "@/components/ai-elements/jsx-preview";
import { Image } from "@/components/ai-elements/image";
import { ImageGeneration } from "@/components/beui/components/agents/image-generation";
import { ApprovalCard } from "@/components/beautiful-ui/approval-card";
import { AgentScreen } from "@/components/beautiful-ui/agent-screen";
import { AgentGenerativeSurface } from "@/components/agents-ui/application/generative-surface/generative-surface";
import { FineTuneCard } from "@/components/beautiful-ui/fine-tune-card";
import { SelectionActions } from "@/components/beautiful-ui/selection-actions";
import {
  Attachments,
  Attachment,
  AttachmentInfo,
} from "@/components/ai-elements/attachments";
import { Button as B, useLang, download } from "../ui";
import { localTime, type Run } from "./index";

// The canvas is generated from recorded values. Model text never becomes executable markup.
function summary(title: string, row: Run["row"], fa: boolean) {
  const canvas = document.createElement("canvas");
  canvas.width = 1000;
  canvas.height = 550;
  const c = canvas.getContext("2d")!;
  c.fillStyle = "#0a282d";
  c.fillRect(0, 0, 1000, 550);
  c.font = "600 24px sans-serif";
  c.fillStyle = "#8ce5ce";
  c.fillText("Relay   /   " + localTime(row.created), 48, 65);
  c.fillStyle = "white";
  c.font = "600 38px sans-serif";
  c.fillText(title.slice(0, 68), 48, 139, 895);
  c.font = "26px sans-serif";
  const lines = row.evidence.length
    ? row.evidence.slice(0, 5).map((e) => [e.device, e.value])
    : ((row.output || row.input)
        .match(/.{1,55}/gu)
        ?.slice(0, 5)
        .map((v) => ["", v]) ?? []);
  lines.forEach(([name, v], i) => {
    const y = 219 + i * 61;
    c.fillStyle = "#8ce5ce";
    c.fillText(name, 48, y, 222);
    c.fillStyle = "white";
    c.fillText(readableDurations(v, fa), name ? 291 : 48, y, name ? 660 : 900);
  });
  return canvas.toDataURL();
}
export default function Report({ row, state, visit, draft }: Run) {
  const t = useLang();
  const initial = {
    title: row.config.skill
      ? t(row.config.skill.name, row.config.skill.fa)
      : t("Network report", "گزارش شبکه"),
    size: 16,
  };
  const [edit, set] = useState(initial),
    [style, apply] = useState(initial);
  const [file, open] = useState("report.md"),
    [selection, select] = useState(""),
    [confirm, ask] = useState(false);
  const fa = t("en", "fa") === "fa";
  const image = useMemo(
    () => summary(style.title, row, fa),
    [style.title, row, fa],
  );
  const md = [
    "# " + style.title,
    localTime(row.created),
    row.input,
    row.output,
    ...row.evidence.map(
      (e) =>
        "- " +
        [e.source, e.device, e.tool, e.value].filter(Boolean).join(" · "),
    ),
  ].join("\n\n");
  const json = JSON.stringify(
    row.evidence.map(({ source, device, tool, value, at, metric }) => ({
      source,
      device,
      tool,
      value,
      at,
      metric,
    })),
    null,
    2,
  );
  const files = ["report.md", "observations.json", "summary.png", "print.html"];
  const plain = document.createElement("div");
  plain.textContent = readableDurations(md, fa);
  const html =
    '<!doctype html><meta charset="utf-8"><style>body{font:' +
    style.size +
    'px/1.8 system-ui;padding:20px;white-space:pre-wrap;overflow-wrap:anywhere;unicode-bidi:plaintext}</style><body dir="auto">' +
    plain.innerHTML +
    "</body>";
  const body =
    file === "report.md" ? md : file === "observations.json" ? json : html;
  function save() {
    if (file === "summary.png") {
      const a = document.createElement("a");
      a.href = image;
      a.download = file;
      a.click();
    } else download(file, body);
    ask(false);
  }
  return (
    <div className="kit-split">
      <div className="kit-stack">
        <Artifact>
          <ArtifactHeader>
            <ArtifactTitle>{file}</ArtifactTitle>
            <B
              disabled={row.status === "running"}
              variant="outline"
              onClick={() => ask(!confirm)}
            >
              <Download />
              {t("Export", "خروجی")}
            </B>
          </ArtifactHeader>
          <ArtifactContent>
            {file === "print.html" ? (
              <WebPreview className="kit-preview">
                <WebPreviewBody
                  className="bg-white"
                  sandbox=""
                  srcDoc={html}
                  title={style.title}
                />
              </WebPreview>
            ) : file === "summary.png" ? (
              <ImageGeneration
                status="complete"
                label={style.title}
                aspectRatio="20 / 11"
                showStatus={false}
              >
                <Image
                  alt={style.title}
                  mediaType="image/png"
                  base64={image.split(",")[1]}
                  uint8Array={Uint8Array.from(atob(image.split(",")[1]), (c) =>
                    c.charCodeAt(0),
                  )}
                />
              </ImageGeneration>
            ) : (
              <div
                style={{ fontSize: style.size }}
                onMouseUp={() =>
                  select(getSelection()?.toString().slice(0, 1600) ?? "")
                }
                onTouchEnd={() =>
                  select(getSelection()?.toString().slice(0, 1600) ?? "")
                }
              >
                {file === "report.md" ? (
                  <JSXPreview
                    jsx="<article><h2>{title}</h2><p>{date}</p><p>{question}</p><div>{answer}</div><div>{observations}</div></article>"
                    bindings={{
                      title: style.title,
                      date: localTime(row.created),
                      question: row.input,
                      answer: <Answer>{row.output}</Answer>,
                      observations: row.evidence
                        .map(
                          (e) =>
                            e.device + " · " + readableDurations(e.value, fa),
                        )
                        .join("\n"),
                    }}
                  >
                    <JSXPreviewContent className="kit-print" />
                  </JSXPreview>
                ) : (
                  <pre dir="ltr">{body}</pre>
                )}
              </div>
            )}
          </ArtifactContent>
        </Artifact>
        {selection && (
          <SelectionActions
            selectedText={selection}
            actions={[
              {
                id: "draft",
                label: t("Append to draft", "افزودن به پیش‌نویس"),
              },
              { id: "copy", label: t("Copy", "کپی") },
            ]}
            onAction={(id) =>
              id === "draft"
                ? draft(selection)
                : navigator.clipboard.writeText(selection)
            }
          />
        )}
        {confirm && (
          <ApprovalCard
            title={t("Save a local copy?", "ذخیرهٔ نسخهٔ محلی؟")}
            description={
              t(
                "The file can contain router names and observations.",
                "فایل ممکن است شامل نام روترها و داده‌های شبکه باشد.",
              ) +
              " · " +
              file
            }
            onApprove={save}
            onDecline={() => ask(false)}
          />
        )}
        <AgentGenerativeSurface
          content={{
            type: "source-brief",
            title: style.title,
            summary:
              readableDurations(row.output.slice(0, 190), fa) || row.input,
            sources: row.evidence.map((e, i) => ({
              id: String(i),
              title: e.device,
              origin: e.tool,
            })),
          }}
          onAction={() => visit("evidence")}
        />
      </div>
      <div className="kit-stack">
        <FileTree
          defaultExpanded={new Set(["run"])}
          selectedPath={file}
          onSelect={(v) => {
            if (files.includes(v)) {
              open(v);
              ask(false);
              select("");
            }
          }}
        >
          <FileTreeFolder path="run" name={t("Report files", "فایل‌های گزارش")}>
            {files.map((name) => (
              <FileTreeFile key={name} name={name} path={name} />
            ))}
          </FileTreeFolder>
        </FileTree>
        {row.config.files.length > 0 && (
          <Attachments>
            {row.config.files.map((id) => (
              <Attachment
                key={id}
                data={{
                  id,
                  type: "file",
                  filename:
                    state.files.find((f) => f.key === id)?.name ??
                    t("Removed", "حذف شده"),
                  mediaType: "application/octet-stream",
                  url: "/api/files/" + id,
                }}
              >
                <AttachmentInfo />
              </Attachment>
            ))}
          </Attachments>
        )}
        <FineTuneCard
          title={t("Report layout", "چیدمان گزارش")}
          fields={[
            { id: "title", label: t("Title", "عنوان"), value: edit.title },
            {
              id: "size",
              label: t("Text size", "اندازه متن"),
              value: edit.size,
              min: 12,
              max: 24,
            },
          ]}
          onChange={(id, v) => set({ ...edit, [id]: v })}
          onApply={() =>
            apply({
              title: edit.title.trim().slice(0, 100) || initial.title,
              size: Math.min(24, Math.max(12, edit.size)),
            })
          }
          onReset={() => {
            set(initial);
            apply(initial);
          }}
        />
        {file !== "summary.png" && (
          <AgentScreen
            title={t("Summary image", "تصویر خلاصه")}
            description={t(
              "First five observations or text lines",
              "پنج مشاهده یا سطر ابتدایی متن",
            )}
            mediaSrc={image}
            mediaType="image"
          />
        )}
      </div>
    </div>
  );
}
