// Adapted from Cult UI (MIT), nolly-studio/cult-ui @ d71b1428. See LICENSE.md.
import {
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
  useMemo,
  type ReactNode,
} from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ArrowUp, Square } from "lucide-react";
import { cn } from "@/lib/utils";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  useMentionPicker,
  MentionTags,
  readCount,
  type MentionProps,
} from "../../mentions";
import { useLang } from "../../ui";
type RimVariant = "default" | "success" | "destructive";

const RIM_BLOB_GRADIENTS: Record<
  RimVariant,
  { primaryBg: string; secondaryBg: string; tertiaryBg: string }
> = {
  default: {
    primaryBg: "linear-gradient(90deg, #ff0080, #7928ca, #00d4ff, #0070f3)",
    secondaryBg: "linear-gradient(90deg, #ff4d4d, #f9cb28, #ff0080)",
    tertiaryBg: "linear-gradient(90deg, #0070f3, #00d4ff, #7928ca)",
  },
  success: {
    primaryBg:
      "linear-gradient(90deg, #047857, #059669, #10b981, #14b8a6, #0d9488)",
    secondaryBg: "linear-gradient(90deg, #34d399, #6ee7b7, #2dd4bf, #5eead4)",
    tertiaryBg: "linear-gradient(90deg, #065f46, #047857, #0f766e)",
  },
  destructive: {
    primaryBg:
      "linear-gradient(90deg, #991b1b, #dc2626, #e11d48, #f43f5e, #be123c)",
    secondaryBg: "linear-gradient(90deg, #fb7185, #fda4af, #f87171, #fecdd3)",
    tertiaryBg: "linear-gradient(90deg, #7f1d1d, #b91c1c, #dc2626)",
  },
};

function composerBorderGlowConfig(
  translucent: boolean,
  rimEmphasis: boolean,
  rimVariant: RimVariant = "default",
) {
  let idleOpacity: number;
  if (translucent) {
    idleOpacity = rimEmphasis ? 0.92 : 0.72;
  } else {
    idleOpacity = rimEmphasis ? 0.78 : 0.5;
  }
  const gradients = RIM_BLOB_GRADIENTS[rimVariant];
  return {
    opacityIdle: idleOpacity * 0.12,
    primaryBg: gradients.primaryBg,
    secondaryBg: gradients.secondaryBg,
    tertiaryBg: gradients.tertiaryBg,
    primaryLeft: ["-5%", "75%", "-5%"],
    secondaryLeft: ["65%", "10%", "65%"],
    tertiaryLeft: ["25%", "55%", "25%"],
    durationMain: 6,
    durationSec: 5,
    durationTer: 4,
  };
}

type ComposerBorderGlowState = ReturnType<typeof composerBorderGlowConfig>;

function ComposerCardRimBlobs({
  borderGlow,
  reduceMotion,
}: {
  borderGlow: ComposerBorderGlowState;
  reduceMotion: boolean;
}) {
  return (
    <div className="pointer-events-none absolute inset-0 z-0 overflow-hidden rounded-2xl">
      <motion.div
        animate={{
          opacity: reduceMotion
            ? borderGlow.opacityIdle * 0.82
            : borderGlow.opacityIdle,
        }}
        className="absolute inset-x-0 bottom-0 h-[58%]"
        transition={{ duration: 0.25, ease: "easeOut" }}
      >
        <motion.div
          animate={{
            left: borderGlow.primaryLeft,
          }}
          className="-bottom-10 absolute h-32 w-88 blur-2xl"
          style={{
            background: borderGlow.primaryBg,
          }}
          transition={{
            duration: reduceMotion ? 0.01 : borderGlow.durationMain,
            repeat: reduceMotion ? 0 : Number.POSITIVE_INFINITY,
            ease: "easeInOut",
          }}
        />
        <motion.div
          animate={{
            left: borderGlow.secondaryLeft,
          }}
          className="-bottom-7 absolute h-24 w-52 blur-2xl"
          style={{
            background: borderGlow.secondaryBg,
          }}
          transition={{
            duration: reduceMotion ? 0.01 : borderGlow.durationSec,
            repeat: reduceMotion ? 0 : Number.POSITIVE_INFINITY,
            ease: "easeInOut",
          }}
        />
        <motion.div
          animate={{
            left: borderGlow.tertiaryLeft,
          }}
          className="-bottom-5 absolute h-20 w-44 blur-xl"
          style={{
            background: borderGlow.tertiaryBg,
          }}
          transition={{
            duration: reduceMotion ? 0.01 : borderGlow.durationTer,
            repeat: reduceMotion ? 0 : Number.POSITIVE_INFINITY,
            ease: "easeInOut",
          }}
        />
      </motion.div>
    </div>
  );
}

