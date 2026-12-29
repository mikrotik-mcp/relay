export type Snapshot = {
  device: string;
  at: number | null;
  values: Record<string, number>;
  errors: number | null;
};
export async function snapshots(
  base: string,
  secret: string,
): Promise<Snapshot[]> {
  const r = await fetch(base.replace(/\/$/, "") + "/snapshot", {
    headers: { Authorization: "Bearer " + secret },
    redirect: "error",
    signal: AbortSignal.timeout(15000),
  });
  if (!r.ok) throw Error("Relay HTTP " + r.status);
  return r.json();
}
