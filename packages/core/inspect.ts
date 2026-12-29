export type Catalog = Record<string, string>;
export function schemaSummary(raw: Record<string, unknown>) {
  const required = Array.isArray(raw.required) ? raw.required : [];
  return Object.entries(raw.properties ?? {})
    .slice(0, 100)
    .map(([field, value]) => {
      const type = (value as { type?: string } | null)?.type;
      return [
        field.slice(0, 80),
        typeof type === "string" ? type.slice(0, 32) : "unknown",
        required.includes(field),
      ];
    });
}
export function catalogDiff(before: Catalog, after: Catalog) {
  return {
    added: Object.keys(after).filter((k) => !Object.hasOwn(before, k)),
    removed: Object.keys(before).filter((k) => !Object.hasOwn(after, k)),
    changed: Object.keys(after).filter(
      (k) => Object.hasOwn(before, k) && before[k] !== after[k],
    ),
  };
}
