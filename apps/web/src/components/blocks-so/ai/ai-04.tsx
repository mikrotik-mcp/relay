// Adapted from Blocks ai-04 (MIT). File upload and queue are controlled by Relay.
import { ArrowUp as IconArrowUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
export function BlocksAi04({
  prompt,
  setPrompt,
  onSubmit,
  placeholder,
  children,
  className,
}: {
  prompt: string;
  setPrompt: (v: string) => void;
  onSubmit: (s: string) => void;
  placeholder: string;
  children: React.ReactNode;
  className?: string;
}) {
  function submit() {
    if (prompt.trim()) onSubmit(prompt);
  }
  return (
    <div
      className={cn("mx-auto flex w-full flex-col gap-4", className)}
      data-blocks-ai="ai-04"
    >
      {children}
      <form
        className="kit-panel"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <Textarea
          aria-label="Prompt"
          className="max-h-50 min-h-12 resize-none rounded-none border-0 bg-transparent p-0 text-sm shadow-none focus-visible:ring-0 focus-visible:outline-none"
          onChange={(event) => setPrompt(event.currentTarget.value)}
          onKeyDown={(event) => {
            if (
              event.key === "Enter" &&
              !event.shiftKey &&
              !event.nativeEvent.isComposing
            ) {
              event.preventDefault();
              submit();
            }
          }}
          placeholder={placeholder}
          value={prompt}
        />

        <div className="flex items-center gap-1">
          <Button
            aria-label="Send prompt"
            className="ms-auto size-8 rounded-md"
            disabled={!prompt.trim()}
            type="submit"
          >
            <IconArrowUp size={16} />
          </Button>
        </div>
      </form>
    </div>
  );
}
