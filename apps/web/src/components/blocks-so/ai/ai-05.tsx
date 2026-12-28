// Adapted from Blocks ai-05 (MIT). Use Relay turns and its existing streaming transport.
import {
  ArrowUp as IconArrowUp,
  LoaderCircle as IconLoader2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import {
  Conversation,
  ConversationContent,
  ConversationScrollButton,
} from "@/components/ai-elements/conversation";
export function BlocksAi05({
  message,
  setMessage,
  onSubmit: send,
  placeholder,
  children,
  tools,
  submitting,
  className,
}: {
  message: string;
  setMessage: (s: string) => void;
  onSubmit: (s: string) => void;
  placeholder: string;
  children: React.ReactNode;
  tools: React.ReactNode;
  submitting: boolean;
  className?: string;
}) {
  return (
    <div className={cn("w-full px-4", className)} data-blocks-ai="ai-05">
      <div className="mx-auto flex h-[560px] w-full max-w-2xl flex-col overflow-hidden rounded-3xl bg-card shadow-[0_0_0_1px_oklch(0_0_0/0.06),0_1px_2px_oklch(0_0_0/0.04),0_12px_32px_-12px_oklch(0_0_0/0.18)] dark:shadow-[0_0_0_1px_oklch(1_0_0/0.1),0_12px_32px_-12px_oklch(0_0_0/0.6)]">
        <Conversation>
          <ConversationContent>{children}</ConversationContent>
          <ConversationScrollButton />
        </Conversation>
        <div className="p-3">
          <form
            className="overflow-hidden rounded-xl border border-border bg-muted/40 transition-[border-color,box-shadow] duration-200 focus-within:border-ring focus-within:shadow-sm"
            onSubmit={(event) => {
              event.preventDefault();
              void send(message);
            }}
          >
            <Textarea
              aria-label={placeholder}
              className="max-h-32 min-h-16 resize-none border-0 bg-transparent px-3 py-2 shadow-none focus-visible:ring-0 focus-visible:outline-none"
              name="message"
              onChange={(event) => setMessage(event.currentTarget.value)}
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
              value={message}
            />
            <div className="flex items-center justify-between gap-1 p-2 pt-0">
              {tools}
              <Button
                aria-label="Send message"
                className="size-8 rounded-full transition-[transform,opacity] duration-150 active:scale-[0.96]"
                disabled={!message.trim() || submitting}
                type="submit"
              >
                {submitting ? (
                  <IconLoader2 className="size-4 animate-spin motion-reduce:animate-none" />
                ) : (
                  <IconArrowUp className="size-4" />
                )}
              </Button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
