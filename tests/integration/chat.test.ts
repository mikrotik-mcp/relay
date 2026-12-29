import { beforeAll, expect, test } from "bun:test";
const origin = process.env.ORIGIN ?? "http://localhost:4391";
let cookie = "";
async function api(path: string, body?: object) {
  const r = await fetch(origin + "/api/" + path, {
    method: body ? "POST" : "GET",
    headers: {
      origin,
      "x-relay": "1",
      "content-type": "application/json",
      cookie,
    },
    body: JSON.stringify(body),
  });
  if (path === "login") cookie = r.headers.get("set-cookie")!.split(";")[0];
  expect(r.status).toBe(200);
  return path.endsWith("events") ? await r.text() : await r.json();
}
beforeAll(async () => {
  if (
    process.env.DEMO !== "true" ||
    !(await (await fetch(origin + "/health")).json()).demo
  )
    throw Error("Requires local demo");
  await api("login", { login: "owner", password: process.env.OWNER_PASSWORD });
});
test("Persian evidence, idempotency, scoped event replay, plain chat", async () => {
  const { key } = await api("chats", { title: "آزمون شبکه" });
  const body = {
    key: crypto.randomUUID(),
    input: "مصرف CPU روتر lab-edge چقدره؟",
    provider: "demo",
    mcp: "lab",
    devices: ["lab-edge"],
  };
  const path = "chats/" + key + "/runs";
  await api(path, body);
  await api(path, body);
  const stream = await api("runs/" + body.key + "/events");
  expect(stream).toContain("evidence");
  const rows = await api("chats/" + key);
  expect(rows.length).toBe(1);
  expect(rows[0].output).toContain("17%");
  expect(rows[0].config.workspacePrompt).toBeUndefined();
  expect(rows[0].config.model).toBe("relay-lab");
  const calls = rows[0].timeline.filter(
    (e: { type: string }) => e.type === "call",
  );
  expect(calls).toHaveLength(1);
  expect(calls[0].modelCall).toBe(rows[0].evidence[0].modelCall);
  expect(
    rows[0].timeline.some((e: { type: string }) => e.type === "usage"),
  ).toBe(true);
  expect(stream.indexOf('"type":"call"')).toBeLessThan(
    stream.indexOf('"type":"evidence"'),
  );
  const totals = await api("usage?group=model");
  expect(
    totals.find((r: { _id: string }) => r._id === "relay-lab").unknown,
  ).toBeGreaterThanOrEqual(2);
  expect(await api("usage?from=1990-01-01&to=1990-01-02")).toEqual([]);
  const report = await api("usage?group=dashboard");
  const count = (rows: { n: number }[]) =>
    rows.reduce((sum, row) => sum + row.n, 0);
  expect(report.sessions).toBeGreaterThan(0);
  expect(report.user).toBeGreaterThanOrEqual(report.assistant);
  expect(report.assistant).toBeGreaterThan(0);
  for (const rows of [report.model, report.daily, report.agent, report.skill])
    expect(count(rows)).toBe(count(totals));
  expect((await api("usage?group=dashboard&agent=missing")).daily).toEqual([]);
  expect((await api("history?kind=usage&agent=missing")).items).toEqual([]);
  expect(
    (await api("usage?group=dashboard&agent=direct")).daily.length,
  ).toBeGreaterThan(0);
  const csv = await fetch(origin + "/api/usage?csv=1", { headers: { cookie } });
  expect(csv.headers.get("content-disposition")).toContain("usage.csv");
  expect(await csv.text()).toContain("relay_lab");
  expect((await fetch(origin + "/api/usage?csv=1")).status).toBe(401);
  expect(await api("chats/" + key + "?before=" + rows[0].cursor)).toHaveLength(
    0,
  );
  expect(
    (await api("history?kind=chat&q=lab-edge")).items.some(
      (x: { key: string; preview: string }) =>
        x.key === key && x.preview === body.input,
    ),
  ).toBe(true);
  expect(
    (await api("history?kind=chat&q=" + encodeURIComponent(".*[("))).items
      .length,
  ).toBe(0);
  expect(
    (await api("history?kind=usage")).items.filter(
      (x: { run: string }) => x.run === body.key,
    ),
  ).toHaveLength(2);
  const run = await api(path, {
    ...body,
    key: crypto.randomUUID(),
    input: "Hello",
  });
  expect(await api("runs/" + run.key + "/events")).not.toContain("evidence");
  expect((await api("chats/" + key))[1].output).toContain("Hello");
  expect((await fetch(origin + "/api/chats/" + key)).status).toBe(401);
}, 20000);
test("viewer cannot access owner data or create profiles", async () => {
  const { accounts, entries } = await import("../../packages/db");
  const owner = cookie,
    login = "user-" + crypto.randomUUID(),
    password = crypto.randomUUID();
  const chat = await api("chats", { title: "Restricted" });
  const file = await fetch(origin + "/api/files", {
    method: "POST",
    headers: { origin, cookie, "X-Relay": "1", "X-Name": "test.log" },
    body: "password=test-secret",
  });
  expect(file.status).toBe(200);
  const doc = await file.json();
  expect(doc.preview).not.toContain("test-secret");
  const run = await api("chats/" + chat.key + "/runs", {
    key: crypto.randomUUID(),
    provider: "demo",
    input: "Hello",
  });
  await api("admin/members", { login, password, role: "viewer" });
  try {
    await api("login", { login, password });
    for (const path of [
      "chats/" + chat.key,
      "runs/" + run.key + "/events",
      "files/" + doc.key,
      "admin/members",
    ]) {
      const r = await fetch(origin + "/api/" + path, { headers: { cookie } });
      expect([400, 403, 404]).toContain(r.status);
    }
    expect((await api("state")).subscription).toBeUndefined();
    const plan = await fetch(origin + "/api/subscription", {
      method: "POST",
      headers: {
        origin,
        cookie,
        "X-Relay": "1",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ enabled: true }),
    });
    expect(plan.status).toBe(403);
    for (const action of ["account", "detect"]) {
      const account = await fetch(origin + "/api/subscription/" + action, {
        method: "POST",
        headers: { origin, cookie, "X-Relay": "1" },
      });
      expect(account.status).toBe(403);
    }
    const edit = await fetch(origin + "/api/profiles", {
      method: "POST",
      headers: { origin, cookie, "X-Relay": "1" },
      body: "{}",
    });
    expect(edit.status).toBe(403);
    const member = cookie;
    cookie = owner;
    await api("admin/members/" + login, { action: "access", active: false });
    expect(
      (await fetch(origin + "/api/state", { headers: { cookie: member } }))
        .status,
    ).toBe(401);
  } finally {
    cookie = owner;
    await fetch(origin + "/api/files/" + doc.key, {
      method: "DELETE",
      headers: { cookie, origin, "X-Relay": "1" },
    });
    const user = await accounts.findOne({ login });
    if (user) {
      await entries.deleteMany({ scope: user.workspace + "/" + login });
      await accounts.deleteOne({ _id: user._id });
    }
  }
});
