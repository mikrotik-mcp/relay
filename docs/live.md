# Live network

## Pause and return

**Pause** keeps the last readings visible. **Resume** reconnects without clearing the view. Relay remembers the setting for this account in this browser. Live network tabs share one pause control per MCP connection. Chat traffic panels and Canvas interface widgets have their own controls. **Freeze** in Logs holds the displayed rows independently of the connection.

Leaving a view or hiding the browser tab suspends its live streams and polling. Returning reconnects only views you left running. MCP subscriptions check the new catalog before restoring a resource. Relay never repeats one-time checks, imported recordings or AI requests during restoration. Server-side log watches, scheduled jobs and history sampling continue independently.

Recent readings and filters are kept in a bounded cache for this tab. On HTTPS or localhost, reload restores encrypted snapshots for the same login session. Privacy mode, unavailable browser storage or missing Web Crypto can limit snapshots to memory. Signing out clears the cache. Use Replay for retained history.

## Compare live logs

Open **Live network → Logs** for a newest-first view of up to 120 events per router. The colored tracks use the same time range and height scale. Each bar counts matching events in one of 60 equal time intervals. A blank interval means there are no matching entries in the retained sample. Entries without timestamps appear at the end of the list and do not contribute to the chart.

Search messages, topics or router names and choose a severity. Select a router track to focus the list while keeping the other tracks for comparison. Open an event to see the available message and mark its time interval across routers. Scrolling back or opening a row freezes the displayed sample. Choose **Follow** to return to the newest sample. **Pause** stops the feed.

If a log stream stops advancing for the MCP connection timeout, Relay checks the latest log page for that router using the same read access. An unchanged tail keeps the stream open. If the history has advanced, Relay processes the snapshot and reconnects. A watch flags the interruption because events might have left the router buffer before recovery.

**Draft analysis** prepares counts by router, severity and topic for the visible results. Review the draft in chat before sending. Log messages are excluded from this draft. The dashboard respects the server’s message visibility settings.

### Analyze selected logs or watch the next hour

