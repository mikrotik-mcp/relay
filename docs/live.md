# Live network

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
- Canvas keeps a rolling in-memory view of up to 1,800 measurements per widget. Reopening a live widget starts a new window. Use Replay for retained measurements.
- History defaults to **0 days**. When enabled, observed overview, interface and VPN metrics are sampled into ten-second slots. This is viewer-driven recording. Use Network history sampling for unattended collection. Private accounts, sessions, addresses, log messages and raw tool payloads are excluded from replay.
- The configured retention window is enforced on reads. MongoDB expires completed hourly buckets asynchronously. Lowering the duration shortens expiry. Setting it to zero clears the saved live buckets for that connection. Live history and scheduled Network history are independent.
- For missing data, check the dashboard URL from inside the web container, the bearer token, device grants and MCP version. Check reverse proxy buffering for SSE and WebSocket upgrade support between Relay and the dashboard. A working MCP tool connection alone does not establish a dashboard feed.
