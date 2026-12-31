"use client"

import { ScrollArea } from "@/components/ui/scroll-area"
import { cn } from "@/lib/utils"
import React, { useEffect, useState } from "react"
import {createHighlighterCore} from "shiki/core"
import {createJavaScriptRegexEngine} from "shiki/engine/javascript"
const highlighter=createHighlighterCore({themes:[import("shiki/themes/github-light.mjs"),import("shiki/themes/github-dark.mjs")],langs:[import("shiki/langs/json.mjs"),import("shiki/langs/bash.mjs")],engine:createJavaScriptRegexEngine()})

export type CodeBlockProps = {
  children?: React.ReactNode
  className?: string
} & React.HTMLProps<HTMLDivElement>

function CodeBlock({ children, className, ...props }: CodeBlockProps) {
  return (
    <div
      className={cn(
        "not-prose flex w-full flex-col overflow-clip border",
        "border-border bg-card text-card-foreground rounded-xl",
        className
      )}
      {...props}
    >
      {children}
    </div>
  )
}

export type CodeBlockCodeProps = {
  code: string
  language?: string
  theme?: string
  className?: string
} & React.HTMLProps<HTMLDivElement>

function CodeBlockCode({
  code,
  language = "tsx",
  theme = "github-light",
  className,
  ...props
}: CodeBlockCodeProps) {
  const [highlightedHtml, setHighlightedHtml] = useState<string | null>(null)

  useEffect(() => {
    let active=true
    setHighlightedHtml(null)
    highlighter.then(h=>{
      if(active)setHighlightedHtml(h.codeToHtml(code,{lang:h.getLoadedLanguages().includes(language)?language:"text",theme:document.documentElement.classList.contains("dark")?"github-dark":"github-light"}))
    }).catch(()=>{if(active)setHighlightedHtml(null)})
    return ()=>{active=false}
  }, [code, language, theme])

  const classNames = cn(
    "w-full text-[13px] [&>pre]:px-4 [&>pre]:py-4",
    className
  )

  // SSR fallback: render plain code if not hydrated yet
  return <ScrollArea axis="horizontal" dir="ltr">{highlightedHtml ? (
    <div
      data-code-theme={theme}
      className={classNames}
      dangerouslySetInnerHTML={{ __html: highlightedHtml }}
      {...props}
    />
  ) : (
    <div data-code-theme={theme} className={classNames} {...props}>
      <pre>
        <code>{code}</code>
      </pre>
    </div>
  )}</ScrollArea>
}

export type CodeBlockGroupProps = React.HTMLAttributes<HTMLDivElement>

function CodeBlockGroup({
  children,
  className,
  ...props
}: CodeBlockGroupProps) {
  return (
    <div
      className={cn("flex items-center justify-between", className)}
      {...props}
    >
      {children}
    </div>
  )
}

export { CodeBlockGroup, CodeBlockCode, CodeBlock }
