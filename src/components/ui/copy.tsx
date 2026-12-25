"use client";

import { Check, Copy, Download } from "lucide-react";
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

/** Save text as a file. The desktop app asks where to save it, starting in Downloads. */
export function DownloadButton({ text, filename, className }: { text: string; filename: string; className?: string }) {
  return (
    <button
      type="button"
      onClick={() => {
        const url = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
        const a = Object.assign(document.createElement("a"), { href: url, download: filename.replace(/[^\w.-]+/g, "-") });
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }}
      className={cn("inline-flex h-6 items-center gap-1 rounded border border-border bg-surface-2 px-1.5 text-[11px] text-fg-muted hover:text-fg", className)}
      aria-label={`Download ${filename}`}
      title={`Save as ${filename}`}
    >
      <Download size={12} />
      Download
    </button>
  );
}

/** Monospace block with Copy (and Download, given a file name). Used for commands, YAML and generated files. */
export function CodeBlock({ code, className, label, filename }: { code: string; className?: string; label?: string; filename?: string }) {
  return (
    <div className={cn("group relative", className)}>
      <pre className={cn("overflow-x-auto rounded-md border border-border bg-bg p-3 font-mono text-[12px] leading-relaxed text-fg", filename ? "pr-40" : "pr-16")}>
        <code>{code}</code>
      </pre>
      <div className="absolute right-2 top-2 flex gap-1">
        <CopyButton text={code} label={label ?? "Copy"} />
        {filename ? <DownloadButton text={code} filename={filename} /> : null}
      </div>
    </div>
  );
}