Open [Live → Logs](http://localhost:4391/live?tab=logs) on a local installation. **AI analysis** requires an administrator, a live MCP connection and a model. Workspace privacy mode disables it. The selected provider receives log text, which can still contain IP addresses, names and identifiers after secret redaction. Use the counts-only draft above if you prefer to keep message text local.

- **Analyze selection** — Check up to 48 log rows across routers. The first selection freezes the timeline. Hold **Shift** and click another checkbox to select or clear the visible range, including both ends. The second checkbox determines the action. If the range exceeds the limit, the selection stays unchanged. Search and router tracks filter the view without clearing your selection. Review the timestamps and remove individual rows in **Selected events**. Choose a model, optionally enter a question and start the analysis.
- **Start watch** — Choose up to 16 routers and a duration. The default is 60 minutes. The server collects new events independently of the visible filters. Leaving the page or pausing the display keeps the watch running. The dial shows elapsed time. The bars show each router’s share of observed events. **Incomplete coverage** identifies routers with gaps, even when the dial reaches 100%. Use **Cancel** on the active watch to discard the collection before inference begins.
- **Read the report** — Open a timestamped entry in **Reports**. Expand the full text, copy it or download the Markdown file. To request a different language from the dashboard, specify it in **Analysis focus** for either report mode. The model receives the focus question and is asked for an incident timeline, evidence by device, impact, confidence, alternative explanations and read-only checks. It has no tools to run commands. Times in the report prompt are UTC. The dashboard shows local times.

Each user can have one watch and one selection analysis active per MCP connection. A nonempty report uses one metered model request. Watches send counts by router, topic and severity with representative examples (up to 48), not a full log archive. Messages are limited to 320 characters. Old snapshot entries and undated snapshot entries are excluded. Undated live arrivals use their arrival time. For live batches with dated events, Relay sends the range of differences between arrival time and the newest accepted timestamp in each batch. Negative values mean the router reported a time ahead of Relay. Delays and clock differences can affect which events fall inside the window and how their order compares across routers. Relay preserves the original timestamps. Disconnects and restarts can also affect coverage. An empty watch does not establish that the network was healthy.

Collection checkpoints and completed report text are encrypted in MongoDB. Relay discards the checkpoint before inference, lists the ten most recent reports with active work first and expires records 24 hours after start. An interrupted collection can resume with a coverage warning. Interrupted inference is not automatically repeated. Changing the live connection, model revision or access policy may stop a watch.

## Find a client

Open **Live network → Clients** and search by hostname, IP address or router. Choose a status or a router to narrow the results. The dial counts clients in the search and router scope before the status filter. The list count includes all filters. Each colored square represents a client on that router, with a count for any beyond the first 60. Status labels come from MCP. A bound lease alone does not confirm that a device is online.

Expand a client to read its existing IPv4 simple queue every five seconds. You can compare one client per router, including the same address on different routers. Zero is a measured rate. When there is no queue rate, Relay says so. Collapse the row or pause the feed to stop polling.

## Compare interfaces

Open **Live network → Interfaces**. Each router has its own search box and **All**, **Up** and **Inactive** filters. Select a row to start charting that interface. Changing the selection resets that chart's samples. Filtering leaves the chart running.

Blue RX and orange TX bars compare rates with the largest current reading on that router. They do not measure link capacity. A dash means no sample. A running interface can show zero traffic. **Inactive** includes disabled and down links. For evidence about why a link is inactive, add **Live interfaces** to Canvas.

## MCP subscriptions

Open **Live network → MCP subscriptions** or **Devices → MCP subscriptions**. Relay uses the selected MCP connection directly. The dashboard token and the streaming settings below are separate. The picker shows only supported resources advertised by the server. MikroTik MCP 8.0.0 offers inventory, status and Safe Mode. The full catalog arrived in [8.1.0](https://github.com/mikrotik-mcp/mikrotik-mcp/releases/tag/8.1.0).

1. Open the timeline. Use **Check resources** to generate a read on this MCP session. Tool events from unrelated sessions won't appear. A quiet stream doesn't establish router health.
2. Choose a resource and press **Subscribe**. Relay keeps the timeline open while switching the detail view. Changing the picker alone leaves the active subscription running. Check the heading for the active target.
3. Use the slider, previous and next controls, or **Replay** to step through the window. Playback compresses long pauses. **Latest** follows new events. Incident links show opening and closing events and an earlier successful change on the same device when reported by MCP. Proximity does not prove causation.
4. **Save timeline** exports the current timeline window, including the eviction count. Each MCP watch retains up to 40 events. **Open JSON** stops the connection after validating the file and replays it locally. Files must be at most 1 MB. **Stop** keeps the last snapshot on screen. Reconnecting or leaving the page discards local history.

| What to inspect | Resource names |
| --- | --- |
| Sequence of events and incident correlation | `timeline`, `incidents` |
| Fleet and server state | `devices`, `health`, `loss`, `status`, `safe-mode` |
| Wireless, VPN and traffic summaries | `wifi`, `vpn`, `traffic` |
| Signals and investigations | `logs`, `alerts`, `drift`, `attacks`, `audits` |
| Calls and changes | `tools`, `changes`, `failures`, `rollouts`, `transactions` |
| One permitted router | `device/{device}`, `interfaces/{device}` |
| One tool or module | `tool/{tool}`, `module/{slug}` (use a registered name, such as `list_interfaces` or `interfaces`) |

**Interfaces** starts periodic read-only sampling on the chosen router. The first rate can be unavailable until two comparable samples exist. Subscribe to another resource or stop to release the reader. Viewers receive passive feeds only. Relay filters device names against the profile and MCP access scope and omits host addresses, MACs, raw tool arguments and log bodies. Exports can contain router aliases and interface names.

**Proxy upload** requests `get_web_proxy` with `upload_counters=true` on [8.1.1](https://github.com/mikrotik-mcp/mikrotik-mcp/releases/tag/8.1.1) or compatible servers. It requires permission to read the proxy, mangle rules, firewall counters and system resources. Rule counts are cumulative bytes. A matched zero is a measured value. With no match, upload is unknown. Use two readings from the same uptime period to investigate growth.

### Subscription API

Open `GET /api/subscriptions/:mcp?revision=…` with the signed-in session and the current profile revision. Wait for the SSE `catalog` event. Use its session ID in `POST /api/subscriptions/:mcp/:session` with the usual origin and Relay headers. Both requests must reach the same Relay web process and use the same login session.

| Request body | SSE result |
| --- | --- |
| `{"action":"select","topic":"health"}` | `selected`, then `snapshot` |
| `{"action":"select","topic":"interfaces","key":"lab-edge"}` | `selected`, then updates scoped to the chosen key |
| `{"action":"check","check":"resources","device":"lab-edge"}` | `reading` with a system summary |
| `{"action":"check","check":"proxy","device":"lab-edge"}` | `reading` with counters |

POST acknowledges queuing. Wait for the result before sending another command. Handle `unavailable` for rejected operations, `ended` for a closed stream and `tick` as a heartbeat. Route each snapshot by its `topic`. Close the EventSource to unsubscribe. Relay rechecks login and profile validity during the stream.

## Dashboard streaming

Open **Apps → your MikroTik MCP → Live streaming** as an administrator. Enter the dashboard base URL reachable from the Relay web process and a dashboard bearer token if required. The MCP tool endpoint and the dashboard are separate services. Use a trusted endpoint. Test the connection, check the router list, enable streaming and save. Use the same dashboard and MCP device aliases.

The test checks the permitted inventory against the dashboard and samples the first matching router. Open **Live network** to check every router. Recheck the settings after editing a connection. Relay binds them to its revision. The browser connects only to Relay. Dashboard credentials stay encrypted on the server.

## Where to start

| View | What it does |
| --- | --- |
| Chat | After interface, traffic or counter evidence, choose **Watch live traffic**. Pick a port, inspect RX/TX, switch time windows, expand, pause, download CSV or keep a local snapshot. Pin a live RX widget to Canvas. |
| Overview | Compare CPU, RAM, uptime and interface traffic. Select one router or up to 16 together through the all-routers view. |
| Interfaces and Events | Inspect reported rates and port state transitions observed while viewing. A cold or missing counter has no measured rate. |
| Clients | Select a client for existing simple queue rates. Missing queues cannot provide rates. Relay avoids bulk accounting reads that can reset counters. |
| VPN | View WireGuard, PPP and IPsec counts. Choose **Watch OpenVPN usage** per router for an initial report and another read 30 seconds after each completion. Open an account to see its daily totals and recent sessions. Session dates are grouped by start day. Live-only data cannot reconstruct older sessions. Deltas compare matching windows and omit decreasing counters. |
| Logs | Follow the latest 120 entries per router. Freeze, filter or search. Draft an analysis from counts by category and severity. Review before sending. Only administrators outside privacy mode receive scrubbed message text. |
| Connections and Activity | Inspect IPv4 and IPv6 connection counts and recent tool events attributed exclusively to the selected router. Idle activity waits for a matching event. |
| Canvas | Enable **Stream supported metrics** when generating a dashboard or **Live while viewing** in a metric editor. The selected model plans the dashboard and MCP validates readings. Supported fields cover resources, interfaces and VPN counts. Other widgets retain historical or snapshot behavior. |
| AI watch | Select a model with tools, metric, direction, threshold and duration. Keep the tab visible. Two successive matching samples trigger one read-only chat for up to eight selected routers. The watch ends on trigger, expiry or leaving the view. Model use incurs normal quota costs. Local models have access to MCP knowledge where supported. |
| Replay | Set a positive history duration before viewing a stream. Browse recorded hours, change metric and playback speed, seek through measurements and draft a comparison. The displayed timestamps identify each router’s actual observations. |

## Data and limits

- Relay shares each upstream feed per user, connection version, device and channel inside a web process. Visible subscribers receive server-sent events. Closing the last subscriber releases the upstream. Hidden tabs disconnect. Streams renew periodically and recheck session and connection access.
- Interface frames and activity arrive via dashboard SSE. Logs use a server-side WebSocket. Other views refresh through read-only calls. Timing depends on MCP and router latency. Summing interface rates can count a tunnel and its underlying transport twice.
- Canvas keeps a rolling view of up to 1,800 measurements per live widget. Returning to a widget restores its recent samples when available. Suspended intervals have no new measurements.
- History defaults to **0 days**. When enabled, observed overview, interface and VPN metrics are sampled into ten-second slots. This is viewer-driven recording. Use Network history sampling for unattended collection. Private accounts, sessions, addresses, log messages and raw tool payloads are excluded from replay.
- The configured retention window is enforced on reads. MongoDB expires completed hourly buckets asynchronously. Lowering the duration shortens expiry. Setting it to zero clears the saved live buckets for that connection. Live history and scheduled Network history are independent.
- For missing data, check the dashboard URL from inside the web container, the bearer token, device grants and MCP version. Check reverse proxy buffering for SSE and WebSocket upgrade support between Relay and the dashboard. A working MCP tool connection alone does not establish a dashboard feed.