const PLACEHOLDER_STAGGER_SEC = 0.018;
const PLACEHOLDER_CHAR_DURATION_SEC = 0.16;

const TRAILING_ACTION_DURATION_SEC = 0.2;

const trailingMotionTransition = (reduceMotion: boolean) => ({
  duration: reduceMotion ? 0 : TRAILING_ACTION_DURATION_SEC,
  ease: "easeOut" as const,
});

const trailingCrossfade = (reduceMotion: boolean) => ({
  exit: {
    opacity: reduceMotion ? 1 : 0,
    scale: reduceMotion ? 1 : 0.88,
  },
  initial: {
    opacity: reduceMotion ? 1 : 0,
    scale: reduceMotion ? 1 : 0.88,
  },
});

function FieldSpinner({
  className,
  reduceMotion,
}: {
  className?: string;
  reduceMotion: boolean;
}) {
  return (
    <span
      className={cn(
        "inline-flex origin-center text-muted-foreground",
        !reduceMotion && "animate-spin",
        className,
      )}
    >
      <svg
        aria-hidden="true"
        className="h-4 w-4"
        focusable="false"
        viewBox="0 0 24 24"
      >
        <circle
          className="opacity-[0.22]"
          cx="12"
          cy="12"
          fill="none"
          r="9"
          stroke="currentColor"
          strokeWidth="2.25"
        />
        <circle
          cx="12"
          cy="12"
          fill="none"
          r="9"
          stroke="currentColor"
          strokeDasharray="14 42"
          strokeLinecap="round"
          strokeWidth="2.25"
        />
      </svg>
    </span>
  );
}

function AnimatedPlaceholder({
  text,
  animateKey,
  reduceMotion,
  staggerSec = PLACEHOLDER_STAGGER_SEC,
  charDurationSec = PLACEHOLDER_CHAR_DURATION_SEC,
  className,
  alignTop,
}: {
  text: string;
  animateKey: number;
  reduceMotion: boolean;
  staggerSec?: number;
  charDurationSec?: number;
  className?: string;
  alignTop?: boolean;
}) {
  const chars = useMemo(() => {
    const counts = new Map<string, number>();
    return text.split(/(\s+)/).map((char) => {
      const count = counts.get(char) ?? 0;
      counts.set(char, count + 1);
      return { char, key: `${char}-${count}` };
    });
  }, [text]);

  return (
    <motion.span
      animate="visible"
      className={cn(
        "pointer-events-none absolute inset-x-0 text-pretty text-muted-foreground",
        alignTop
          ? "top-0 flex flex-wrap content-start gap-x-0"
          : "inset-y-0 flex items-center",
        className,
      )}
      initial="hidden"
      key={animateKey}
      variants={{
        hidden: {},
        visible: {
          transition: {
            staggerChildren: reduceMotion ? 0 : staggerSec,
          },
        },
      }}
    >
      {chars.map((glyph) => (
        <motion.span
          className="inline-block whitespace-pre-wrap"
          key={glyph.key}
          transition={{
            duration: reduceMotion ? 0 : charDurationSec,
            ease: "easeOut",
          }}
          variants={{
            hidden: { opacity: reduceMotion ? 1 : 0 },
            visible: { opacity: 1 },
          }}
        >
          {glyph.char}
        </motion.span>
      ))}
    </motion.span>
  );
}

function TrailingLoadingSlot({ reduceMotion }: { reduceMotion: boolean }) {
  const cross = trailingCrossfade(reduceMotion);
  return (
    <motion.div
      animate={{ opacity: 1, scale: 1 }}
      aria-hidden
      className={cn(
        "absolute inset-0 flex items-center justify-center rounded-full",
        "pointer-events-none bg-muted text-muted-foreground shadow-foreground/10 shadow-sm ring-1 ring-foreground/10",
      )}
      exit={cross.exit}
      initial={cross.initial}
      key="composer-trailing-loading"
      layoutId="prompt-composer-trailing"
      transition={trailingMotionTransition(reduceMotion)}
    >
      <FieldSpinner reduceMotion={reduceMotion} />
    </motion.div>
  );
}

