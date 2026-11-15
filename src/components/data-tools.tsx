"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/toast";

/** Restore from a JSON export. Replaces everything, so it asks twice and the server backs up first. */
export function ImportForm() {
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const router = useRouter();

  async function run() {
    const file = ref.current?.files?.[0];
    if (!file) return toast.error("Choose a ForgeOps export file first.");
    if (!window.confirm(`Replace ALL current data with “${file.name}”?\n\nA backup of the current database is written to data/backups first.`)) return;
    setBusy(true);
    try {
      const text = await file.text();
      JSON.parse(text);
      const res = await fetch("/api/import", { method: "POST", headers: { "content-type": "application/json", "x-forgeops-confirm": "replace" }, body: text });
      const data = (await res.json()) as { error?: string; backupFile?: string };
      if (!res.ok) throw new Error(data.error ?? "Import failed.");
      toast.success(`Import complete. Previous data saved as data/backups/${data.backupFile}.`);
      if (ref.current) ref.current.value = "";
      router.refresh();
    } catch (e) {
      toast.error(e instanceof SyntaxError ? "That file is not valid JSON." : e instanceof Error ? e.message : "Import failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <input ref={ref} type="file" accept="application/json,.json" aria-label="Export file to import" className="min-w-0 flex-1 text-[12px] text-fg-muted file:mr-2 file:rounded-md file:border file:border-border file:bg-surface-2 file:px-2 file:py-1 file:text-fg" />
      <Button variant="danger" onClick={run} disabled={busy}>
        {busy ? "Importing…" : "Import and replace"}
      </Button>
    </div>
  );
}
