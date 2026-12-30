# Chat and evidence

[All guides](README.md) · [Choose a provider](operator.md#provider-models) · [Read catalog](network.md#read-operations)

## First conversation

Choose **Chat → +**, select **Lab MCP** and **lab-edge**, then send **CPU and uptime for lab-edge**. The demo uses scripted responses. For open-ended questions, configure a [real provider](operator.md#real-services) that supports tool calls.

Try **مصرف CPU روتر lab-edge چقدره؟** (“What is the CPU usage on lab-edge?”). Expect 17% in the fixture. Expand evidence to see the timestamp and portal reference. Try **Hello** for ordinary chat.

**Disposable lab only.** Select **Change**, enter **rename lab-edge to office-edge**, review the old and proposed values, then accept or reject. The demo identity is synthetic and resets with the fixture process. Conversation records survive restart. The demo microphone generates a scripted question when audio frames arrive.

Check the model in the header, or in the composer on mobile. **Network context** shows the selected router and recent evidence. The picker controls the current conversation. Check [routing and fallback](roadmap.md#9-model-routing-and-knowledge) before sending sensitive questions. A workspace rule may select another provider for eligible turns.

## Mentions

In a chat, type `@` or use the **@** button. Search a router name or an operation such as `get_system_resources`. Arrow keys and Enter select a match. The arrow beside an MCP browses its routers and tools. Selecting the MCP itself adds its accessible routers. Repeat to combine connections. Remove a chip to narrow the selection. Tags are saved per draft and restored when editing a previous message.

Mentions replace the header selection for that message. Each tool applies only to the routers in its own MCP group. Choosing a tool first uses the active router on that connection if available. A group without a named operation lets the model choose appropriate reads. The composer shows the minimum check count. Relay allows at most eight checks per turn, including combinations of explicit routers and operations. Mentions are read-only and incompatible with attachments and change mode. The menu shows only reviewed reads, not arbitrary tools advertised by an MCP server.

For an **OpenVPN usage** report, mention a router, type `@openvpn` and choose `analyze_ovpn_usage`. The card uses the MCP's default reporting window. Select a column to see sessions that **started** on that date, or choose **All days** to reset. The ring shows the download share. Each column includes the full transfer for its sessions, even when they span multiple days. Session time adds up across users and can exceed the reporting period. A live-only source cannot establish past usage.

**Usage by user** ranks accounts by total transfer across the report. Choose a name to open its daily chart, then select a day to see download, upload, connection time and sessions. The arrows switch accounts. **All users** returns to the ranking. The chart uses the full accounting totals even when only a sample of recent sessions is available. **Browse sessions from MCP** reads matching sessions in pages of 50. The session list has its own update time because active counters can change after the report.

For text chats outside privacy mode, Relay encrypts the account breakdown and recent sessions with the run. The model, event stream and shared metric receive only totals. IP addresses and caller IDs are discarded. Opening a saved report reads the stored breakdown without contacting the router. For older reports, **Load user details from MCP** explicitly reads the report dates again. This may show newer accounting figures. Access requires the original chat scope and the same authorized MCP connection revision.

In **Settings → Chat visualizations**, choose which MikroTik read tools show charts or summary cards in chat. All are enabled by default. These display settings apply to new and saved messages in this browser. Hiding a card keeps the tool available and its result visible in run details. Revisiting a card uses the recorded observation and makes no new router request.

When a table repeats values already shown in the visible charts, open **Table view** for the original rows. Relay checks each router, column and value before collapsing a table. Additional analysis, totals, mismatches and unrecognized formats stay visible. Copy and report exports retain the original answer.

## Skills

Open **Skills** to search 24 built-in MikroTik procedures by purpose or MCP tool. Choose **Add skill** to enter a name, instructions and one to eight read-only operations. **Create and install** saves the skill to your account. Find it under **My skills** to edit or delete it. Install a skill, choose **Use in chat** or select it above a draft, then choose a router or @mention multiple devices. Skills run for one message and show their name and version alongside Relay’s answer. Disable or uninstall a skill to prevent new uses. Previous messages retain the original attribution. Each user has a separate library.

Try a resource check on one router before adding a second. If a combination needs more than eight checks, split the request. Review [personal skill limits](operator.md#personal-skills) before sharing instructions.

## Inspect a reply

| In **Inspect run** | What to check |
| --- | --- |
| Overview | Confirm the request, outcome, model and usage. |
| Evidence | Filter by router or operation. Match each observation to a tool result. |
| Flow | Follow the recorded stages of the turn. |
| Compare | Select another run and check that device and operation match. |
| Report | Review the Markdown, observation JSON, summary image and print view before exporting. |
| Diagnostics | Review coverage, request fields and the read-only run snapshot. |

**Copy** takes the answer. **Retry** starts another run and can consume quota and repeat reads. Use **Studio → Branches** to continue from a different response. [Run workspace details](agents-kit.md#operator-guide) · [Context, Council and Canvas](roadmap.md#4-studio)

## Files and history

Use **+** to attach a file and review the sanitized preview before sending it to the provider. File turns disable router tools. Use a separate message for a device read. See [formats and limits](operator.md#real-services).

Use **Ctrl/⌘ K** to search and the conversation menu to rename, move or archive chats. Editing a prior prompt lets you continue along a new branch. Check the active branch before using the latest message as context. Deleting a folder keeps its chats. [Retention and restore](operator.md#retention-and-restore)

## RouterOS reference with LM Studio

1. Load a tool-capable model in LM Studio and start its local server. In **Settings → Providers → Custom provider**, choose **LM Studio**. Enter the OpenAI API base shown by your server or proxy. Select **OpenAI Responses** and enable **Tool support**. For an existing custom connection, set **Model server** to **LM Studio** in the editor. Relay adds `/responses` and sends prior calls inline with `store: false`.
2. Select your local model (for example `meta/muse-glimmer-1.5`) in chat. Choose one MikroTik MCP with `memory_knowledge` available directly or through `invoke_tool`. Check any routing overrides in **AI & knowledge**.
3. Try “Which RouterOS command shows CPU load? Cite the manual and do not query the router.” For a live comparison, select routers and ask “Check their current CPU loads too.”

For a question with conditions, try “Compare active routes on the selected routers. Show the read-only CLI syntax for just the active entries. Cite the manual and identify anything inferred.” Expand **Run details → RouterOS reference** to inspect the lookup. Ask for the missing evidence if the answer makes a claim about a past event from current state alone.

- The model chooses when to call `memory_knowledge`. It can supply a topic or command and separate filter terms. Relay ranks up to 30 candidates per search and passes at most four passages back. For qualified CLI requests it can look up the exact path and read its option links. Space-separated paths are joined only when supported by a matching path in the results. A related example is not proof of support on a particular version.
- Each turn permits three distinct model lookups, with identical requests reused. A lookup can make up to four read-only graph calls, including a narrower example search for long filters. Returned node IDs are valid for follow-up within that turn. Relay reserves a final answer step when the tool budget runs out. For interactive, read-only chats and their automatic titles, Relay uses the model server selected in Providers (LM Studio or Ollama). The timeout in milliseconds limits gaps in streamed output. Waiting for HTTP headers and waiting for the first output each get one timeout window for loading plus one per concurrent request on the same server when the stream starts. This count is local to the Relay process. MCP reads have separate limits. Cancel stops the run, and agents and change requests keep their overall deadlines.
- This is retrieval at answer time. It does not update model weights, save device notes or execute CLI commands. Live readings require a separate `inspect` call. Missing references are reported in the trace. Verify syntax against your RouterOS version before use.
- Reference lookup stays off for multi-server mentions, explicitly selected operations, skills, scheduled agents, changes and attachments.

## Device memory in chat

In workspace settings, enable incident search and MCP device notes for admins. Connect a MikroTik MCP server with memory enabled and a device-scoped entity. Use **+ → MCP Memory** to check the ten most recent active notes or write a new one. **Save answer to MCP** opens the same editor with the answer filled in. Pick the destination when there are several routers.

In a single-router text chat with tools enabled, ask “Remember that this router is in rack 2.” The model can suggest a draft. Review the content and type, then select **Confirm & save**. Only this action calls `memory_remember`. No RouterOS operation runs during a save. Notes are shared according to the MCP server’s permissions. Conflicting facts may archive prior entries. Keep credentials and configuration exports out of notes. If confirmation fails, reload the notes before retrying.

Relay checks `memory_get_scope` and reads `memory_review` for the selected device. It does not automatically include saved notes in model prompts. The demo provider can propose drafts, but persistent device notes require an MCP server with memory support.

## Voice and dictation

**Settings → Voice** defaults to on-device TinyASR and editable drafts. Download the models you need and leave **Speech language → Auto-detect** selected. Each recording uses one language from your downloaded models. If you previously saved a specific language, switch to **Auto-detect** and save once. The 38 models cover 94 language, dialect and script choices. The Downloaded filter lets you remove shared packs from this browser. Press the microphone in chat and allow microphone access. Live text appears above the composer. Pause or stop to finish the draft. Automatic submission and custom local or cloud speech endpoints are opt-in. See [speech setup](operator.md#live-transcription) for the protocol and model downloads.

**Voice Agent** opens a full-screen [voice conversation](operator.md#voice-agent). A compatible Sotoon connection defaults to Telegram TinyASR, Gemini Neon and Gemini Flash TTS. GPT Live remains selectable separately. Choose a router or mention a group in chat, check the provider and press **Start call**. The agent can speak while checking devices. Open **Call activity** for captions and MikroTik tool results. Review proposed changes in **Devices → Changes**.

Use the microphone for an editable message and the waveform for a conversation. Check the [voice setup](operator.md#voice-agent), [language packs](operator.md#live-transcription) and [GPT Live requirements](operator.md#gpt-live-calls) before testing audio.