function TrailingSendSlot({
  reduceMotion,
  disabled,
  onClick,
}: {
  reduceMotion: boolean;
  disabled: boolean;
  onClick: () => void;
}) {
  const t = useLang();
  const cross = trailingCrossfade(reduceMotion);
  return (
    <motion.div
      animate={{ opacity: 1, scale: 1 }}
      className="absolute inset-0"
      exit={cross.exit}
      initial={cross.initial}
      key="composer-trailing-send"
      layoutId="prompt-composer-trailing"
      transition={trailingMotionTransition(reduceMotion)}
    >
      <button
        className={cn(
          "flex size-full min-h-10 min-w-10 select-none items-center justify-center rounded-full outline-none",
          "shadow-foreground/10 shadow-sm ring-1 ring-foreground/10 transition-[background-color,color,transform] duration-150 ease-out",
          "focus-visible:ring-2 focus-visible:ring-ring/35",
          "fine-hover:enabled:hover:bg-accent fine-hover:enabled:hover:text-accent-foreground",
          "enabled:active:scale-[0.96] motion-reduce:enabled:active:scale-100",
          disabled
            ? "pointer-events-none bg-muted/80 text-muted-foreground opacity-50"
            : "bg-primary text-primary-foreground fine-hover:hover:bg-primary/90",
        )}
        disabled={disabled}
        onClick={onClick}
        type="button"
      >
        <ArrowUp aria-hidden className="size-4 shrink-0" />
        <span className="sr-only">{t("Send prompt", "ارسال")}</span>
      </button>
    </motion.div>
  );
}

