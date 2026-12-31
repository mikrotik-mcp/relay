import { useUrlTab } from "../use-url-tab";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Answer } from "../answer";
import { readableDurations } from "../duration";
import { useLayoutEffect, useRef, useState } from "react";
import {
  Download,
  FileText,
  FileJson,
  Image as ImageIcon,
  Printer,
  Check,
  FileOutput,
} from "lucide-react";
import {
  Artifact,
  ArtifactHeader,
  ArtifactTitle,
  ArtifactContent,
} from "@/components/ai-elements/artifact";
import { FileTree, FileTreeFile } from "@/components/ai-elements/file-tree";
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

// Match dir="auto" for canvas text and quotes with independently directed paragraphs.
function direction(text: string) {
  const span = document.createElement("span");
  span.dir = "auto";
  span.textContent = text;
  return span.matches(":dir(rtl)") ? "rtl" : "ltr";
}

// Copy only text and document structure. Never export live controls, URLs or event attributes.
function printable(source: Element) {
  const copy = document.createElement("article");
  function append(node: Node, parent: Element) {
    if (node instanceof Text) return parent.append(node.data);
    if (!(node instanceof HTMLElement) || node.hidden) return;
    if (node.classList.contains("katex")) {
      parent.append(
        node.querySelector("annotation")?.textContent ?? node.innerText,
      );
      return;
    }
    if (node instanceof HTMLInputElement && node.type === "checkbox") {
      parent.append(node.checked ? "☑ " : "☐ ");
      return;
    }
    const tag = node.localName;
    if (
      /^(p|h[1-6]|blockquote|strong|em|del|ul|ol|li|pre|code|br|hr|table|thead|tbody|tr|th|td|time|bdi|footer)$/.test(
        tag,
      )
    ) {
      const el = document.createElement(tag);
      if (/^(p|h[1-6]|li|th|td)$/.test(tag)) el.dir = "auto";
      if (tag === "blockquote") el.dir = direction(node.textContent ?? "");
      if (el instanceof HTMLOListElement && node instanceof HTMLOListElement)
        el.start = node.start;
      if (tag === "time") parent.append(" ");
      parent.append(el);
      parent = el;
    }
    node.childNodes.forEach((child) => append(child, parent));
  }
  source.childNodes.forEach((child) => append(child, copy));
  return copy;
}

