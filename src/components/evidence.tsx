"use client";

import { FileText, Link2, Paperclip, StickyNote, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { ActionButton, ActionForm } from "@/components/ui/action-form";
import { Button, Input, Select, Textarea } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/toast";
import { formatDate } from "@/lib/dates";
import { addEvidenceAction, deleteEvidenceAction } from "@/server/actions/labs";

export type EvidenceItem = { id: number; kind: "link" | "file" | "note"; title: string; url: string; note: string; source: string; createdAt: string };
export type EvidenceOwner = { labAttemptId?: number; projectId?: number; milestoneId?: number; requirementId?: number; skillId?: number };

export function EvidenceList({ items, canDelete = true }: { items: EvidenceItem[]; canDelete?: boolean }) {
  if (!items.length) return null;
  return (
    <ul className="space-y-1.5">
      {items.map((e) => (
        <li key={e.id} className="flex items-start gap-2 text-[12.5px]" data-evidence={e.kind}>
          <span className="mt-0.5 text-fg-faint">{e.kind === "link" ? <Link2 size={13} /> : e.kind === "file" ? <Paperclip size={13} /> : e.source === "lab" ? <FileText size={13} /> : <StickyNote size={13} />}</span>
          <div className="min-w-0 flex-1">
            {e.kind === "link" ? (
              <a href={e.url} target="_blank" rel="noreferrer noopener" className="link break-words">
                {e.title}
              </a>
            ) : e.kind === "file" ? (
              <a href={`/api/evidence/${e.id}/file`} target="_blank" rel="noreferrer" className="link break-words">
                {e.title}
              </a>
            ) : (
              <span className="text-fg">{e.title}</span>
            )}
            {e.kind === "note" && e.note ? <p className="text-fg-muted">{e.note}</p> : null}
            <span className="text-[11px] text-fg-faint">
              {e.source === "lab" ? "From a completed lab · " : ""}
              {formatDate(e.createdAt.slice(0, 10))}
            </span>
          </div>
          {canDelete ? (
            <ActionButton action={deleteEvidenceAction} fields={{ id: e.id }} variant="ghost" className="h-5 px-1" confirm="Remove this evidence?" ariaLabel={`Remove evidence ${e.title}`}>
              <X size={12} />
            </ActionButton>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

/** Attach a link, a note or a file to whatever `owner` identifies. */
export function EvidenceForm({ owner, compact }: { owner: EvidenceOwner; compact?: boolean }) {
  const [kind, setKind] = useState<"link" | "note" | "file">("link");
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLFormElement>(null);
  const toast = useToast();
  const router = useRouter();
  const hidden = Object.entries(owner).map(([k, v]) => <input key={k} type="hidden" name={k} value={String(v)} />);

  async function upload(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await fetch("/api/evidence/upload", { method: "POST", body: new FormData(e.currentTarget) });
      const body = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(body.error ?? "Upload failed.");
      toast.success("File attached as evidence.");
      fileRef.current?.reset();
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setBusy(false);
    }
  }

  const picker = (
    <Select value={kind} onChange={(e) => setKind(e.target.value as typeof kind)} aria-label="Evidence type" className="w-24 shrink-0">
      <option value="link">Link</option>
      <option value="note">Note</option>
      <option value="file">File</option>
    </Select>
  );

  if (kind === "file") {
    return (
      <form ref={fileRef} onSubmit={upload} className="space-y-2">
        {hidden}
        <div className="flex flex-wrap gap-2">
          {picker}
          <Input name="title" placeholder="Title (optional)" aria-label="Evidence title" className="min-w-40 flex-1" />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input type="file" name="file" required aria-label="Evidence file" className="min-w-0 flex-1 text-[12px] text-fg-muted file:mr-2 file:rounded-md file:border file:border-border file:bg-surface-2 file:px-2 file:py-1 file:text-fg" />
          <Button type="submit" size="sm" disabled={busy}>
            {busy ? "Uploading…" : "Attach"}
          </Button>
        </div>
        <p className="text-[11px] text-fg-faint">Images, PDF, text, YAML, JSON or CSV up to 10 MB. Stored locally in data/uploads.</p>
      </form>
    );
  }

  return (
    <ActionForm action={addEvidenceAction} resetOnSuccess className="space-y-2">
      {hidden}
      <input type="hidden" name="kind" value={kind} />
      <div className="flex flex-wrap gap-2">
        {picker}
        <Input name="title" required minLength={2} placeholder={kind === "link" ? "Title, e.g. Pipeline run #42" : "Title"} aria-label="Evidence title" className="min-w-40 flex-1" />
      </div>
      {kind === "link" ? <Input name="url" type="url" required placeholder="https://…" aria-label="Evidence link" /> : <Textarea name="note" required minLength={10} rows={compact ? 2 : 3} placeholder="What you did and how you know it worked" aria-label="Evidence note" />}
      <Button type="submit" size="sm">
        Attach evidence
      </Button>
    </ActionForm>
  );
}
