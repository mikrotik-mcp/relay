import assert from "node:assert/strict";

// Run in a disposable Compose web container. All requests stay on its loopback.
assert.equal(process.env.DEMO, "false");
assert.equal(process.env.BIND, "127.0.0.1");
const url = "http://127.0.0.1:4391";
const origin = process.env.ORIGIN!;
const server = Bun.spawn([process.execPath, "apps/api/server.ts"], {
  stdout: "ignore",
});
try {
  for (let i = 0; i < 50; i++) {
    if (
      await fetch(url + "/health")
        .then((r) => r.ok)
        .catch(() => false)
    )
      break;
    await Bun.sleep(200);
  }
  assert.deepEqual(await (await fetch(url + "/health")).json(), {
    ready: true,
    demo: false,
  });
  assert.equal((await fetch(url + "/api/state")).status, 401);
  const headers = {
    origin,
    "content-type": "application/json",
    "x-relay": "1",
  };
  const login = await fetch(url + "/api/login", {
    method: "POST",
    headers,
    body: JSON.stringify({
      login: "owner",
      password: process.env.OWNER_PASSWORD,
    }),
  });
  assert.equal(login.status, 200);
  const cookie = login.headers.get("set-cookie")!.split(";")[0];
  const state = await (
    await fetch(url + "/api/state", { headers: { cookie } })
  ).json();
  assert.equal(state.demo, false);
  assert(
    !state.profiles.some((p: { key: string }) =>
      ["lab", "demo"].includes(p.key),
    ),
  );
  for (const key of ["lab", "demo"]) {
    const r = await fetch(url + "/api/profiles/" + key + "/test", {
      method: "POST",
      headers: { ...headers, cookie },
      body: "{}",
    });
    assert.equal(r.status, 400);
  }
  assert.equal(
    (
      await fetch(url + "/api/logout", {
        method: "POST",
        headers: { ...headers, cookie, origin: "https://other.invalid" },
      })
    ).status,
    403,
  );
  console.log(
    "Non-demo boot, isolation, authentication and origin checks passed",
  );
} finally {
  server.kill();
  await server.exited;
}