// Use the browser's bidi and inline layout for the five-line Markdown snapshot.
async function drawBrief(c: CanvasRenderingContext2D, brief: HTMLElement) {
  const body = new XMLSerializer().serializeToString(brief);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="912" height="360">
    <foreignObject width="912" height="360"><div xmlns="http://www.w3.org/1999/xhtml">
    <style>
    article{font:26px/72px system-ui,sans-serif;color:white;overflow-wrap:anywhere}
    *{margin:0;padding:0;font-size:inherit;line-height:inherit}
    li{list-style-position:inside}li::marker,strong,h1,h2,h3{color:#8ce5ce}
    code,time,pre{direction:ltr;unicode-bidi:isolate}code{background:#243c49;padding:3px 8px;border-radius:6px;font-size:23px}
    table{width:100%;table-layout:fixed}th,td{text-align:start}
    </style>${body}</div></foreignObject></svg>`;
  const img = new window.Image();
  img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
  try {
    await img.decode();
    c.drawImage(img, 44, 157);
    return c.canvas.toDataURL();
  } catch {
    // A browser can decode foreignObject but still block reading the canvas.
    return null;
  }
}

async function summary(
  title: string,
  row: Run["row"],
  fa: boolean,
  brief: HTMLElement,
  plain = false,
): Promise<string> {
  const canvas = document.createElement("canvas");
  canvas.width = 1000;
  canvas.height = 550;
  const c = canvas.getContext("2d")!;
  const bg = c.createLinearGradient(0, 0, 1000, 550);
  bg.addColorStop(0, "#112e3d");
  bg.addColorStop(1, "#0e151f");
  c.fillStyle = bg;
  c.fillRect(0, 0, 1000, 550);
  const x = (n: number) => (fa ? canvas.width - n : n);
  c.textAlign = fa ? "right" : "left";
  c.direction = fa ? "rtl" : "ltr";
  c.fillStyle = "#7ae2ce";
  [16, 30, 42, 22, 32, 14].forEach((h, i) =>
    c.fillRect(x(45 + 8 * i), 52 - h / 2, 4, h),
  );
  c.font = "600 23px Inter, Estedad, sans-serif";
  c.fillText("Relay", x(105), 60);
  c.fillStyle = "#afc7dc";
  c.font = "20px Inter, Estedad, sans-serif";
  c.fillText(localTime(row.created), x(192), 60, 670);
  c.fillStyle = "white";
  c.font = "600 40px Inter, Estedad, sans-serif";
  c.direction = direction(title);
  c.textAlign = "start";
  c.fillText(title.slice(0, 100), c.direction === "rtl" ? 956 : 44, 128, 904);
  if (!row.evidence.length) {
    if (!plain) {
      const rich = await drawBrief(c, brief);
      if (rich) return rich;
      return summary(title, row, fa, brief, true);
    }
    c.font = "24px Estedad, sans-serif";
    Array.from(
      brief.querySelectorAll("p:not(li p),h1,h2,h3,h4,h5,h6,li,pre,tr"),
    )
      .slice(0, 5)
      .forEach((el, i) => {
        c.direction = direction(el.textContent ?? "");
        c.fillText(
          el.textContent ?? "",
          c.direction === "rtl" ? 956 : 44,
          201 + i * 72,
          912,
        );
      });
  }
  c.textAlign = fa ? "right" : "left";
  row.evidence.slice(0, 5).forEach(({ device: name, tool, value }, i) => {
    const y = 157 + i * 72;
    c.fillStyle = "#ffffff24";
    c.fillRect(44, y, 912, 1);
    c.fillStyle = "#8ce5ce";
    c.direction = "ltr";
    c.font = "600 21px Inter, Estedad, sans-serif";
    c.fillText(name, x(44), y + 31, 257);
    c.font = "16px monospace";
    c.fillStyle = "#afc7dc";
    c.fillText(tool, x(44), y + 54, 257);
    c.fillStyle = "#ffffff";
    c.direction = direction(value);
    c.font = "22px Inter, Estedad, sans-serif";
    c.fillText(
      readableDurations(value, fa),
      x(name ? 322 : 44),
      y + 44,
      name ? 634 : 912,
    );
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
  const files = [
    ["report.md", FileText, t("Markdown", "مارک‌داون")],
    ["observations.json", FileJson, t("Observations", "مشاهدات")],
    ["summary.png", ImageIcon, t("Snapshot", "تصویر خلاصه")],
    ["print.html", Printer, t("Print view", "نسخهٔ چاپی")],
  ] as const;
  const [file, open] = useUrlTab<string>("report.md", files.map(([name]) => name), "reportFile"),
    [selection, select] = useState(""),
    [confirm, ask] = useState(false);
  const fa = t("en", "fa") === "fa";
  const report = useRef<HTMLDivElement>(null);
  const brief = useRef<HTMLDivElement>(null);
  const [image, setImage] = useState("");
  const [html, setHtml] = useState("");
  useLayoutEffect(() => {
    let active = true;
    setImage("");
    summary(style.title, row, fa, printable(brief.current!)).then((src) => {
      if (active) setImage(src);
    });
    return () => {
      active = false;
    };
  }, [style.title, row, fa]);
  useLayoutEffect(() => {
    if (file !== "print.html") return;
    const article = printable(report.current!);
    setHtml(`<!doctype html><meta charset="utf-8"><style>
      body{font:${style.size}px/1.8 system-ui;padding:20px;overflow-wrap:anywhere}
      code,pre,time{direction:ltr;unicode-bidi:isolate}pre,footer{white-space:pre-wrap}
      table{border-collapse:collapse;width:100%}th,td{border:1px solid #bbb;padding:6px;text-align:start}
      ul,ol{padding-inline:1.75em}blockquote{margin:0;padding-inline-start:1em;border-inline-start:3px solid #aaa}
    </style><body>${article.outerHTML}</body>`);
  }, [file, style, row, fa]);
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
  const body =
    file === "report.md" ? md : file === "observations.json" ? json : html;
  const captureSelection = () =>
    select(getSelection()?.toString().slice(0, 1600) ?? "");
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
    <div className="kit-stack rw-report">
      <FileTree
        className="rw-formats"
        aria-label={t("Report files", "فایل‌های گزارش")}
        selectedPath={file}
        onSelect={(v) => {
          if (files.some(([name]) => name === v)) {
            open(v);
            ask(false);
            select("");
          }
        }}
      >
        {files.map(([name, Icon, label]) => (
          <FileTreeFile key={name} path={name} name={name}>
            <Icon />
            <span>
              {label}
              <small dir="ltr">{name}</small>
            </span>
            {file === name && <Check />}
          </FileTreeFile>
        ))}
      </FileTree>
      <div className="kit-split">
        <div className="kit-stack">
          <Artifact className="rw-artifact">
            <ArtifactHeader>
              <ArtifactTitle className="rw-line">
                <FileOutput />
                {file}
              </ArtifactTitle>
              <B
                className="rw-primary"
                disabled={
                  row.status === "running" || (file === "summary.png" && !image)
                }
                variant="outline"
                onClick={() => ask(!confirm)}
              >
                <Download />
                {t("Export", "خروجی")}
              </B>
            </ArtifactHeader>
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
            <ArtifactContent
              onMouseUp={captureSelection}
              onTouchEnd={captureSelection}
            >
              {file === "print.html" ? (
                <WebPreview className="kit-preview">
                  <WebPreviewBody
                    className="bg-white"
                    sandbox=""
                    srcDoc={html}
                    title={style.title}
                  />
                </WebPreview>
              ) : file === "summary.png" && image ? (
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
                    uint8Array={Uint8Array.from(
                      atob(image.split(",")[1]),
                      (c) => c.charCodeAt(0),
                    )}
                  />
                </ImageGeneration>
              ) : file === "observations.json" ? (
                <pre dir="ltr">{body}</pre>
              ) : null}
              {(file === "report.md" || file === "print.html") && (
                <div
                  ref={report}
                  hidden={file === "print.html"}
                  style={{ fontSize: style.size }}
                >
                  <JSXPreview
                    jsx='<article><p dir="auto">{date}</p><h2 dir="auto">{title}</h2><blockquote dir={questionDir}>{question}</blockquote><div>{answer}</div><footer>{observations}</footer></article>'
                    bindings={{
                      title: style.title,
                      date: localTime(row.created),
                      questionDir: direction(row.input),
                      question: <Answer breaks>{row.input}</Answer>,
                      answer: <Answer breaks>{row.output}</Answer>,
                      observations: row.evidence.map((e, i) => (
                        <p key={i} dir="auto">
                          <bdi>{e.device}</bdi> ·{" "}
                          <bdi>{readableDurations(e.value, fa)}</bdi>
                        </p>
                      )),
                    }}
                  >
                    <JSXPreviewContent className="kit-print answer" />
                  </JSXPreview>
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
          <AgentGenerativeSurface
            content={{
              type: "source-brief",
              title: style.title,
              summary: (
                <ScrollArea className="rw-brief-area"><div className="answer rw-brief" ref={brief}>
                  <Answer breaks>{row.output || row.input}</Answer>
                </div></ScrollArea>
              ),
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
          <div className="rw-layout">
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
          </div>
          {file !== "summary.png" && image && (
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
    </div>
  );
}
