# Operations

## 1. Setup

Open **Operations → Setup**. A new admin in a fresh non-demo deployment also sees this guide in an empty chat. Select any step or choose **Set up later**. Relay saves the current step per login. Changing the password invalidates other sessions. Save it privately since the initial installer password will no longer work. Enroll a passkey, add a provider and MCP, test access, discover allowed devices and tools, then open the dashboard generator to review the scope before running it.

## 2. System health

Administrators can refresh service health and download a numeric snapshot under **Operations → System health**. CPU samples one web process, disk reports free upload space, the heartbeat expires after 45 seconds. Request metrics and tool events cover your previous 24 hours. Unavailable events do not include every upstream error. Test each connection explicitly. The release button contacts GitHub on demand.

## 3. Device explorer

Select a server and device. The top strip uses the last recorded sample within 24 hours. Tool buttons issue individual scoped reads, while Sample now records a full sample and may trigger configured notifications. Chat with device switches the chat target. Open AI insights to send numeric history to a configured model. This catalog exposes DHCP aggregates and read history. Firewall rules are not exposed. A dash means no value was observed.