export function PromptComposer({
  mentions,
  value,
  placeholder,
  suggestion,
  dismissSuggestion,
  quote,
  cancelReply,
  loading,
  onValueChange,
  onSubmit,
  onStop,
  leadingAction,
  dir,
  className,
  minRows, modifierToSend=false,
  "aria-label": label,
}: {
  mentions: MentionProps;
  value: string;
  placeholder: string;
  suggestion?: string;
  dismissSuggestion: () => void;
  quote?: ReactNode;
  cancelReply?: () => void;
  loading: boolean;
  onValueChange: (v: string) => void;
  onSubmit: (v: string) => void;
  onStop: () => void;
  leadingAction: ReactNode;
  dir: string;
  className: string;
  minRows: number; modifierToSend?:boolean;
  "aria-label": string;
}) {
  const t = useLang(),
    reduceMotion = !!useReducedMotion();
  const [focused, focus] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null),
    view = useRef<HTMLDivElement>(null);
  const hint = !loading && !value ? suggestion : undefined;
  const accept = () => {
    if (!hint) return;
    onValueChange(hint);
    dismissSuggestion();
    textareaRef.current?.focus();
  };
  const borderGlow = useMemo(
    () => composerBorderGlowConfig(loading, focused, "success"),
    [loading, focused],
  );
  const adjustHeight = useCallback(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = el.scrollHeight + "px";
  }, []);
  useLayoutEffect(() => {
    adjustHeight();
    const el = textareaRef.current;
    if (view.current && el && el.selectionEnd === el.value.length)
      view.current.scrollTop = view.current.scrollHeight;
  }, [adjustHeight, value, hint]);
  useLayoutEffect(() => {
    if (!view.current) return;
    let width = -1;
    const o = new ResizeObserver(([entry]) => {
      if (entry.contentRect.width !== width) {
        width = entry.contentRect.width;
        adjustHeight();
      }
    });
    o.observe(view.current);
    return () => o.disconnect();
  }, [adjustHeight]);
  const picker = useMentionPicker(mentions, textareaRef, value, onValueChange);
  const count = readCount(mentions.groups);
  const missing = mentions.groups.some((g) => !g.devices.length);
  const canSend =
    !!value.trim() && !loading && !picker.open && !missing && count <= 8;
  const fireSend = () => {
    if (canSend) onSubmit(value.trim());
  };
  return (
    <form
      data-slot="prompt-composer"
      className={cn("relative", className)}
      onSubmit={(e) => {
        e.preventDefault();
        fireSend();
      }}
    >
      {(focused || loading) && (
        <ComposerCardRimBlobs
          borderGlow={borderGlow}
          reduceMotion={reduceMotion}
        />
      )}
      {picker.popup}
      <div className="composer-inset">
        {quote}
        <MentionTags {...mentions} />
        {mentions.groups.length > 0 && (
          <div
            className="mention-count"
            role="status"
            data-invalid={missing || count > 8}
          >
            {missing
              ? t(
                  "Select a router for each MCP",
                  "برای هر MCP یک روتر انتخاب کنید",
                )
              : count > 8
                ? t(
                    "Limit of 8 checks exceeded",
                    "حداکثر ۸ بررسی در هر پیام مجاز است",
                  )
                : t("Mentioned routers only", "فقط روترهای منشن‌شده")}{" "}
            · {count}/8
          </div>
        )}
        <ScrollArea className="draft-area" viewport={{ ref: view }}>
          <textarea
            ref={textareaRef}
            value={value}
            aria-label={label}
            rows={minRows}
            dir={hint ? (/^[^\p{L}]*[\p{Script=Arabic}\p{Script=Hebrew}]/u.test(hint) ? "rtl" : "ltr") : dir}
            placeholder={hint || placeholder}
            data-suggested={hint ? "" : undefined}
            aria-keyshortcuts={hint ? "Tab ArrowRight" : undefined}
            aria-controls={picker.open ? "mention-list" : undefined}
            aria-activedescendant={
              picker.open && picker.active >= 0
                ? "mention-" + picker.active
                : undefined
            }
            aria-autocomplete="list"
            onChange={(e) => {
              onValueChange(e.target.value);
              picker.detect(e.target.value, e.target.selectionStart);
            }}
            onClick={(e) =>
              picker.detect(
                e.currentTarget.value,
                e.currentTarget.selectionStart,
              )
            }
            onKeyUp={(e) => {
              if (["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key))
                picker.detect(
                  e.currentTarget.value,
                  e.currentTarget.selectionStart,
                );
            }}
            onFocus={() => focus(true)}
            onBlur={() => focus(false)}
            onKeyDown={(e) => {
              if (picker.keyDown(e)) return;
              if (!e.nativeEvent.isComposing && !e.shiftKey && !e.altKey &&
                  !e.ctrlKey && !e.metaKey && !e.repeat) {
                if (e.key === "Escape" && (cancelReply || hint)) {
                  e.preventDefault();
                  (cancelReply ?? dismissSuggestion)();
                  return;
                }
                if (hint && (e.key === "Tab" || e.key === "ArrowRight")) {
                  e.preventDefault();
                  accept();
                  return;
                }
              }
              if (
                e.key === "Enter" &&
                (!modifierToSend || e.ctrlKey || e.metaKey) && !e.shiftKey &&
                !e.nativeEvent.isComposing
              ) {
                e.preventDefault();
                fireSend();
              }
            }}
          />
          {!value && !hint && (
            <div aria-hidden className="draft-hint">
              <AnimatedPlaceholder
                text={placeholder}
                alignTop
                animateKey={0}
                reduceMotion={reduceMotion}
              />
            </div>
          )}
        </ScrollArea>
        {hint && (
          <button type="button" className="accept-hint" dir="ltr" onClick={accept}
            aria-label={t("Use suggestion", "استفاده از پیشنهاد")}
            title={t("Use suggestion · Tab or →", "استفاده از پیشنهاد با Tab یا →")}>
            <kbd>Tab</kbd> <span aria-hidden>→</span>
          </button>
        )}
        <div className="composer-actions">
          {picker.button}
          {leadingAction}
          <div className="send-slot">
            <AnimatePresence initial={false}>
              {loading ? (
                <TrailingLoadingSlot
                  key="loading"
                  reduceMotion={reduceMotion}
                />
              ) : (
                <TrailingSendSlot
                  key="send"
                  disabled={!canSend}
                  reduceMotion={reduceMotion}
                  onClick={fireSend}
                />
              )}
            </AnimatePresence>
            {loading && (
              <button
                type="button"
                aria-label={t("Stop generating", "توقف")}
                className="stop"
                onClick={onStop}
              >
                <Square />
              </button>
            )}
          </div>
        </div>
      </div>
    </form>
  );
}
