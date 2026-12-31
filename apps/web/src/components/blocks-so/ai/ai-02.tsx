"use client";

// Adapted from Blocks ai-02 (MIT), pinned in components/blocks-so/SOURCE.json.
import { ScrollArea } from "@/components/ui/scroll-area"
import {
  IconAlertTriangle,
  IconArrowUp,
  IconCloud,
  IconFileSpark,
  IconGauge,
  IconPhotoScan,
} from "@tabler/icons-react";
import * as React from "react";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/blocks-so/ai/_ui/select";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

export function BlocksAi02({
  message,
  setMessage,
  model,
  setModel,
  models: blocksAi02Models,
  onSubmit,
  placeholder,
  children,
  onFilesSelected,
}: {
  message: string;
  setMessage: (s: string) => void;
  model: string;
  setModel: (s: string) => void;
  models: { value: string; name: string; description: string }[];
  onSubmit: (v: string) => void;
  placeholder: string;
  children: React.ReactNode;
  onFilesSelected: (files: File[]) => void;
}) {
  const textareaRef = React.useRef<HTMLTextAreaElement>(null);
  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const selectedModel =
    blocksAi02Models.find((candidate) => candidate.value === model) ??
    blocksAi02Models[0];

  React.useEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    textarea.style.height = "auto";
    textarea.style.height = `${Math.min(textarea.scrollHeight, 258)}px`;
  }, [message]);

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const value = message.trim();
    if (!value) return;
    onSubmit(value);
  };
  const composer = (
    <div className="flex min-h-[120px] cursor-text flex-col rounded-2xl border border-border bg-card shadow-lg transition-[border-color,box-shadow] duration-200 focus-within:border-foreground/20 focus-within:shadow-xl">
      <ScrollArea className="relative max-h-[258px] flex-1">
        <Textarea
          aria-label="Message"
          className="min-h-[72px] w-full resize-none whitespace-pre-wrap break-words border-0 bg-transparent p-3 text-base shadow-none outline-none transition-[padding] duration-200 focus-visible:ring-0 focus-visible:outline-none"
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
          ref={textareaRef}
          rows={1}
          value={message}
        />
      </ScrollArea>

      <div className="flex min-h-10 items-center gap-2 p-2 pt-1">
        <div
          aria-label="Workspace context"
          className="flex size-7 shrink-0 items-center justify-center rounded-full bg-muted"
          role="img"
        >
          <IconCloud
            className="size-4 text-muted-foreground"
            aria-hidden="true"
          />
        </div>

        <Select
          onValueChange={(value) => value && setModel(value)}
          value={model}
        >
          <SelectTrigger
            aria-label={`Model: ${selectedModel.name}`}
            className="h-7 rounded-full border-transparent bg-transparent px-2 font-medium text-foreground shadow-none transition-[background-color,color] hover:bg-muted data-popup-open:bg-muted dark:bg-transparent dark:hover:bg-muted"
            size="sm"
          >
            <SelectValue>
              <span className="flex items-center gap-1.5">
                <span>{selectedModel.name}</span>
              </span>
            </SelectValue>
          </SelectTrigger>
          <SelectContent
            align="start"
            alignItemWithTrigger={false}
            className="w-64 p-1"
            sideOffset={6}
          >
            {blocksAi02Models.map((candidate) => (
              <SelectItem
                className="rounded-md py-1.5"
                key={candidate.value}
                value={candidate.value}
              >
                <span className="flex flex-col gap-0.5">
                  <span className="flex items-center gap-1.5 font-medium">
                    {candidate.name}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {candidate.description}
                  </span>
                </span>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <div className="ms-auto flex items-center gap-1.5">
          <Button
            aria-label="Attach images"
            className="size-8 rounded-full text-muted-foreground transition-[background-color,color,transform] duration-150 hover:text-foreground active:scale-[0.96]"
            onClick={() => fileInputRef.current?.click()}
            title="Attach images"
            type="button"
            variant="ghost"
          >
            <IconPhotoScan className="size-[18px]" />
          </Button>
          <Button
            aria-label="Send message"
            className="size-8 rounded-full transition-[background-color,transform,opacity] duration-150 active:scale-[0.96]"
            disabled={!message.trim()}
            type="submit"
          >
            <IconArrowUp className="size-4" />
          </Button>
        </div>
      </div>
    </div>
  );

  return (
    <form
      className="flex w-full flex-col gap-4"
      data-blocks-ai="ai-02"
      onSubmit={submit}
    >
      <input
        aria-label="Attach images"
        className="sr-only"
        multiple
        onChange={(event) => {
          const files = Array.from(event.currentTarget.files ?? []);
          if (files.length) onFilesSelected?.(files);
          event.currentTarget.value = "";
        }}
        ref={fileInputRef}
        type="file"
      />

      {composer}
      {children}
    </form>
  );
}
