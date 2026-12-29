import { lookup } from "node:dns/promises";
import { connect } from "node:net";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
const [label, raw] = process.argv.slice(2);
const url = new URL(raw);
if (
  !/^[a-zA-Z0-9_-]{1,48}$/.test(label) ||
  url.protocol !== "https:" ||
  url.username ||
  url.password ||
  url.search ||
  url.hash
)
  throw Error("Expected label and HTTPS endpoint without credentials or query");
if (url.hostname.startsWith("-")) throw Error("Invalid endpoint");
const host = url.hostname.replace(/^\[|\]$/g, "");
async function measure(kind: string, fn: () => Promise<unknown>) {
  const start = performance.now(),
    at = Date.now();
  let timer: Timer | undefined;
  try {
    const result = await Promise.race([
      fn(),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(Error("timeout")), 5000);
      }),
    ]);
    console.log(
      JSON.stringify({
        label,
        kind,
        at,
        ms:
          typeof result === "number"
            ? result
            : Math.round((performance.now() - start) * 100) / 100,
      }),
    );
  } catch (e) {
    if (
      kind === "icmp" &&
      !(
        e instanceof Error &&
        "code" in e &&
        e.code === (process.platform === "darwin" ? 2 : 1)
      )
    )
      console.error("ICMP unavailable");
    else console.log(JSON.stringify({ label, kind, at, ms: null }));
  } finally {
    clearTimeout(timer);
  }
}
await measure("dns", () => lookup(host));
await measure(
  "tcp",
  () =>
    new Promise<void>((resolve, reject) => {
      const socket = connect(+(url.port || 443), host, () => {
        socket.destroy();
        resolve();
      });
      socket
        .on("error", reject)
        .setTimeout(4500, () => socket.destroy(Error("timeout")));
    }),
);
await measure("http", async () => {
  const r = await fetch(url, {
    method: "HEAD",
    redirect: "error",
    signal: AbortSignal.timeout(4500),
  });
  if (!r.ok) throw Error("HTTP");
});
if (process.platform !== "win32")
  await measure("icmp", async () => {
    const { stdout } = await promisify(execFile)("ping", ["-c", "1", host], {
      timeout: 4500,
      env: { ...process.env, LC_ALL: "C" },
    });
    const m = stdout.match(/time[=<]([\d.]+)\s*ms/);
    if (!m) throw Error("no RTT");
    return +m[1];
  });
