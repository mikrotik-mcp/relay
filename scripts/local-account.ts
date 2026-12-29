// Keep the portal session on the host. Never pass it to the model process.
export const origin = process.env.ORIGIN ?? "http://localhost:4391";
if (!/^http:\/\/(?:localhost|127\.0\.0\.1):\d+$/.test(origin))
  throw Error("Local portal required");
export async function signIn() {
  const response = await fetch(origin + "/api/login", {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(5000),
    headers: { origin, "X-Relay": "1", "Content-Type": "application/json" },
    body: JSON.stringify({
      login: "owner",
      password: process.env.OWNER_PASSWORD,
    }),
  });
  const cookie = response.headers.get("set-cookie")?.split(";")[0];
  if (!response.ok || !cookie) throw Error("Local owner sign-in failed");
  return cookie;
}
