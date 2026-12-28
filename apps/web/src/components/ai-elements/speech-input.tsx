// Controlled by Relay's TinyASR session. Do not initialize a second microphone or browser speech service.
import { Button } from "./_ui/button";
import { Spinner } from "./_ui/spinner";
import { cn } from "@/lib/utils";
import { MicIcon, SquareIcon } from "lucide-react";
import type { ComponentProps } from "react";
export function SpeechInput({
  className,
  isListening = false,
  isProcessing = false,
  disabled: isDisabled,
  onClick: toggleListening,
  ...props
}: ComponentProps<typeof Button> & {
  isListening?: boolean;
  isProcessing?: boolean;
}) {
  return (
    <div className="relative">
      {isListening &&
        [0, 1, 2].map((index) => (
          <div
            className="absolute inset-0 animate-ping rounded-full border-2 border-red-400/30"
            key={index}
            style={{
              animationDelay: `${index * 0.3}s`,
              animationDuration: "2s",
            }}
          />
        ))}

      {/* Main record button */}
      <Button
        className={cn(
          "relative z-10 rounded-full transition-all duration-300",
          isListening
            ? "bg-destructive hover:bg-destructive/80 text-white hover:text-white"
            : "bg-primary text-primary-foreground hover:bg-primary/80 hover:text-primary-foreground",
          className,
        )}
        disabled={isDisabled}
        onClick={toggleListening}
        {...props}
      >
        {isProcessing && <Spinner />}
        {!isProcessing && isListening && <SquareIcon className="size-4" />}
        {!(isProcessing || isListening) && <MicIcon className="size-4" />}
      </Button>
    </div>
  );
}
