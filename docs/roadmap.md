# Relay delivery plan

Each phase requires its own tests and local commit. Live validation is restricted to reads on home-ax3, Netherlands v3 and netherlands-v2. Use disposable fixtures for mutations, delivery and fault injection.

1. Metric history, collection controls, retention and trends.
2. Live network map, traffic animation, digital twin and tunnel comparisons.
3. Conditional alerts, anomaly detection, health scores, forecasts and evidence-based diagnosis.
4. Generative charts and artifacts, branches, council, context, citations, suggestions, canvas, widgets, dashboard builder, heatmap, NOC, palette, split view and picture in picture.
5. Network replay and historical comparisons.
6. Visual workflows, templates, chat to agent, teams, schedules, event watchers and reviewed remediation with rollback.
7. Telegram bot and Mini App, Grafana, Prometheus, webhooks, Kuma, Home Assistant, NetBox and PWA notifications.
8. Configuration timeline, version comments and drift, impact preview, approvals, audit, privacy and secrets.
9. Model routing, quotas, fallback, semantic and prompt caching, Ollama, benchmarks and knowledge retrieval.
10. Voice wake, interruption, charts, spoken reports, memory, floating controls and Tauri.

## 1. Network history

Open /network, choose the MCP connection and router and use Sample now. A sample runs eight approved read operations. The underlying MCP may batch interface reads. No sampling runs on page load. Administrators can select up to eight routers and a 5, 15 or 60 minute interval. Set the interval to Off and save to stop. Changing the connection revision invalidates that schedule and isolates old readings. Viewers cannot sample. Manual and scheduled reads share a 20 second minimum interval per router.

The worker expires hourly buckets after 30 days. Reads enforce the cutoff even before cleanup. Short histories preserve individual measurements. Longer histories show up to 240 time buckets with minimum, mean, maximum and count. CSV uses UTC and base units. Failed measurements stay missing. A sum of interface rates can include both an overlay and its underlying link.

Verified with unit, isolated Mongo/MCP and Playwright tests. Two manual samples per real router returned all eight readings each. Tested router selection and one-hour graphs in Chromium including a 390 px viewport. Scheduled reads and grant revocation were exercised only in the isolated lab.

## 2. Network map

Use Network map inside /network. The map refreshes from stored measurements every 30 seconds. Use Sample now or the existing opt-in schedule for new readings. The selected router fans out to up to five interfaces, with one active on small screens. Select any other interface from the comparison table. Flow direction is based on the larger instantaneous rate. Stale or failed samples stop moving. The 24-hour table shows running observations, transitions between adjacent observations, RX/TX means and passive RTT p95 where provided. No active latency probe runs.

Remote peers require a manual link between two observed ports. These notes are scoped to the Relay login and connection revision. Simulate outage highlights the measured rates at risk on the selected interface and the mapped endpoint. This does not predict alternate routing. No action is dispatched to RouterOS.

Verified tunnel filtering and simulation on 32, 12 and 18 interfaces across the three real routers. Repeated observations covered 9, 9 and 12 tunnel interfaces respectively. No passive RTT was returned. Local lab tests also cover permission denial, invalid endpoints, link management and missing data.

## 3. Health and alerts

Health & alerts shows the most recent sample within 24 hours for each router. The fleet mean excludes unscored routers. Scores require CPU, memory and interface data. They start at 100 and deduct points for CPU at 80/95 percent, memory at 85/95 percent, falling uptime, fewer running interfaces and loss of all observed IPv4 routes. Review timestamps and coverage before interpreting this as service health.

Rules combine up to four conditions with any or all, requiring 1 to 12 consecutive samples. Drop compares adjacent readings. Unusual requires eight prior readings and compares the absolute deviation to the largest of 4.5 median absolute deviations, 15 percent of the baseline median and a floor of five percentage points for CPU and memory or one unit otherwise. An unknown value cannot resolve an incident. Rules run on new samples only. Automatic sampling remains opt-in.

Forecasts require six observations over at least 30 minutes and R² of 0.6 or higher. Linear extrapolation is bounded by the observation span or one hour, whichever is shorter. Analyze causes sends only a numeric summary, tool errors, timestamps and up to eight samples to the API provider selected here. The optional watcher uses the same budget controls and runs once on opening an incident. It can provide hypotheses and has no access to router tools. A provider revision change requires recreating its watcher.

Verified threshold transitions, unknown values, deduplication, pause, recovery, forecasts, spend accounting and concurrent watcher claims with fixtures. Checked the scores against saved real observations from all three routers and tested the mobile layout. No automatic watcher or model billing was enabled on the live account.
