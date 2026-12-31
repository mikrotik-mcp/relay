import { ScrollArea } from "@/components/ui/scroll-area";
import { memo, useLayoutEffect, useRef } from "react";
import katex from "katex";
import "katex/dist/katex.min.css";

export default memo(function Formula({
  tex,
  display,
}: {
  tex: string;
  display: boolean;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const root = ref.current!;
    try {
      katex.render(tex, root, {
        displayMode: display,
        trust: false,
        maxExpand: 256,
        maxSize: 12,
        throwOnError: true,
        strict: "ignore",
      });
    } catch {
      // Preserve incomplete streaming expressions and unsupported commands as inert text.
      root.textContent = tex;
    }
  }, [tex, display]);
  const formula = (
    <span
      className={display ? "formula display-formula" : "formula"}
      dir="ltr"
      ref={ref}
    />
  );
  return display ? <ScrollArea axis="horizontal" dir="ltr">{formula}</ScrollArea> : formula;
});
