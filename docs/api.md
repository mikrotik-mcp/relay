# HTTP and streaming API

[All guides](README.md) · [Server entry point](../apps/api/server.ts) · [Request contracts](../packages/core/contracts.ts)

Relay's web client uses a same-origin API. These routes describe this checkout. For a monitoring integration use the [bridge](#integration-bridge) instead of sharing an owner session.

## Compare two demo routers

Run this from the checkout with Bun and a fresh [demo](../README.md#quickstart). Bun reads the local `.env`. The example logs in as the disposable owner, reads the two fixture routers, saves observations in Relay and logs out.

```sh
bun -e '
const { ORIGIN, DEMO, OWNER_PASSWORD } = process.env
if (DEMO !== "true" || !/^http:\/\/localhost:\d+$/.test(ORIGIN))
  throw Error("Run this against a local demo only")
let cookie = ""
async function post(path, body) {
  const response = await fetch(ORIGIN + "/api/" + path, {
    method: "POST",
    headers: { Origin: ORIGIN, "X-Relay": "1", "Content-Type": "application/json", Cookie: cookie },
    body: JSON.stringify(body),
    redirect: "error"
  })
  if (!response.ok) throw Error(path + " returned " + response.status)
  return response
}
const login = await post("login", { login: "owner", password: OWNER_PASSWORD })
cookie = login.headers.get("set-cookie").split(";")[0]
try {
  const result = await post("devices/lab/check", {
    operation: "get_system_resources", devices: ["lab-edge", "lab-west"]
  })
  for (const row of await result.json()) console.log(row.device, row.value ?? row.error)
} finally {
  await post("logout", {})
}
'
```

Look for `lab-edge CPU 17%` and `lab-west CPU 24%`. A response can contain both successful and failed rows. Check each device before computing a total. A failed operation has no usable measurement.

## Sessions and requests

- `GET /health` checks MongoDB and Redis and returns readiness and demo mode. Check MCP and provider connectivity separately.
- `POST /api/login` accepts JSON with `login` and `password`. The HTTP-only `relay` cookie uses SameSite Strict and expires after 12 hours. Subsequent requests use the same session.
- `POST /api/logout` revokes the session identified by the current cookie. `POST /api/logout-all` ends every active session for the signed-in account, including this one. Both clear the browser cookie.
- Include the exact configured `Origin` and `X-Relay: 1` on every non-GET API request, including login. Send JSON unless the handler accepts an upload. The API body limit is 4,000,000 bytes.
- For a 400, verify the schema and upstream availability. For a 401, check credentials or sign in again. For a 403, check origin, request headers and grants. Avoid logging cookies, secrets or raw device payloads.

### Passkeys

These endpoints use the same origin and request headers as password login. Options return `{ ticket, options }`. Send the browser’s WebAuthn JSON response with the matching single-use ticket. Always request fresh options after a failed attempt.

| Route | Request and result |
| --- | --- |
| `POST /api/login/passkey/options` | Send `{}` for discoverable authentication, or `{ hint: passkeyHint }` to limit the explicit picker to the returning account’s registered keys. The ticket expires in ten minutes. |
| `POST /api/login/passkey` | Send `{ ticket, response }` from explicit or conditional authentication. Successful verification issues the same session cookie as password login. |
| `GET /api/passkeys` | List the signed-in account’s key IDs, names, creation and last-use times, device and backup flags. When recorded, `aaguid` identifies the authenticator type. Known IDs include a `provider` object with `name` and optional `icon` and `iconDark` image data URLs. |
| `POST /api/passkeys/options` | Send `{ password }` to confirm the current account and get registration options valid for three minutes. |
| `POST /api/passkeys` | Send `{ ticket, name, response }` to register a verified credential. |
| `PATCH /api/passkeys/:id` | Send `{ name }` with a trimmed name of 1–60 characters. |
| `DELETE /api/passkeys/:id` | Send `{ password }` to revoke the key. Use the ID from the account list. |

Successful login, registration and logout responses include an encrypted, origin-specific `passkeyHint` valid for 30 days. It can select credential IDs for a picker but cannot create a session. Missing, invalid or expired hints and accounts without keys use discoverable login. For a filtered request the server binds the account to the single-use ticket and checks credential ownership. Discoverable login requires a matching user handle. Both modes require a verified signature and user verification.

## Stream a chat turn

1. Obtain the active profiles from `GET /api/state`. Use the connection key and an authorized device alias. Check the [turn schema](../packages/core/contracts.ts) for compatible fields.
2. Create a chat or choose one from history. Submit the turn to `POST /api/chats/:id/runs` and keep the returned `key`.
3. Connect an EventSource to `/api/runs/<key>/events`. Parse each message’s JSON data, keep the event ID and close on `type: "end"`. On reconnect, `Last-Event-ID` resumes after that sequence. A dropped stream alone does not establish completion.
4. To stop the run, use `POST /api/runs/:id/cancel`. Reload the chat to see the stored timeline and evidence. Avoid repeating a submission after an ambiguous response.

## Route index

Paths below are relative to **`/api`**. Replace colon-prefixed parameters with URL-encoded keys. Each linked handler defines the payload, authorization and response for its group.

### [Workspace and conversations](../apps/api/server.ts)

| Task | Routes |
| --- | --- |
| Session | `POST /login` · `POST /logout` · `POST /logout-all` · `GET /state` |
| Navigation | `GET /history` · `POST /folders` · `DELETE /folders/:id` |
| Conversation | `POST /chats` · `GET /chats/:id` · `PATCH /chats/:id` · `DELETE /chats/:id` · `POST /chats/:id/title` |
| Turn | `POST /chats/:id/runs` · `GET /runs/:id/events` (SSE) · `POST /runs/:id/cancel` |
| Context | `POST /instructions` · `POST /memory` · `POST /incidents` |
| Skills | `POST /skills` · `PUT /skills/:id` (edit) · `POST /skills/:id` (enable, disable or remove) |
| Files | `POST /files` · `GET /files/:id` · `DELETE /files/:id` |
| Activity | `GET /usage` · `POST /notifications/:id` |
| Audio | `GET /tinyasr/:pack` · `POST /speech` · `GET /live` and `GET /voice/:lang` (WebSocket) |
| Local subscription | `GET /subscription/link` (WebSocket) · `POST /subscription/detect` · `POST /subscription/account` · `POST /subscription` |
| Discovery | `GET /acp-registry` · `POST /provider-models` |
| Connections | `POST /profiles` · `POST /profiles/:id/test` · `DELETE /profiles/:id` |
| Apps | `GET /apps/:id/icon` · `GET /apps/:id/access` · `POST /apps/test` · `POST /apps/:id/test` · `PATCH /apps/:id` |
| Diagnostics | `GET /devices/:id/mentions` · `GET /devices/:id/readings` · `POST /devices/:id/check` · `GET /devices/:id/live` (SSE) |
| Operations | `POST /operations` · `POST /operations/:id` |
| Approval lifecycle | `POST /approvals/:id/confirmation` · `POST /approvals/:id/review` · `POST /approvals/:id/decision` · `POST /approvals/:id/resume` · `POST /approvals/:id/reconcile` |

### Usage report

`GET /api/usage?group=dashboard` returns the signed-in member’s daily provider totals, breakdowns by model, agent version and skill, available agent versions, distinct sessions and message counts. Costs use millionths of a US dollar. Use `priced` and `n` to distinguish partial estimates from fully priced totals. `cacheInput` counts input tokens on records with a cache measurement.

Apply the same optional inclusive UTC `from` and `to` dates and `agent` version ID to this report, `GET /api/history?kind=usage` and `GET /api/usage?csv=1`. Omit `agent` for all usage or pass `direct` for activity without an agent version. Report totals cover all matching records regardless of the history cursor.

### Feature modules

Append each path to its module prefix. A slash alone denotes the module root. For example, a series request uses `GET /api/metrics/:mcp/series`.

| Prefix and handler | Routes |
| --- | --- |
| [`/subscriptions`](../apps/api/subscriptions.ts) | `GET /:mcp?revision=…` (SSE) · `POST /:mcp/:session` ([controls and events](live.md#subscription-api)) |
| [`/metrics`](../apps/api/history.ts) | `GET /:mcp` · `PUT /:mcp/watch` · `POST /:mcp/sample` · `GET /:mcp/series` · `GET /:mcp/frames` · `GET /:mcp/twin` · `PUT /:mcp/link` |
| [`/metrics` health](../apps/api/history.ts) | `GET /:mcp/health` · `POST /:mcp/rule` · `PUT /:mcp/rule` · `POST /:mcp/diagnose` |
| [`/studio`](../apps/api/studio.ts) | `POST /generate` · `POST /interfaces` · `GET /reading/:id` · `GET /board` · `PUT /board` · `GET /run/:id` · `POST /council` |
| [`/reports`](../apps/api/reports.ts) | `GET /` · `POST /publish` · `POST /run/:id` · `POST /agent/:id` · `POST /preview` · `POST /schedules` · `POST /schedules/:id` |
| [`/reports` workflows](../apps/api/reports.ts) | `POST /flows/preview` · `POST /flows` · `POST /flows/:id/run` · `DELETE /flows/:id` |
| [`/intelligence`](../apps/api/intelligence.ts) | `GET /` · `PUT /` · `POST /documents` · `DELETE /documents/:key` · `POST /search` · `DELETE /cache` · `POST /benchmark` |
| [`/integrations`](../apps/api/integrations.ts) | `GET /` · `POST /` · `POST /vapid` · `POST /:key/register` · `POST /:key/test` · `PUT /:key` · `DELETE /:key` |
| [`/governance`](../apps/api/governance.ts) | `GET /` · `PUT /controls` · `POST /rotate` · `GET /config` · `POST /config` · `POST /comment/:key` · `POST /impact` |
| [`/admin`](../apps/api/admin.ts) | `GET /members` · `POST /members` · `POST /members/:login` · `POST /policy` |

## Integration bridge

These endpoints live outside the browser API. Configure them in [Settings → Integrations](roadmap.md#7-integrations). Use the generated connection key in the URL and the matching authentication method. The [bridge handlers](../apps/api/integrations.ts) share a limit of 300 requests per minute.

| Endpoint | Caller |
| --- | --- |
| `GET /bridge/:key/metrics` | Prometheus with the integration bearer |
| `POST /bridge/:key/hook` | Webhook sender with the secret and a unique event |
| `POST /bridge/:key/telegram` | Telegram webhook with the registered secret |
| `POST /bridge/:key/mini` | Telegram Mini App with signed launch data |
