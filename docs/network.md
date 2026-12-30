# Inspect routers

[All guides](README.md) · [Connect an MCP](operator.md#apps-and-mcp-connections) · [History and alerts](roadmap.md)

## Compare devices

1. Open **Devices → Diagnostics**. Pick a server in the diagram. **Check access** verifies the connection and the aliases Relay can reach. If a router is missing, check both the upstream scope and your Relay grant.
2. Select **System resources** in the read menu. Choose one router or compare the current page of up to eight. Use the next page for larger fleets.
3. Match each card to its alias, timestamp and reference. **Run again** requests a new observation. Switching checks changes the result set. A failed read leaves a gap. Treat an unavailable reading as unknown.
4. In the demo, **Compare 2 routers** returns **17%** and **24%** CPU. Both routers report **768 MiB** used out of **1 GiB**.

![Lab MCP comparison showing the two synthetic routers and their CPU, uptime and memory](../assets/devices.png)

## Overview

After sign-in the home page opens **Overview**. Choose a router, then **Refresh sample**. This runs nine read-only checks on the selected MCP profile. A page reload retrieves saved observations scoped to the current account and connection revision. Refresh is manual. Check the timestamps before comparing samples. A failed refresh keeps previous values visible with an error. For other checks open **Devices**. **Ask Relay** starts a chat with that router selected.

- **Rates** samples running interfaces in groups of up to ten. The groups are read sequentially. RX and TX are rates in bits per second. **Counters** shows cumulative bytes. The two directions share a scale and interfaces are ranked by their sum. Hover, tap or press the arrow keys to select an interface. Expand the table for exact values. Dynamic interfaces with names outside the allowed set are excluded from rates and counted separately.
- **Memory** is total minus free. The dashboard uses binary units. **WireGuard** counts recent handshakes within 180 seconds, separately from older, unknown and disabled peers. A recent handshake alone cannot prove reachability. PPP and IPsec show active sessions. **Routes** includes unnumbered dynamic entries, with separate IPv4 and IPv6 totals.
- The chat stores each chart with its tool evidence. The model receives a text summary. Raw route tables, VPN keys and configuration diffs stay out of chat. The interactive OpenAI-compatible Gemini Neon router read path allows up to 4096 output tokens per step and 120 seconds per turn, with the workspace budget checks still applied.

## Read operations

These are the identifiers for mentions, skills and diagnostics. Availability depends on server support and access. The [catalog](../packages/core/catalog.ts) defines the allowed operations.

| Question | Tool | Interpret the result |
| --- | --- | --- |
| Is the router busy? | `get_system_resources` | Read CPU, memory and uptime together. |
| Which router answered? | `get_system_identity` | Check the reported name against the selected alias. |
| Are sensors reporting? | `get_system_health` | Compare only sensors the device exposes. |
| What does it support? | `get_device_capabilities` | A failed probe leaves support unknown. |
| Which links are running? | `list_interfaces` | Check interface state before comparing throughput. |
| How fast is traffic moving? | `monitor_interface_traffic` | Compare RX and TX in bit/s. |
| How much traffic passed? | `get_interface_stats` | Counters accumulate and may reset. |
| How many IPv4 routes are active? | `list_routes` | Compare active and total routes. |
| What about IPv6? | `list_ipv6_routes` | Keep address families separate. |
| Who has a lease? | `list_dhcp_leases` | A lease can outlast a connection. |
| Are WireGuard peers exchanging handshakes? | `list_wireguard_peers` | Check the age and unknown count. |
| How much data did OpenVPN sessions transfer? | `analyze_ovpn_usage` | Select a start date in the chart to inspect its sessions. The MCP supplies the window. Live-only accounting cannot establish historical usage. |
| Are PPP sessions open? | `get_ppp_active` | Counts reflect this sample. |
| Are IPsec peers active? | `get_ipsec_active_peers` | Inactive tunnels need separate investigation. |
| Has configuration changed? | `config_check_drift` | Check that a baseline exists first. |
| Which snapshots exist? | `list_config_snapshots` | Check timestamps before choosing a comparison. |
| How do snapshots differ? | `diff_config_snapshots` | Read the summary without restoring either version. |
| Is Safe Mode active? | `safe_mode_status` | Verify session ownership separately. |

## From a reading to a decision

- To see a trend, open **Network history** and choose **Sample now**. An Overview refresh and a history collection have different scopes. [Sampling, retention and CSV](roadmap.md#1-network-history)
- To compare paths, open **Network map**. For a past incident, select two recorded frames in [Replay](roadmap.md#5-replay).
- To build a dashboard, open **Overview → Create chart**. Try “Compare CPU and memory across all routers for the last 12 hours.” Inspect the tool calls and save the widgets to [Canvas](roadmap.md#4-studio).
- **Monitor Safe Mode** follows status. **Changes** opens a separate review workflow. A preparation can change a live device. Read [approval and recovery](operator.md#review-and-recovery) before using it.

### Disposable lab exercise

In **Devices**, try **Monitor Safe Mode** for scoped status updates. Open **Changes** and select **Safe Mode**, choose a lab device, and enter a temporary identity and a reason. **Review plan** reads state. **Approve temporary changes** stages the rename. Choose **Roll back** to verify the original identity. In **Agents & schedules**, publish a read-only report, preview its next occurrences, then activate it. **Usage** reports charged estimates separately from unavailable amounts. These examples use synthetic data.
