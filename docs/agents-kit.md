# Agents Kit in Relay

This inventory tracks the 113 families in the [component gallery](https://agents-ui.github.io/agents-kit/components) at [d84ecea](https://github.com/agents-ui/agents-kit/tree/d84eceae9f3d292ed1e0ed976bb18ba45d82d19e). It counts a family once, including composite flows like Chatbot and Tool Calling. Individual examples and alternate visual treatments share families.

## Operator guide

- Open **Compose options** beside the model picker. Quick, Model, Voice, Files, Focus and Guide edit the same conversation draft. Focus offers the conversation, last exchange or a single line. Guide builds a read-only request. Closing retains edits. The regular composer owns mentions and Skill selection. A draft can be sent from either surface.
- Choose **Inspect run** beside a response to explore the recorded turn. Use the header arrows to move between loaded turns.
  - **Overview** replays the response and shows token usage. The context meter needs a matching model limit and input count. Feedback stays in this browser.
  - **Evidence** pairs each observation with its chart and tool details when available. Filter by router or tool and use the up and down arrows in the search field to switch results.
  - **Flow** links a tool to its evidence. On phones, select a tool below the diagram to see its path. Temporary connections are local annotations and never run tools.
  - **Compare** lets you pin a baseline in this browser. With one turn it shows recorded values. With two turns you can review differences and add selected changes to a draft without sending it.
  - **Report** previews Markdown, JSON, a PNG summary and printable HTML. The PNG includes up to five observations or text lines.
  - **Diagnostics** checks recorded events and shows selected public fields without probing the network.
- Reports are local downloads. Check for network details before sharing them. PNG summaries are drawn locally. The HTML preview uses a sandbox and escaped text. The JSX layout is fixed in the client. A report download confirmation never authorizes a router change.
- **Settings → Voice** selects the microphone and an installed offline playback voice. Record a five-second local sample to check input and playback. During dictation, click the listening status to expand the session. Minimize to keep listening or end to stop. The last 30 recognized segments stay available until the session ends. Timing reflects recognition events. Speaker playback requires conversation mode and a matching local voice.

## Provenance and checks

Relay adapts registry templates to its existing authorization, streaming, speech and attachment paths. The Persona renderer uses the local Thinking Orb. Playback and transcription do not require a separate voice provider account. See [the kit license](../apps/web/src/components/agents-ui/LICENSE.md) and [third-party notices](../apps/web/src/components/agents-ui/THIRD_PARTY_NOTICES.md). The kit's original work has a non-commercial restriction. Review licensing before commercial deployment. Individual upstream packages retain their own licenses. The client build ships the component notices at `/component-notices.txt`.

The unit check walks imports from the application entry point, including lazy routes. It verifies that every mapped source is reachable. Browser tests exercise representative flows. Some components appear only during streaming, on failures, on mobile, or when specific data is available.

| Family | Surface | Source |
| --- | --- | --- |
| [streaming-text](https://agents-ui.github.io/agents-kit/components#streaming-text) | Conversation and approvals | [beui/components/agents/streaming-response.tsx](../apps/web/src/components/beui/components/agents/streaming-response.tsx) |
| [messages](https://agents-ui.github.io/agents-kit/components#messages) | Conversation and approvals | [beui/components/agents/message.tsx](../apps/web/src/components/beui/components/agents/message.tsx) |
| [tool-approval](https://agents-ui.github.io/agents-kit/components#tool-approval) | Conversation and approvals | [beui/components/agents/tool-approval.tsx](../apps/web/src/components/beui/components/agents/tool-approval.tsx) |
| [tool-result](https://agents-ui.github.io/agents-kit/components#tool-result) | Conversation and approvals | [beui/components/agents/tool-result.tsx](../apps/web/src/components/beui/components/agents/tool-result.tsx) |
| [sidebar-nav](https://agents-ui.github.io/agents-kit/components#sidebar-nav) | Conversation and approvals | [beui/components/agents/ai-sidebar.tsx](../apps/web/src/components/beui/components/agents/ai-sidebar.tsx) |
| [conversation-scrolling](https://agents-ui.github.io/agents-kit/components#conversation-scrolling) | Conversation and approvals | [beui/components/agents/message-scroller.tsx](../apps/web/src/components/beui/components/agents/message-scroller.tsx) |
| [chain-of-thought](https://agents-ui.github.io/agents-kit/components#chain-of-thought) | Conversation and approvals | [ai-elements/chain-of-thought.tsx](../apps/web/src/components/ai-elements/chain-of-thought.tsx) |
| [ai-chat-compact-interface](https://agents-ui.github.io/agents-kit/components#ai-chat-compact-interface) | Compose options · Quick | [blocks-so/ai/ai-03.tsx](../apps/web/src/components/blocks-so/ai/ai-03.tsx) |
| [setup-checklist](https://agents-ui.github.io/agents-kit/components#setup-checklist) | Compose options · Quick | [blocks-so/application/setup-checklist.tsx](../apps/web/src/components/blocks-so/application/setup-checklist.tsx) |
| [suggestion](https://agents-ui.github.io/agents-kit/components#suggestion) | Compose options · Quick | [ai-elements/suggestion.tsx](../apps/web/src/components/ai-elements/suggestion.tsx) |
| [ai-chat-with-model-selection](https://agents-ui.github.io/agents-kit/components#ai-chat-with-model-selection) | Compose options · Model | [blocks-so/ai/ai-02.tsx](../apps/web/src/components/blocks-so/ai/ai-02.tsx) |
| [prompt-suggestion](https://agents-ui.github.io/agents-kit/components#prompt-suggestion) | Compose options · Model | [prompt-kit/prompt-suggestion.tsx](../apps/web/src/components/prompt-kit/prompt-suggestion.tsx) |
| [model-selector](https://agents-ui.github.io/agents-kit/components#model-selector) | Conversation and approvals | [ai-elements/model-selector.tsx](../apps/web/src/components/ai-elements/model-selector.tsx) |
| [ai-chat-with-voice-input](https://agents-ui.github.io/agents-kit/components#ai-chat-with-voice-input) | Compose options · Voice | [blocks-so/ai/ai-01.tsx](../apps/web/src/components/blocks-so/ai/ai-01.tsx) |
| [metal](https://agents-ui.github.io/agents-kit/components#metal) | Compose options · Voice | [effects/metal-fx-v1.tsx](../apps/web/src/components/effects/metal-fx-v1.tsx) |
| [speech-input](https://agents-ui.github.io/agents-kit/components#speech-input) | Compose options · Voice | [ai-elements/speech-input.tsx](../apps/web/src/components/ai-elements/speech-input.tsx) |
| [ai-chat-with-file-attachments](https://agents-ui.github.io/agents-kit/components#ai-chat-with-file-attachments) | Compose options · Files | [blocks-so/ai/ai-04.tsx](../apps/web/src/components/blocks-so/ai/ai-04.tsx) |
| [file-upload](https://agents-ui.github.io/agents-kit/components#file-upload) | Compose options · Files | [prompt-kit/file-upload.tsx](../apps/web/src/components/prompt-kit/file-upload.tsx) |
| [border-beam](https://agents-ui.github.io/agents-kit/components#border-beam) | Compose options · Files | [effects/border-beam.tsx](../apps/web/src/components/effects/border-beam.tsx) |
| [file-queue](https://agents-ui.github.io/agents-kit/components#file-queue) | Compose options · Files | [blocks-so/application/file-queue.tsx](../apps/web/src/components/blocks-so/application/file-queue.tsx) |
| [shimmer](https://agents-ui.github.io/agents-kit/components#shimmer) | Compose options · Files | [ai-elements/shimmer.tsx](../apps/web/src/components/ai-elements/shimmer.tsx) |
| [chat](https://agents-ui.github.io/agents-kit/components#chat) | Compose options · Focus | [beautiful-ui/chat-composer.tsx](../apps/web/src/components/beautiful-ui/chat-composer.tsx) |
| [ai-elements-chat](https://agents-ui.github.io/agents-kit/components#ai-elements-chat) | Compose options · Focus | [blocks-so/ai/ai-05.tsx](../apps/web/src/components/blocks-so/ai/ai-05.tsx) |
| [chat-starter](https://agents-ui.github.io/agents-kit/components#chat-starter) | Compose options · Focus | [boardui/application/agent-chat/agent-composer.tsx](../apps/web/src/components/boardui/application/agent-chat/agent-composer.tsx) |
| [conversation](https://agents-ui.github.io/agents-kit/components#conversation) | Compose options · Focus | [ai-elements/conversation.tsx](../apps/web/src/components/ai-elements/conversation.tsx) |
| [composer-loader](https://agents-ui.github.io/agents-kit/components#composer-loader) | Compose options · Focus | [boardui/application/composer-loader/composer-loader.tsx](../apps/web/src/components/boardui/application/composer-loader/composer-loader.tsx) |
| [plan](https://agents-ui.github.io/agents-kit/components#plan) | Compose options · Guide | [ai-elements/plan.tsx](../apps/web/src/components/ai-elements/plan.tsx) |
| [prompt-bar](https://agents-ui.github.io/agents-kit/components#prompt-bar) | Compose options · Guide | [beautiful-ui/prompt-bar.tsx](../apps/web/src/components/beautiful-ui/prompt-bar.tsx) |
| [question](https://agents-ui.github.io/agents-kit/components#question) | Compose options · Guide | [ai-elements/question.tsx](../apps/web/src/components/ai-elements/question.tsx) |
| [task-rows](https://agents-ui.github.io/agents-kit/components#task-rows) | Compose options · Guide | [beautiful-ui/task-rows.tsx](../apps/web/src/components/beautiful-ui/task-rows.tsx) |
| [loading-state](https://agents-ui.github.io/agents-kit/components#loading-state) | Inspect run · Overview | [beautiful-ui/loading-state.tsx](../apps/web/src/components/beautiful-ui/loading-state.tsx) |
| [thinking](https://agents-ui.github.io/agents-kit/components#thinking) | Live chat and Inspect run · Overview | [beautiful-ui/thinking-state.tsx](../apps/web/src/components/beautiful-ui/thinking-state.tsx) |
| [thinking-orbs](https://agents-ui.github.io/agents-kit/components#thinking-orbs) | Inspect run · Overview | [agents-ui/application/thinking-indicator/thinking-indicator.tsx](../apps/web/src/components/agents-ui/application/thinking-indicator/thinking-indicator.tsx) |
| [recommendation-card](https://agents-ui.github.io/agents-kit/components#recommendation-card) | Inspect run · Overview | [beautiful-ui/recommendation-card.tsx](../apps/web/src/components/beautiful-ui/recommendation-card.tsx) |
| [context-usage](https://agents-ui.github.io/agents-kit/components#context-usage) | Inspect run · Overview | [agents-ui/application/context-meter/context-meter.tsx](../apps/web/src/components/agents-ui/application/context-meter/context-meter.tsx) |
| [insight-cards](https://agents-ui.github.io/agents-kit/components#insight-cards) | Inspect run · Overview | [beautiful-ui/insight-cards.tsx](../apps/web/src/components/beautiful-ui/insight-cards.tsx) |
| [agent-activity](https://agents-ui.github.io/agents-kit/components#agent-activity) | Inspect run · Overview | [beui/components/agents/agent-activity/index.tsx](../apps/web/src/components/beui/components/agents/agent-activity/index.tsx) |
| [agent](https://agents-ui.github.io/agents-kit/components#agent) | Inspect run · Overview | [ai-elements/agent.tsx](../apps/web/src/components/ai-elements/agent.tsx) |
| [boardui-agent-thinking](https://agents-ui.github.io/agents-kit/components#boardui-agent-thinking) | Inspect run · Overview | [boardui/application/agent-thinking/agent-thinking.tsx](../apps/web/src/components/boardui/application/agent-thinking/agent-thinking.tsx) |
| [confirmation](https://agents-ui.github.io/agents-kit/components#confirmation) | Inspect run · Overview | [ai-elements/confirmation.tsx](../apps/web/src/components/ai-elements/confirmation.tsx) |
| [context](https://agents-ui.github.io/agents-kit/components#context) | Inspect run · Overview | [ai-elements/context.tsx](../apps/web/src/components/ai-elements/context.tsx) |
| [feedback-bar](https://agents-ui.github.io/agents-kit/components#feedback-bar) | Inspect run · Overview | [prompt-kit/feedback-bar.tsx](../apps/web/src/components/prompt-kit/feedback-bar.tsx) |
| [markdown](https://agents-ui.github.io/agents-kit/components#markdown) | Inspect run · Overview | [prompt-kit/markdown.tsx](../apps/web/src/components/prompt-kit/markdown.tsx) |
| [open-in-chat](https://agents-ui.github.io/agents-kit/components#open-in-chat) | Inspect run · Overview | [ai-elements/open-in-chat.tsx](../apps/web/src/components/ai-elements/open-in-chat.tsx) |
| [response-stream](https://agents-ui.github.io/agents-kit/components#response-stream) | Inspect run · Overview | [prompt-kit/response-stream.tsx](../apps/web/src/components/prompt-kit/response-stream.tsx) |
| [text-shimmer](https://agents-ui.github.io/agents-kit/components#text-shimmer) | Inspect run · Overview | [prompt-kit/text-shimmer.tsx](../apps/web/src/components/prompt-kit/text-shimmer.tsx) |
| [thinking-bar](https://agents-ui.github.io/agents-kit/components#thinking-bar) | Inspect run · Overview | [prompt-kit/thinking-bar.tsx](../apps/web/src/components/prompt-kit/thinking-bar.tsx) |
| [tool-chips](https://agents-ui.github.io/agents-kit/components#tool-chips) | Inspect run · Evidence | [beautiful-ui/tool-chips.tsx](../apps/web/src/components/beautiful-ui/tool-chips.tsx) |
| [context-cards](https://agents-ui.github.io/agents-kit/components#context-cards) | Inspect run · Evidence | [beautiful-ui/context-cards.tsx](../apps/web/src/components/beautiful-ui/context-cards.tsx) |
| [search](https://agents-ui.github.io/agents-kit/components#search) | Inspect run · Evidence | [beautiful-ui/search-list.tsx](../apps/web/src/components/beautiful-ui/search-list.tsx) |
| [inline-citation](https://agents-ui.github.io/agents-kit/components#inline-citation) | Inspect run · Evidence | [ai-elements/inline-citation.tsx](../apps/web/src/components/ai-elements/inline-citation.tsx) |
| [source](https://agents-ui.github.io/agents-kit/components#source) | Inspect run · Evidence | [prompt-kit/source.tsx](../apps/web/src/components/prompt-kit/source.tsx) |
| [sources](https://agents-ui.github.io/agents-kit/components#sources) | Inspect run · Evidence | [ai-elements/sources.tsx](../apps/web/src/components/ai-elements/sources.tsx) |
| [sources-and-citations](https://agents-ui.github.io/agents-kit/components#sources-and-citations) | Inspect run · Evidence | [beui/components/agents/citations.tsx](../apps/web/src/components/beui/components/agents/citations.tsx) |
| [system-message](https://agents-ui.github.io/agents-kit/components#system-message) | Inspect run · Evidence | [prompt-kit/system-message.tsx](../apps/web/src/components/prompt-kit/system-message.tsx) |
| [tool](https://agents-ui.github.io/agents-kit/components#tool) | Inspect run · Evidence | [ai-elements/tool.tsx](../apps/web/src/components/ai-elements/tool.tsx) |
| [flowchart](https://agents-ui.github.io/agents-kit/components#flowchart) | Inspect run · Flow | [beautiful-ui/flowchart.tsx](../apps/web/src/components/beautiful-ui/flowchart.tsx) |
| [canvas](https://agents-ui.github.io/agents-kit/components#canvas) | Inspect run · Flow | [ai-elements/canvas.tsx](../apps/web/src/components/ai-elements/canvas.tsx) |
| [connection](https://agents-ui.github.io/agents-kit/components#connection) | Inspect run · Flow | [ai-elements/connection.tsx](../apps/web/src/components/ai-elements/connection.tsx) |
| [controls](https://agents-ui.github.io/agents-kit/components#controls) | Inspect run · Flow | [ai-elements/controls.tsx](../apps/web/src/components/ai-elements/controls.tsx) |
| [edge](https://agents-ui.github.io/agents-kit/components#edge) | Inspect run · Flow | [ai-elements/edge.tsx](../apps/web/src/components/ai-elements/edge.tsx) |
| [node](https://agents-ui.github.io/agents-kit/components#node) | Inspect run · Flow | [ai-elements/node.tsx](../apps/web/src/components/ai-elements/node.tsx) |
| [panel](https://agents-ui.github.io/agents-kit/components#panel) | Inspect run · Flow | [ai-elements/panel.tsx](../apps/web/src/components/ai-elements/panel.tsx) |
| [steps](https://agents-ui.github.io/agents-kit/components#steps) | Inspect run · Flow | [prompt-kit/steps.tsx](../apps/web/src/components/prompt-kit/steps.tsx) |
| [toolbar](https://agents-ui.github.io/agents-kit/components#toolbar) | Inspect run · Flow | [ai-elements/toolbar.tsx](../apps/web/src/components/ai-elements/toolbar.tsx) |
| [diff-table](https://agents-ui.github.io/agents-kit/components#diff-table) | Inspect run · Compare | [beautiful-ui/diff-table.tsx](../apps/web/src/components/beautiful-ui/diff-table.tsx) |
| [file-diff](https://agents-ui.github.io/agents-kit/components#file-diff) | Inspect run · Compare | [beui/components/agents/file-diff.tsx](../apps/web/src/components/beui/components/agents/file-diff.tsx) |
| [records-table](https://agents-ui.github.io/agents-kit/components#records-table) | Inspect run · Compare | [beautiful-ui/records-table.tsx](../apps/web/src/components/beautiful-ui/records-table.tsx) |
| [checkpoint](https://agents-ui.github.io/agents-kit/components#checkpoint) | Inspect run · Compare | [ai-elements/checkpoint.tsx](../apps/web/src/components/ai-elements/checkpoint.tsx) |
| [chat-container](https://agents-ui.github.io/agents-kit/components#chat-container) | Inspect run · Compare | [prompt-kit/chat-container.tsx](../apps/web/src/components/prompt-kit/chat-container.tsx) |
| [chatbot](https://agents-ui.github.io/agents-kit/components#chatbot) | Inspect run · Compare | [prompt-kit/chat-container.tsx](../apps/web/src/components/prompt-kit/chat-container.tsx) |
| [commit](https://agents-ui.github.io/agents-kit/components#commit) | Inspect run · Compare | [ai-elements/commit.tsx](../apps/web/src/components/ai-elements/commit.tsx) |
| [scroll-button](https://agents-ui.github.io/agents-kit/components#scroll-button) | Inspect run · Compare | [prompt-kit/scroll-button.tsx](../apps/web/src/components/prompt-kit/scroll-button.tsx) |
| [voice-conversation](https://agents-ui.github.io/agents-kit/components#voice-conversation) | Inspect run · Compare | [voice-agents/elevenlabs/message.tsx](../apps/web/src/components/voice-agents/elevenlabs/message.tsx) |
| [approval-card](https://agents-ui.github.io/agents-kit/components#approval-card) | Inspect run · Report | [beautiful-ui/approval-card.tsx](../apps/web/src/components/beautiful-ui/approval-card.tsx) |
| [fine-tune-card](https://agents-ui.github.io/agents-kit/components#fine-tune-card) | Inspect run · Report | [beautiful-ui/fine-tune-card.tsx](../apps/web/src/components/beautiful-ui/fine-tune-card.tsx) |
| [selection-actions](https://agents-ui.github.io/agents-kit/components#selection-actions) | Inspect run · Report | [beautiful-ui/selection-actions.tsx](../apps/web/src/components/beautiful-ui/selection-actions.tsx) |
| [agent-screen](https://agents-ui.github.io/agents-kit/components#agent-screen) | Inspect run · Report | [beautiful-ui/agent-screen.tsx](../apps/web/src/components/beautiful-ui/agent-screen.tsx) |
| [generated-results](https://agents-ui.github.io/agents-kit/components#generated-results) | Inspect run · Report | [agents-ui/application/generative-surface/generative-surface.tsx](../apps/web/src/components/agents-ui/application/generative-surface/generative-surface.tsx) |
| [image-generation](https://agents-ui.github.io/agents-kit/components#image-generation) | Inspect run · Report | [beui/components/agents/image-generation.tsx](../apps/web/src/components/beui/components/agents/image-generation.tsx) |
| [artifact](https://agents-ui.github.io/agents-kit/components#artifact) | Inspect run · Report | [ai-elements/artifact.tsx](../apps/web/src/components/ai-elements/artifact.tsx) |
| [attachments](https://agents-ui.github.io/agents-kit/components#attachments) | Inspect run · Report | [ai-elements/attachments.tsx](../apps/web/src/components/ai-elements/attachments.tsx) |
| [file-tree](https://agents-ui.github.io/agents-kit/components#file-tree) | Inspect run · Report | [ai-elements/file-tree.tsx](../apps/web/src/components/ai-elements/file-tree.tsx) |
| [image](https://agents-ui.github.io/agents-kit/components#image) | Inspect run · Report | [ai-elements/image.tsx](../apps/web/src/components/ai-elements/image.tsx) |
| [jsx-preview](https://agents-ui.github.io/agents-kit/components#jsx-preview) | Inspect run · Report | [ai-elements/jsx-preview.tsx](../apps/web/src/components/ai-elements/jsx-preview.tsx) |
| [web-preview](https://agents-ui.github.io/agents-kit/components#web-preview) | Inspect run · Report | [ai-elements/web-preview.tsx](../apps/web/src/components/ai-elements/web-preview.tsx) |
| [filter-table](https://agents-ui.github.io/agents-kit/components#filter-table) | Inspect run · Diagnostics | [beautiful-ui/filter-table.tsx](../apps/web/src/components/beautiful-ui/filter-table.tsx) |
| [code-block](https://agents-ui.github.io/agents-kit/components#code-block) | Inspect run · Diagnostics | [prompt-kit/code-block.tsx](../apps/web/src/components/prompt-kit/code-block.tsx) |
| [environment-variables](https://agents-ui.github.io/agents-kit/components#environment-variables) | Inspect run · Diagnostics | [ai-elements/environment-variables.tsx](../apps/web/src/components/ai-elements/environment-variables.tsx) |
| [package-info](https://agents-ui.github.io/agents-kit/components#package-info) | Inspect run · Diagnostics | [ai-elements/package-info.tsx](../apps/web/src/components/ai-elements/package-info.tsx) |
| [queue](https://agents-ui.github.io/agents-kit/components#queue) | Inspect run · Diagnostics | [ai-elements/queue.tsx](../apps/web/src/components/ai-elements/queue.tsx) |
| [sandbox](https://agents-ui.github.io/agents-kit/components#sandbox) | Inspect run · Diagnostics | [ai-elements/sandbox.tsx](../apps/web/src/components/ai-elements/sandbox.tsx) |
| [schema-display](https://agents-ui.github.io/agents-kit/components#schema-display) | Inspect run · Diagnostics | [ai-elements/schema-display.tsx](../apps/web/src/components/ai-elements/schema-display.tsx) |
| [snippet](https://agents-ui.github.io/agents-kit/components#snippet) | Inspect run · Diagnostics | [ai-elements/snippet.tsx](../apps/web/src/components/ai-elements/snippet.tsx) |
| [stack-trace](https://agents-ui.github.io/agents-kit/components#stack-trace) | Inspect run · Diagnostics | [ai-elements/stack-trace.tsx](../apps/web/src/components/ai-elements/stack-trace.tsx) |
| [task](https://agents-ui.github.io/agents-kit/components#task) | Inspect run · Diagnostics | [ai-elements/task.tsx](../apps/web/src/components/ai-elements/task.tsx) |
| [terminal](https://agents-ui.github.io/agents-kit/components#terminal) | Inspect run · Diagnostics | [ai-elements/terminal.tsx](../apps/web/src/components/ai-elements/terminal.tsx) |
| [test-results](https://agents-ui.github.io/agents-kit/components#test-results) | Inspect run · Diagnostics | [ai-elements/test-results.tsx](../apps/web/src/components/ai-elements/test-results.tsx) |
| [tool-calling](https://agents-ui.github.io/agents-kit/components#tool-calling) | Inspect run · Diagnostics | [prompt-kit/tool.tsx](../apps/web/src/components/prompt-kit/tool.tsx) |
| [voice-playback](https://agents-ui.github.io/agents-kit/components#voice-playback) | Settings · Voice | [voice-agents/elevenlabs/scrub-bar.tsx](../apps/web/src/components/voice-agents/elevenlabs/scrub-bar.tsx) |
| [voice-selection](https://agents-ui.github.io/agents-kit/components#voice-selection) | Settings · Voice | [voice-agents/elevenlabs/voice-picker.tsx](../apps/web/src/components/voice-agents/elevenlabs/voice-picker.tsx) |
| [audio-player](https://agents-ui.github.io/agents-kit/components#audio-player) | Settings · Voice | [ai-elements/audio-player.tsx](../apps/web/src/components/ai-elements/audio-player.tsx) |
| [mic-selector](https://agents-ui.github.io/agents-kit/components#mic-selector) | Settings · Voice | [ai-elements/mic-selector.tsx](../apps/web/src/components/ai-elements/mic-selector.tsx) |
| [voice-selector](https://agents-ui.github.io/agents-kit/components#voice-selector) | Settings · Voice | [ai-elements/voice-selector.tsx](../apps/web/src/components/ai-elements/voice-selector.tsx) |
| [voice-session](https://agents-ui.github.io/agents-kit/components#voice-session) | Voice session | [voice-agents/session.tsx](../apps/web/src/components/voice-agents/session.tsx) |
| [voice-visualizers](https://agents-ui.github.io/agents-kit/components#voice-visualizers) | Voice session | [voice-agents/elevenlabs/bar-visualizer.tsx](../apps/web/src/components/voice-agents/elevenlabs/bar-visualizer.tsx) |
| [voice-controls](https://agents-ui.github.io/agents-kit/components#voice-controls) | Voice session | [voice-agents/livekit/agent-track-toggle.tsx](../apps/web/src/components/voice-agents/livekit/agent-track-toggle.tsx) |
| [voice-transcript](https://agents-ui.github.io/agents-kit/components#voice-transcript) | Voice session | [voice-agents/livekit/agent-chat-transcript.tsx](../apps/web/src/components/voice-agents/livekit/agent-chat-transcript.tsx) |
| [voice-status](https://agents-ui.github.io/agents-kit/components#voice-status) | Voice session | [voice-agents/elevenlabs/shimmering-text.tsx](../apps/web/src/components/voice-agents/elevenlabs/shimmering-text.tsx) |
| [voice-foundations](https://agents-ui.github.io/agents-kit/components#voice-foundations) | Voice session | [voice-agents/livekit/react-shader-toy.tsx](../apps/web/src/components/voice-agents/livekit/react-shader-toy.tsx) |
| [gooey](https://agents-ui.github.io/agents-kit/components#gooey) | Voice session | [effects/liquid-gooey.tsx](../apps/web/src/components/effects/liquid-gooey.tsx) |
| [persona](https://agents-ui.github.io/agents-kit/components#persona) | Voice session | [ai-elements/persona.tsx](../apps/web/src/components/ai-elements/persona.tsx) |
| [transcription](https://agents-ui.github.io/agents-kit/components#transcription) | Voice session | [ai-elements/transcription.tsx](../apps/web/src/components/ai-elements/transcription.tsx) |
