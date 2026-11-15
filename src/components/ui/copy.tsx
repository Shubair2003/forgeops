"use client";

import { Check, Copy } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils";

export function CopyButton({ text, label = "Copy", className }: { text: string; label?: string; className?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        } catch {
          setCopied(false);
        }
      }}
      className={cn("inline-flex h-6 items-center gap-1 rounded border border-border bg-surface-2 px-1.5 text-[11px] text-fg-muted hover:text-fg", className)}
      aria-label={label}
    >
      {copied ? <Check size={12} /> : <Copy size={12} />}
      {copied ? "Copied" : label}
    </button>
  );
}

/** Monospace block with a copy button. Used for commands, YAML and generated files. */
export function CodeBlock({ code, className, label }: { code: string; className?: string; label?: string }) {
  return (
    <div className={cn("group relative", className)}>
      <pre className="overflow-x-auto rounded-md border border-border bg-bg p-3 pr-16 font-mono text-[12px] leading-relaxed text-fg">
        <code>{code}</code>
      </pre>
      <CopyButton text={code} label={label ?? "Copy"} className="absolute right-2 top-2" />
    </div>
  );
}
