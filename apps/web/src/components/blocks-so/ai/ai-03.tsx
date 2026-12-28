// Adapted from Blocks ai-03 (MIT), pinned in components/blocks-so/SOURCE.json.
import { Send as IconSend } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
export function BlocksAi03({
  message,
  setMessage,
  placeholder,
  onSubmit,
  children,
  className,
}: {
  message: string;
  setMessage: (s: string) => void;
  placeholder: string;
  onSubmit: (s: string) => void;
  children: React.ReactNode;
  className?: string;
}) {
  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (message.trim()) onSubmit(message);
  }
  return (
    <form
      className={cn("w-full max-w-xl", className)}
      data-blocks-ai="ai-03"
      onSubmit={submit}
    >
      <div className="overflow-hidden rounded-2xl border border-border bg-background transition-[border-color,box-shadow] duration-200 focus-within:border-foreground/20 focus-within:shadow-sm">
        <div className="grow px-3 pt-3 pb-2">
          <Textarea
            aria-label="Message"
            className="max-h-[25vh] min-h-10 w-full resize-none border-0 bg-transparent p-0 text-sm shadow-none outline-none focus-visible:ring-0 focus-visible:outline-none"
            onChange={(event) => setMessage(event.currentTarget.value)}
            onInput={(event) => {
              event.currentTarget.style.height = "auto";
              event.currentTarget.style.height = `${event.currentTarget.scrollHeight}px`;
            }}
            onKeyDown={(event) => {
              if (
                event.key === "Enter" &&
                !event.shiftKey &&
                !event.nativeEvent.isComposing
              ) {
                event.preventDefault();
                event.currentTarget.form?.requestSubmit();
              }
            }}
            placeholder={placeholder}
            rows={1}
            value={message}
          />
        </div>

        <div className="mb-2 flex items-center justify-between px-2">
          {children}
          <Button
            aria-label="Send message"
            className="size-7 rounded-full p-0"
            disabled={!message.trim()}
            type="submit"
          >
            <IconSend className="size-3" />
          </Button>
        </div>
      </div>
    </form>
  );
}

export default BlocksAi03;
