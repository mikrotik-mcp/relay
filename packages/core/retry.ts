export function retrySlots(
  ids: string[],
  rows: { key: string; status: string }[],
  limit: number,
  used: number,
) {
  if (
    used >= limit ||
    ids.length !== rows.length ||
    rows.some((r) => !["failed", "done"].includes(r.status))
  )
    return [];
  return ids.flatMap((id, i) =>
    rows.find((r) => r.key === id)?.status === "failed" ? [i] : [],
  );
}
