# UI inventory

The Vite package uses [Agents Kit installation](https://agents-ui.github.io/agents-kit/docs/installation) and its [registry](https://agents-ui.github.io/agents-kit/c/registry.json). The pinned shadcn 4.24.1 CLI could not fetch the hosted init preset or neutral color endpoint. The Vite aliases and components.json were initialized locally with an empty baseColor and the documented namespace. The CLI resolved and installed the registry sources. No alternate component gallery was used.

Paths below are relative to apps/web/src/components. The beUI tree is MIT, revision b64c092b63b99c7340376b522325ea309156ba00. BoardUI is MIT, revision 3e76e282614b147a34b9b2a510e31b97d58a3909. License and source notices remain alongside the installed sources.

| Surface | Registry entry | Source and dependencies | Adaptation |
| --- | --- | --- | --- |
| History and folders | [beui-ai-sidebar](https://agents-ui.github.io/agents-kit/c/beui-ai-sidebar.json) | beui/components/agents/ai-sidebar.tsx, popover and motion hooks | Controlled navigation and rename |
| Conversation | [beui-message](https://agents-ui.github.io/agents-kit/c/beui-message.json) | beui/components/agents/message.tsx, message context and bubble | Safe Markdown, localized timestamps and actions |
| Scrolling | [beui-message-scroller](https://agents-ui.github.io/agents-kit/c/beui-message-scroller.json) | beui/components/agents/message-scroller.tsx, preview rail | Follow output with viewport sizing |
| Composer, all buttons, voice controls, pickers, decisions and settings | [beui-prompt-input](https://agents-ui.github.io/agents-kit/c/beui-prompt-input.json) | beui/components/agents/prompt-input.tsx, beui/components/motion/button/base.tsx and motion/select.tsx | RTL logical margin, translated send/stop labels, leading upload and voice buttons |
| Evidence | [beui-agent-activity](https://agents-ui.github.io/agents-kit/c/beui-agent-activity.json) | beui/components/agents/agent-activity/index.tsx, disclosure, shimmer | Inert tool results and references |
| Login, search, agent, schedule, connection and instruction fields | [agent-form-generator](https://agents-ui.github.io/agents-kit/c/agent-form-generator.json) | Only the MIT BoardUI base/input/input.tsx, label, hint and utility dependencies retained | The non-commercial generator was removed. No generator code is used. |

Shared dependencies include React, motion, lucide-react, clsx, tailwind-merge, Tailwind, tw-animate-css, react-aria-components and Remix icons. The exact versions are in apps/web/package.json. The BoardUI globals import Tailwind once, followed by styles/agents.css, styles/animations.css and the local Vazirmatn font. Local layout rules and native browser file selection, download, confirm and prompt actions bind the registry primitives to the API.

To inspect future changes run from apps/web. Never overwrite local adaptations without reviewing the diff.

```sh
bunx --bun shadcn info --json
bunx --bun shadcn add @agents-kit/beui-message-scroller @agents-kit/beui-message @agents-kit/beui-prompt-input @agents-kit/beui-ai-sidebar @agents-kit/agent-form-generator @agents-kit/beui-agent-activity --dry-run
```

Operator review, incident search, budget and OAuth fields reuse the installed BoardUI Input, beUI Button and Select exports from ui.tsx. Run timelines reuse AgentActivity. Voice permission denial uses the existing live status region and text composer. No additional component library is involved.
