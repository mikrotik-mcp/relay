import { useUrlTab } from "./use-url-tab";
import { useState } from "react";
import {
  FileText,
  File,
  Image,
  LayoutGrid,
  List,
  Search,
  Trash2,
} from "lucide-react";
import { api, useLang, type State } from "./ui";

function kind(name: string) {
  return /\.(png|jpe?g|webp)$/i.test(name)
    ? "image"
    : /\.(pdf|txt|csv|md|log|rsc)$/i.test(name)
      ? "doc"
      : "other";
}

export function FileLibrary({
  state,
  reload,
}: {
  state: State;
  reload: () => Promise<void>;
}) {
  const t = useLang();
  const [query, search] = useState(""),
    [layout, view] = useUrlTab("grid", ["grid", "list"], "layout"),
    [filter, choose] = useUrlTab<string>("all", ["all", "image", "doc", "other"]);
  const grid = layout === "grid";
  const files = state.files.filter((file) =>
    file.name.toLowerCase().includes(query.trim().toLowerCase()),
  );
  const matches = files.filter(
    (file) => filter === "all" || kind(file.name) === filter,
  );
  return (
    <section className="file-browser">
      <div className="row">
        <div className="pref-search">
          <Search />
          <input
            type="search"
            value={query}
            onChange={(e) => search(e.target.value)}
            aria-label={t("Search library", "جست‌وجو در فایل‌ها")}
            placeholder={t("Search library", "جست‌وجو در فایل‌ها")}
          />
        </div>
        <div className="voice-rate">
          <button
            aria-pressed={grid}
            aria-label={t("Grid", "شبکه‌ای")}
            onClick={() => view("grid")}
          >
            <LayoutGrid />
          </button>
          <button
            aria-pressed={!grid}
            aria-label={t("List", "فهرست")}
            onClick={() => view("list")}
          >
            <List />
          </button>
        </div>
      </div>
      <div className="file-filters">
        {[
          ["all", t("All", "همه")],
          ["image", t("Images", "تصاویر")],
          ["doc", t("Documents", "اسناد")],
          ["other", t("Other", "سایر")],
        ].map(([key, label]) => (
          <button
            key={key}
            aria-pressed={filter === key}
            onClick={() => choose(key)}
          >
            {label}{" "}
            <small>
              {key === "all"
                ? files.length
                : files.filter((f) => kind(f.name) === key).length}
            </small>
          </button>
        ))}
      </div>
      {!matches.length && (
        <p>
          {state.files.length
            ? t("No matches", "نتیجه‌ای نیست")
            : t("No files uploaded", "فایلی بارگذاری نشده است")}
        </p>
      )}
      <div className="file-items" data-grid={grid}>
        {matches.map((file) => {
          const Icon =
            kind(file.name) === "image"
              ? Image
              : kind(file.name) === "doc"
                ? FileText
                : File;
          return (
            <div key={file.key}>
              <a href={"/api/files/" + file.key} download>
                <Icon />
                <bdi>{file.name}</bdi>
              </a>
              <button
                aria-label={t("Delete file", "حذف فایل") + " " + file.name}
                onClick={async () => {
                  if (
                    confirm(
                      t("Delete file?", "فایل حذف شود؟") + " " + file.name,
                    )
                  ) {
                    await api("files/" + file.key, undefined, "DELETE");
                    await reload();
                  }
                }}
              >
                <Trash2 />
              </button>
            </div>
          );
        })}
      </div>
    </section>
  );
}
