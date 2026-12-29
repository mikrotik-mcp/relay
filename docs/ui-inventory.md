# UI inventory

See [Agents Kit coverage and operator guide](agents-kit.md) for all 113 families, including licensing and local adaptations.

The Vite package uses [Agents Kit installation](https://agents-ui.github.io/agents-kit/docs/installation) and its [registry](https://agents-ui.github.io/agents-kit/c/registry.json). The pinned shadcn 4.24.1 CLI could not fetch the hosted init preset or neutral color endpoint. The Vite aliases and components.json were initialized locally with an empty baseColor and the documented namespace. The CLI resolved and installed the registry sources.

Paths below are relative to apps/web/src/components. The beUI tree is MIT, revision b64c092b63b99c7340376b522325ea309156ba00. BoardUI is MIT, revision 3e76e282614b147a34b9b2a510e31b97d58a3909. License and source notices remain alongside the installed sources.

| Surface | Registry entry | Source and dependencies | Adaptation |
| --- | --- | --- | --- |
| History and folders | [beui-ai-sidebar](https://agents-ui.github.io/agents-kit/c/beui-ai-sidebar.json) | beui/components/agents/ai-sidebar.tsx, popover and motion hooks | Controlled navigation and rename |
| Conversation | [beui-message](https://agents-ui.github.io/agents-kit/c/beui-message.json) | beui/components/agents/message.tsx, message context and bubble | Safe Markdown, localized timestamps and actions |
| Scrolling | [shadcn ScrollArea](https://ui.shadcn.com/docs/components/radix/scroll-area), [beui-message-scroller](https://agents-ui.github.io/agents-kit/c/beui-message-scroller.json) | ui/scroll-area.tsx, radix-ui, beui/components/agents/message-scroller.tsx | Shared horizontal, vertical and dual-axis viewports, RTL, message following and keyboard navigation. MIT license in ui/LICENSE.md. |
| Composer and prompt search | Cult UI [Prompt Composer](https://www.cult-ui.com/docs/components/prompt-composer) and [Prompt Library](https://www.cult-ui.com/docs/components/prompt-library) | cult/prompt-composer.tsx, cult/prompt-library.tsx, [source](https://github.com/nolly-studio/cult-ui/tree/d71b1428b811c2779d46ea41b7ef8c9f9c9991c2/apps/www/registry/default/ui), motion, cmdk and radix-ui | Controlled drafts, Persian and English templates, send and stop, reduced motion, voice and file slots. MIT license in cult/LICENSE.md. |
| Buttons, voice controls, pickers, decisions and settings | [Agents Kit](https://agents-ui.github.io/agents-kit/docs/installation) | beui/components/motion/button/base.tsx and motion/select.tsx | Logical spacing and translated labels |
| Activity | [ai-elements-chain-of-thought](https://agents-ui.github.io/agents-kit/c/ai-elements-chain-of-thought.json), [beui-reasoning-text](https://agents-ui.github.io/agents-kit/c/beui-reasoning-text.json) | ai-elements/chain-of-thought.tsx, loading-states/reasoning-text.tsx | Public phases, tools and usage only |
| Results and approvals | [beui-tool-result](https://agents-ui.github.io/agents-kit/c/beui-tool-result.json), [beui-tool-approval](https://agents-ui.github.io/agents-kit/c/beui-tool-approval.json) | beui/components/agents/tool-result.tsx and tool-approval.tsx | Localized labels, one-time decisions, literal evidence |
| Answers | [beui-streaming-response](https://agents-ui.github.io/agents-kit/c/beui-streaming-response.json) | beui/components/agents/streaming-response.tsx | Localized copy and retry, feedback hidden without a handler |
| Models and dialogs | [ai-elements-model-selector](https://agents-ui.github.io/agents-kit/c/ai-elements-model-selector.json) | ai-elements/model-selector.tsx and bundled _ui primitives | Provider and model search with keyword filtering, field prompts |
| Login, search, agent, schedule, connection and instruction fields | [agent-form-generator](https://agents-ui.github.io/agents-kit/c/agent-form-generator.json) | Only the MIT BoardUI base/input/input.tsx, label, hint and utility dependencies retained | The non-commercial generator was removed. No generator code is used. |

Shared dependencies include React, motion, lucide-react, clsx, tailwind-merge, Tailwind, tw-animate-css, react-aria-components and Remix icons. The exact versions are in apps/web/package.json. The BoardUI globals import Tailwind once, followed by styles/agents.css, styles/animations.css and the self-hosted [Estedad](https://github.com/aminabedi68/Estedad/tree/cec98500d306944a613b4622f2f8cc126be6c864) and [Inter](../apps/web/styles/inter/OFL.txt) fonts. Local layout rules and native browser file selection, download and confirm actions bind the registry primitives to the API.

[OpenBot v0.96.4](https://github.com/openbot-hub/openbot/tree/v0.96.4) is the visual reference for the rail, conversation list and bubbles. Relay implements these layouts in [shell.css](../apps/web/styles/shell.css). The installed OpenBot desktop app also guided the split settings view, grouped controls, speech cards, file browser and usage summary. See [settings navigation](../apps/web/src/preferences-panel.tsx) and [settings styles](../apps/web/styles/preferences.css).

The 14 decorative [chat avatars](../apps/web/public/peers) use [Mochiz](https://github.com/robinnat/mochiz) with `render-style="plush"`. A conversation ID selects the same shape and color for the history row, header and replies. Only the active row animates (up to 18 fps). The other rows, reduced-motion mode and devices without WebGL use local WebP stills. No conversation data goes to Mochiz.

To refresh the stills after changing [avatar presets](../apps/web/src/peers.ts), run `node scripts/plush.ts` from the repository root with Node 24 and Playwright Chromium installed. See the [license notices](../apps/web/public/peers/NOTICE.txt).

To inspect future changes run from apps/web. Never overwrite local adaptations without reviewing the diff.

```sh
bunx --bun shadcn info --json
bunx --bun shadcn add @agents-kit/beui-tool-approval @agents-kit/beui-tool-result @agents-kit/beui-streaming-response @agents-kit/ai-elements-chain-of-thought @agents-kit/ai-elements-model-selector @agents-kit/beui-reasoning-text --dry-run
bunx --bun shadcn add @agents-kit/beui-message-scroller @agents-kit/beui-message @agents-kit/beui-prompt-input @agents-kit/beui-ai-sidebar @agents-kit/agent-form-generator @agents-kit/beui-agent-activity --dry-run
```

Operator review, incident search, budget and OAuth fields reuse the installed BoardUI Input, beUI Button and Select exports from ui.tsx. The shared Input wraps the registry BoardUI field. Sidebar renaming reuses InputBase. Chat composition and model search use their corresponding kit components. Voice permission denial uses the existing live status region and text composer. No additional component library is involved.

## AffectUI

Relay uses 29 MIT items from [AffectUI](https://github.com/flohoeller/affectui/tree/6c9f337169745e9b6cdc04b13d60ac1ca86f7076). The local copy in `components/affect` keeps the upstream license. Component files use the Clean variants. The filename omits the upstream `-clean` suffix. The motion and illustration files retain their original names.

| Surface | Components |
| --- | --- |
| Mention picker | SegmentedControl, IconButton, Tooltip, Kbd, Spinner, Skeleton |
| Tool trace and response | ThinkingState (Agents Kit), ToolCallCard, MessageActions, NumberTicker |
| Login, navigation and empty views | TextReveal, ShimmerText, Avatar, GhostedChat, EmptyState |
| Connection settings | Card, Badge, Button, FieldCheckbox, Switch, TagInput, CodeBlock, Separator |
| Report builder and notices | TextField, TextArea, NumberInput, ToggleGroup, NotificationStack |
| Usage range | DatePicker |

Use `FieldCheckbox` from `@/components/ui/field-checkbox` for checkboxes across Relay. It adapts the AffectUI checkbox, preserving keyboard focus, mixed state and form submission. Use the plain style for individual settings and `variant="card"` for selectable items. Markdown tasks remain disabled in answers and reports.

Shadcn ScrollArea owns scrolling inside long content. The local adaptations preserve RTL, the portal theme and translated actions. Existing review controls remain responsible for confirmation and router changes. Settings and report forms load on demand. No Pro components or registry runtime are needed.
