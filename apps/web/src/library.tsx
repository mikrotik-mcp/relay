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
    [grid, view] = useState(true),
    [filter, choose] = useState("all");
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
            onClick={() => view(true)}
          >
            <LayoutGrid />
          </button>
          <button
            aria-pressed={!grid}
            aria-label={t("List", "فهرست")}
            onClick={() => view(false)}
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

type Total = {
  _id: string;
  n: number;
  unknown: number;
  cost: number;
  audioMs: number;
};
export function UsageSummary({
  totals,
  group,
  format,
}: {
  totals: Total[];
  group: string;
  format: (n: number) => string;
}) {
  const t = useLang();
  const sum = (field: keyof Omit<Total, "_id">) =>
    totals.reduce((n, r) => n + r[field], 0);
  const total = sum("n"),
    unknown = sum("unknown");
  const rows =
    group === "day" || group === "month" ? totals.toReversed() : totals;
  const peak = Math.max(1, ...rows.map((r) => r.n));
  return (
    <section className="usage-overview">
      <div>
        <strong dir="ltr">
          {unknown === total ? t("Unknown", "نامشخص") : format(sum("cost"))}
        </strong>
        <p>{t("Estimated cost · USD", "هزینهٔ برآوردی · دلار")}</p>
        <dl>
          {[
            [t("Usage records", "سوابق مصرف"), total],
            [t("Unpriced records", "موارد بدون قیمت"), unknown],
            [t("Audio duration", "مدت صدا"), sum("audioMs") / 1000 + " s"],
          ].map(([key, value]) => (
            <div key={key}>
              <dt>{key}</dt>
              <dd dir="ltr">{value}</dd>
            </div>
          ))}
        </dl>
      </div>
      <div>
        <h2>
          {
            (
              {
                day: t("Daily usage records", "سوابق مصرف روزانه"),
                month: t("Monthly usage records", "سوابق مصرف ماهانه"),
                agent: t("Usage records by agent", "سوابق مصرف به تفکیک عامل"),
                provider: t(
                  "Usage records by provider",
                  "سوابق مصرف به تفکیک سرویس",
                ),
                model: t("Usage records by model", "سوابق مصرف به تفکیک مدل"),
              } as Record<string, string>
            )[group]
          }
        </h2>
        <div className="usage-plot" dir="ltr">
          {rows.map((row) => (
            <div key={row._id} title={(row._id || "—") + " · " + row.n}>
              <span>{row.n}</span>
              <i style={{ height: (row.n / peak) * 75 + "%" }} />
              <small>{row._id || "—"}</small>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
