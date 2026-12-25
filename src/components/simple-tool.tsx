"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { CopyButton, DownloadButton } from "@/components/ui/copy";
import { Button, Callout, Card, CardBody, CardHeader, Field, Input, Select, Textarea } from "@/components/ui/primitives";
import { MAX_INPUT, ToolInputError, type OptionDef, type Opts, type SimpleTool } from "@/lib/workbench/tools/core";
import { SIMPLE_TOOLS } from "@/lib/workbench/tools";

const today = () => new Date().toISOString().slice(0, 10);

function defaults(options: OptionDef[] = []): Opts {
  return Object.fromEntries(options.map((o) => [o.key, o.type === "date" && o.default === "today" ? today() : o.default]));
}

function OptionField({ o, value, onChange }: { o: OptionDef; value: Opts[string]; onChange: (v: Opts[string]) => void }) {
  const id = `opt-${o.key}`;
  if (o.type === "checkbox")
    return (
      <label className="flex items-center gap-2 text-[13px] text-fg sm:col-span-2">
        <input id={id} type="checkbox" checked={Boolean(value)} onChange={(e) => onChange(e.target.checked)} className="accent-[var(--color-accent)]" />
        {o.label}
      </label>
    );
  if (o.type === "select")
    return (
      <Field label={o.label}>
        <Select id={id} value={String(value)} onChange={(e) => onChange(e.target.value)}>
          {o.choices.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </Select>
      </Field>
    );
  if (o.type === "textarea")
    return (
      <Field label={o.label} className="sm:col-span-2">
        <Textarea id={id} value={String(value)} onChange={(e) => onChange(e.target.value)} rows={6} spellCheck={false} maxLength={MAX_INPUT} className="font-mono text-[12.5px]" />
      </Field>
    );
  return (
    <Field label={o.label}>
      <Input
        id={id}
        type={o.type === "number" ? "number" : o.type === "date" ? "date" : "text"}
        value={String(value)}
        min={o.type === "number" ? o.min : undefined}
        max={o.type === "number" ? o.max : undefined}
        step={o.type === "number" ? (o.step ?? "any") : undefined}
        spellCheck={false}
        autoComplete="off"
        onChange={(e) => onChange(o.type === "number" ? (e.target.value === "" ? "" : Number(e.target.value)) : e.target.value)}
        className={o.type === "text" ? "font-mono text-[12.5px]" : undefined}
      />
    </Field>
  );
}

/** A small Workbench tool: input, options, live result. Everything runs in this window. */
export function SimpleToolRunner({ slug }: { slug: string }) {
  const [tool, setTool] = useState<SimpleTool | null>(null);
  const [input, setInput] = useState("");
  const [opts, setOpts] = useState<Opts>({});
  const [result, setResult] = useState<{ ok: true; text: string } | { ok: false; error: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [showingSample, setShowingSample] = useState(false);
  const run = useRef(0);

  useEffect(() => {
    let live = true;
    void SIMPLE_TOOLS[slug]?.().then((t) => {
      if (!live) return;
      setTool(t);
      setOpts(defaults(t.options));
      // Open with the sample filled in, so the result shows what the tool does straight away.
      setInput(t.input === "text" ? (t.sample ?? "") : "");
      setShowingSample(t.input === "text" && Boolean(t.sample));
    });
    return () => {
      live = false;
    };
  }, [slug]);

  // Recalculate a moment after any change. Older answers never replace newer ones.
  useEffect(() => {
    if (!tool) return;
    if (tool.input === "text" && !input.trim()) {
      setResult(null);
      return;
    }
    const id = ++run.current;
    const t = setTimeout(async () => {
      setBusy(true);
      try {
        const text = await tool.run(input, opts);
        if (id === run.current) setResult({ ok: true, text });
      } catch (e) {
        if (id !== run.current) return;
        setResult({ ok: false, error: e instanceof ToolInputError ? e.message : `Something went wrong: ${(e as Error).message}` });
      } finally {
        if (id === run.current) setBusy(false);
      }
    }, 200);
    return () => clearTimeout(t);
  }, [tool, input, opts]);

  const hasOptions = useMemo(() => (tool?.options ?? []).length > 0, [tool]);

  if (!tool) return <p className="text-[13px] text-fg-muted">Loading…</p>;

  async function onDrop(e: React.DragEvent) {
    e.preventDefault();
    setDragging(false);
    const f = e.dataTransfer.files[0];
    if (!f) return;
    if (f.size > MAX_INPUT) return setResult({ ok: false, error: `That file is ${Math.round(f.size / 1000)} KB. The limit is 200 KB.` });
    setInput(await f.text());
    setShowingSample(false);
  }

  return (
    <div className="grid gap-6 xl:grid-cols-2">
      <div className="space-y-6">
        {tool.input === "text" ? (
          <Card>
            <CardHeader
              title={tool.inputLabel ?? "Input"}
              actions={
                input ? (
                  <Button size="sm" variant="ghost" onClick={() => (setInput(""), setShowingSample(false))}>
                    Clear
                  </Button>
                ) : tool.sample ? (
                  <Button size="sm" variant="ghost" onClick={() => (setInput(tool.sample!), setShowingSample(true))}>
                    Try a sample
                  </Button>
                ) : null
              }
            />
            <CardBody>
              <Textarea
                value={input}
                onChange={(e) => (setInput(e.target.value), setShowingSample(false))}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={onDrop}
                rows={12}
                maxLength={MAX_INPUT}
                spellCheck={false}
                autoComplete="off"
                aria-label={tool.inputLabel ?? "Input"}
                placeholder="Paste here, or drop a file"
                className={`font-mono text-[12.5px] leading-relaxed ${dragging ? "border-accent ring-2 ring-accent-soft" : ""}`}
              />
              {showingSample ? <p className="mt-1.5 text-[12px] text-fg-muted">Sample shown. Replace it with your own.</p> : null}
            </CardBody>
          </Card>
        ) : null}
        {hasOptions ? (
          <Card>
            <CardHeader title={tool.input === "text" ? "Options" : "Settings"} />
            <CardBody className="grid gap-3 sm:grid-cols-2">
              {tool.options!.map((o) => (
                <OptionField key={o.key} o={o} value={opts[o.key] ?? ""} onChange={(v) => setOpts((p) => ({ ...p, [o.key]: v }))} />
              ))}
            </CardBody>
          </Card>
        ) : null}
      </div>

      <Card className="h-fit" data-testid="tool-result">
        <CardHeader
          title="Result"
          actions={
            result?.ok ? (
              <span className="flex gap-1">
                <CopyButton text={result.text} />
                <DownloadButton text={result.text} filename={tool.filename ?? `${slug}.${tool.output === "yaml" ? "yaml" : tool.output === "json" ? "json" : "txt"}`} />
              </span>
            ) : null
          }
        />
        <CardBody>
          {result === null ? (
            <p className="text-[13px] text-fg-muted">{busy ? "Working…" : tool.input === "text" ? "Paste something, or try the sample. Nothing you paste leaves this computer." : "Working…"}</p>
          ) : result.ok ? (
            <pre className="max-h-[70vh] overflow-auto whitespace-pre-wrap break-words rounded-lg bg-surface-2 p-3 font-mono text-[12.5px] leading-relaxed text-fg">{result.text}</pre>
          ) : (
            <Callout tone="warn">{result.error}</Callout>
          )}
          {tool.note ? <p className="mt-3 text-[12px] text-fg-muted">{tool.note}</p> : null}
        </CardBody>
      </Card>
    </div>
  );
}
