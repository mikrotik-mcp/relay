export const normalized = (q: string) =>
  q
    .normalize("NFKC")
    .toLowerCase()
    .replace(/ي/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/[\u064b-\u065f\u200c]/g, "")
    .replace(/[۰-۹٠-٩]/g, (d) => String(d.charCodeAt(0) & 15));
