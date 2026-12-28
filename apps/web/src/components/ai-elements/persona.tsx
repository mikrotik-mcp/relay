// Agents Kit Persona state transitions, using the local canvas renderer in place of remote Rive assets.
import { memo } from "react";
import { ThinkingOrb } from "@/components/agents-ui/application/thinking-indicator/thinking-indicator";
import { useReducedMotion } from "motion/react";
export type PersonaState =
  "idle" | "listening" | "thinking" | "speaking" | "asleep";
const animation = {
  idle: "breathing",
  listening: "listening",
  thinking: "working",
  speaking: "composing",
  asleep: "breathing",
} as const;
export const Persona = memo(
  ({ state, className }: { state: PersonaState; className?: string }) => {
    const reduced = useReducedMotion();
    return (
      <ThinkingOrb
        className={className}
        size={32}
        state={animation[state]}
        paused={state === "asleep" || !!reduced}
      />
    );
  },
);
