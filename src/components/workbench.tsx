"use client";

import { AlertCircle, AlertTriangle, CheckCircle2, Info, Search } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { CodeBlock } from "@/components/ui/copy";
import { Badge, Button, Callout, Card, CardBody, CardHeader, Field, Input, Select, Textarea } from "@/components/ui/primitives";
import type { CidrInfo } from "@/lib/workbench/cidr";
import { HANDOFF_KEY } from "@/lib/workbench/detect";
import type { RefEntry } from "@/lib/workbench/reference";
import type { Engine, Finding } from "@/lib/workbench/types";

/** The API accepts 200,000 characters; a file this size or smaller fits. */
const MAX_FILE_BYTES = 200_000;

async function call<T>(tool: string, body: unknown): Promise<T> {
  const res = await fetch(`/api/workbench/${tool}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const data = (await res.json()) as T & { error?: string };
  if (!res.ok) throw new Error(data.error ?? `Request failed (${res.status}).`);
  return data;
}

type CheckResponse = { ok: boolean; engines: Engine[]; findings: Finding[]; output?: string; summary: { errors: number; warnings: number; infos: number }; resources?: { kind: string; name: string }[] };

const ICON = { error: <AlertCircle size={14} className="text-danger" />, warning: <AlertTriangle size={14} className="text-warn" />, info: <Info size={14} className="text-info" /> };

export function EngineBadges({ engines }: { engines: Engine[] }) {
  return (
    <div className="space-y-1.5" data-testid="engines">
      {engines.map((e) => (
        <div key={e.name} className="flex flex-wrap items-start gap-2 text-[12.5px] text-fg-muted">
          <Badge tone={e.kind === "real" ? "ok" : "warn"}>{e.kind === "real" ? "Real tool" : "Static analysis"}</Badge>
          <span>
            <span className="text-fg">{e.name}</span>
            {e.note ? ` · ${e.note}` : ""}
          </span>
        </div>
      ))}
    </div>
  );
}

export function Findings({ result }: { result: CheckResponse }) {
  const { errors, warnings, infos } = result.summary;
  return (
    <div data-testid="findings">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        {result.findings.length === 0 ? (
          <Badge tone="ok">
            <CheckCircle2 size={11} /> No findings
          </Badge>
        ) : (
          <>
            <Badge tone={errors ? "danger" : "neutral"}>{errors} {errors === 1 ? "error" : "errors"}</Badge>
            <Badge tone={warnings ? "warn" : "neutral"}>{warnings} {warnings === 1 ? "warning" : "warnings"}</Badge>
            <Badge tone={infos ? "info" : "neutral"}>{infos} {infos === 1 ? "suggestion" : "suggestions"}</Badge>
          </>
        )}
      </div>
      <EngineBadges engines={result.engines} />
      {result.findings.length === 0 ? <p className="mt-3 text-[13px] text-fg-muted">Nothing was flagged by the checks above. That is not proof the file is correct: see what each engine does and does not cover.</p> : null}
      <ul className="mt-4 space-y-3">
        {result.findings.map((f, i) => (
          <li key={i} className="flex items-start gap-2.5" data-severity={f.severity}>
            <span className="mt-0.5 shrink-0">{ICON[f.severity]}</span>
            <div className="min-w-0">
              <p className="text-[13px] text-fg">
                {f.message}{" "}
                <span className="num text-[11.5px] text-fg-faint">
                  {f.rule}
                  {f.line ? ` · line ${f.line}` : ""}
                </span>
              </p>
              {f.fix ? <p className="text-[12.5px] text-fg-muted">Fix: {f.fix}</p> : null}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Paste, check, read findings. Used by the YAML, Dockerfile, Compose, Kubernetes and Terraform tools. */
export function Checker({ tool, sample, label, outputLabel, options, downloadName }: { tool: string; sample: string; label: string; outputLabel?: string; options?: "yaml"; downloadName?: string }) {
  const [text, setText] = useState("");
  const [showingSample, setShowingSample] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<CheckResponse | null>(null);
  const [indent, setIndent] = useState(2);
  const [output, setOutput] = useState<"yaml" | "json">("yaml");
  const [dragging, setDragging] = useState(false);

  // Text handed over from the Workbench page's paste box: fill it in and check it straight away.
  // Otherwise open with the sample already checked, so the result shows what the checker does.
  useEffect(() => {
    let handed: string | null = null;
    try {
      const raw = sessionStorage.getItem(HANDOFF_KEY);
      const h = raw ? (JSON.parse(raw) as { tool?: string; text?: string }) : null;
      if (h && h.tool === tool && typeof h.text === "string") {
        sessionStorage.removeItem(HANDOFF_KEY);
        handed = h.text;
      }
    } catch {
      /* storage blocked: nothing was handed over */
    }
    setText(handed ?? sample);
    setShowingSample(handed === null);
    void run(handed ?? sample);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, on arrival
  }, []);

  async function onDrop(e: React.DragEvent) {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files[0];
    if (!file) return;
    if (file.size > MAX_FILE_BYTES) return setError(`That file is ${Math.round(file.size / 1000)} KB. The checkers take files up to 200 KB.`);
    const content = await file.text();
    setText(content);
    void run(content);
  }

  async function run(input: string = text) {
    setBusy(true);
    setError(null);
    try {
      setResult(await call<CheckResponse>(tool, options === "yaml" ? { text: input, indent, output } : { text: input }));
    } catch (e) {
      setResult(null);
      setError(e instanceof Error ? e.message : "The check could not be run.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-6 xl:grid-cols-2">
      <Card>
        <CardHeader
          title={label}
          actions={
            <span className="flex gap-1">
              <Button size="sm" variant="ghost" onClick={() => (setText(sample), setShowingSample(true), void run(sample))}>
                Load a sample with problems
              </Button>
              {text ? (
                <Button size="sm" variant="ghost" onClick={() => (setText(""), setResult(null), setShowingSample(false))}>
                  Clear
                </Button>
              ) : null}
            </span>
          }
        />
        <CardBody>
          <Textarea
            value={text}
            onChange={(e) => (setText(e.target.value), setShowingSample(false))}
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={onDrop}
            rows={22}
            spellCheck={false}
            aria-label={label}
            className={`font-mono text-[12.5px] leading-relaxed ${dragging ? "border-accent ring-2 ring-accent-soft" : ""}`}
            placeholder="Paste here, or drop a file"
          />
          {showingSample ? <p className="mt-1.5 text-[12px] text-fg-muted">A sample with problems is shown and checked. Replace it with your own file.</p> : null}
          <div className="mt-3 flex flex-wrap items-end gap-3">
            {options === "yaml" ? (
              <>
                <Field label="Indent">
                  <Select value={indent} onChange={(e) => setIndent(Number(e.target.value))} className="w-20">
                    <option value={2}>2</option>
                    <option value={4}>4</option>
                  </Select>
                </Field>
                <Field label="Output">
                  <Select value={output} onChange={(e) => setOutput(e.target.value as "yaml" | "json")} className="w-24">
                    <option value="yaml">YAML</option>
                    <option value="json">JSON</option>
                  </Select>
                </Field>
              </>
            ) : null}
            <Button variant="primary" onClick={() => run()} disabled={busy}>
              {busy ? "Checking…" : "Check"}
            </Button>
          </div>
          {error ? (
            <p role="alert" className="mt-2 text-[12.5px] text-danger">
              {error}
            </p>
          ) : null}
        </CardBody>
      </Card>
      <div className="space-y-6">
        <Card>
          <CardHeader title="Result" />
          <CardBody>{result ? <Findings result={result} /> : <p className="text-[13px] text-fg-muted">Paste your file and choose Check. Nothing you paste is stored, sent anywhere, built or executed.</p>}</CardBody>
        </Card>
        {result?.resources?.length ? (
          <Card>
            <CardHeader title="Resources found" />
            <CardBody className="flex flex-wrap gap-1.5">
              {result.resources.map((r, i) => (
                <Badge key={i}>
                  {r.kind}/{r.name || "?"}
                </Badge>
              ))}
            </CardBody>
          </Card>
        ) : null}
        {result?.output ? (
          <Card>
            <CardHeader title={outputLabel ?? "Formatted output"} />
            <CardBody>
              <CodeBlock code={result.output} filename={downloadName ?? (options === "yaml" ? (output === "json" ? "converted.json" : "formatted.yaml") : undefined)} />
            </CardBody>
          </Card>
        ) : null}
      </div>
    </div>
  );
}

type FieldDef = { key: string; label: string; type: "select" | "text" | "checkbox"; options?: [string, string][]; hint?: string };

/** Form on the left, generated YAML on the right. */
export function Generator({ tool, fields, defaults, initial, filename }: { tool: string; fields: FieldDef[]; defaults: Record<string, string | boolean>; initial: string; filename: string }) {
  const [values, setValues] = useState(defaults);
  const [output, setOutput] = useState(initial);
  const [error, setError] = useState<string | null>(null);

  async function update(next: Record<string, string | boolean>) {
    setValues(next);
    try {
      setOutput((await call<{ output: string }>(tool, next)).output);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not generate.");
    }
  }

  return (
    <div className="grid gap-6 xl:grid-cols-[22rem_1fr]">
      <Card>
        <CardHeader title="Options" />
        <CardBody className="space-y-3">
          {fields.map((f) =>
            f.type === "checkbox" ? (
              <label key={f.key} className="flex items-center gap-2 text-[13px] text-fg">
                <input type="checkbox" checked={Boolean(values[f.key])} onChange={(e) => update({ ...values, [f.key]: e.target.checked })} className="h-4 w-4 accent-[var(--accent)]" /> {f.label}
              </label>
            ) : f.type === "select" ? (
              <Field key={f.key} label={f.label} hint={f.hint}>
                <Select value={String(values[f.key])} onChange={(e) => update({ ...values, [f.key]: e.target.value })}>
                  {f.options?.map(([v, l]) => (
                    <option key={v} value={v}>
                      {l}
                    </option>
                  ))}
                </Select>
              </Field>
            ) : (
              <Field key={f.key} label={f.label} hint={f.hint}>
                <Input value={String(values[f.key] ?? "")} onChange={(e) => update({ ...values, [f.key]: e.target.value })} />
              </Field>
            ),
          )}
          {error ? (
            <p role="alert" className="text-[12.5px] text-danger">
              {error}
            </p>
          ) : null}
        </CardBody>
      </Card>
      <div className="space-y-4">
        <Callout tone="info" title="A starting point, not a finished pipeline">
          Read every line before you commit it. Names in <code className="font-mono text-[12px]">vars.*</code> or <code className="font-mono text-[12px]">$(…)</code> are placeholders you define in your repository or project. The file has not been run against your code.
        </Callout>
        <Card>
          <CardHeader title={filename} />
          <CardBody>
            <CodeBlock code={output} filename={filename.split("/").pop()} />
          </CardBody>
        </Card>
      </div>
    </div>
  );
}

type CidrResponse = { info: CidrInfo | null; subnets: CidrInfo[] | null; overlaps: { a: string; b: string; contains: string }[] | null; prefixForHosts: number | null };

export function CidrCalculator() {
  const [cidr, setCidr] = useState("10.20.0.0/22");
  const [newPrefix, setNewPrefix] = useState("24");
  const [list, setList] = useState("10.10.0.0/16\n10.20.0.0/16\n10.20.128.0/17");
  const [hosts, setHosts] = useState("50");
  const [result, setResult] = useState<CidrResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function run() {
    try {
      setResult(
        await call<CidrResponse>("cidr", {
          cidr: cidr.trim() || undefined,
          newPrefix: newPrefix.trim() ? Number(newPrefix.replace("/", "")) : undefined,
          list: list.split(/[\n,]/).map((s) => s.trim()).filter(Boolean),
          hosts: hosts.trim() ? Number(hosts) : undefined,
          reserved: 5,
        }),
      );
      setError(null);
    } catch (e) {
      setResult(null);
      setError(e instanceof Error ? e.message : "Could not calculate.");
    }
  }

  const info = result?.info;
  return (
    <div className="grid gap-6 xl:grid-cols-[24rem_1fr]">
      <Card>
        <CardHeader title="Inputs" description="IPv4 only." />
        <CardBody className="space-y-3">
          <Field label="CIDR block">
            <Input value={cidr} onChange={(e) => setCidr(e.target.value)} placeholder="10.0.0.0/24" aria-label="CIDR block" />
          </Field>
          <Field label="Split into subnets of prefix" hint="optional">
            <Input value={newPrefix} onChange={(e) => setNewPrefix(e.target.value)} placeholder="26" aria-label="New prefix" />
          </Field>
          <Field label="Check these blocks for overlaps" hint="one per line">
            <Textarea value={list} onChange={(e) => setList(e.target.value)} rows={4} className="font-mono text-[12.5px]" aria-label="Blocks to compare" />
          </Field>
          <Field label="Hosts needed in an Azure subnet" hint="optional">
            <Input value={hosts} onChange={(e) => setHosts(e.target.value)} type="number" min={1} aria-label="Hosts needed" />
          </Field>
          <Button variant="primary" onClick={run}>
            Calculate
          </Button>
          {error ? (
            <p role="alert" className="text-[12.5px] text-danger">
              {error}
            </p>
          ) : null}
        </CardBody>
      </Card>
      <div className="space-y-6" data-testid="cidr-result">
        {!result ? <Card><CardBody className="pt-5"><p className="text-[13px] text-fg-muted">Enter a block and choose Calculate.</p></CardBody></Card> : null}
        {info ? (
          <Card>
            <CardHeader title={info.cidr} description={info.normalised ? `Normalised from ${info.input}: host bits were set.` : `${info.isPrivate ? "Private (RFC 1918)" : "Public"} · class ${info.ipClass}`} figure={info.usable.toLocaleString()} figureLabel="usable hosts" />
            <CardBody>
              <dl className="grid grid-cols-2 gap-x-8 gap-y-2 text-[13px] sm:grid-cols-3">
                {[
                  ["Network", info.network],
                  ["Broadcast", info.broadcast],
                  ["Netmask", info.netmask],
                  ["Wildcard", info.wildcard],
                  ["First host", info.firstHost],
                  ["Last host", info.lastHost],
                  ["Total addresses", info.total.toLocaleString()],
                  ["Usable in Azure", info.azureUsable != null ? info.azureUsable.toLocaleString() : "Too small (/29 minimum)"],
                  ["Usable in AWS", info.awsUsable != null ? info.awsUsable.toLocaleString() : "Outside /16 to /28"],
                ].map(([k, v]) => (
                  <div key={k}>
                    <dt className="text-[11.5px] text-fg-faint">{k}</dt>
                    <dd className="num text-fg">{v}</dd>
                  </div>
                ))}
              </dl>
              <p className="mt-3 text-[12px] text-fg-faint">Azure and AWS each reserve five addresses in every subnet (network, gateway, two for DNS or future use, broadcast).</p>
            </CardBody>
          </Card>
        ) : null}
        {result?.prefixForHosts != null ? (
          <Callout tone="info">
            {hosts} hosts in an Azure subnet need at least a <span className="num text-fg">/{result.prefixForHosts}</span> ({(2 ** (32 - result.prefixForHosts)).toLocaleString()} addresses, {(2 ** (32 - result.prefixForHosts) - 5).toLocaleString()} usable after the five reserved).
          </Callout>
        ) : null}
        {result?.overlaps ? (
          <Card>
            <CardHeader title="Overlap check" />
            <CardBody>
              {result.overlaps.length === 0 ? (
                <Badge tone="ok">No overlaps: these ranges can be peered</Badge>
              ) : (
                <ul className="space-y-1.5 text-[13px]">
                  {result.overlaps.map((o, i) => (
                    <li key={i} className="flex items-center gap-2">
                      <Badge tone="danger">Overlap</Badge>
                      <span className="num text-fg">
                        {o.a} and {o.b}
                      </span>
                      <span className="text-fg-muted">{o.contains === "a" ? "the first contains the second" : o.contains === "b" ? "the second contains the first" : "partial overlap"}</span>
                    </li>
                  ))}
                </ul>
              )}
            </CardBody>
          </Card>
        ) : null}
        {result?.subnets ? (
          <Card className="overflow-x-auto">
            <CardHeader title="Subnets" figure={result.subnets.length} figureLabel="blocks" />
            <table className="tbl">
              <thead>
                <tr>
                  <th>Subnet</th>
                  <th>Host range</th>
                  <th className="text-right">Usable</th>
                  <th className="text-right">Azure usable</th>
                </tr>
              </thead>
              <tbody>
                {result.subnets.slice(0, 256).map((s) => (
                  <tr key={s.cidr}>
                    <td className="num text-fg">{s.cidr}</td>
                    <td className="num text-fg-muted">
                      {s.firstHost} – {s.lastHost}
                    </td>
                    <td className="num text-right">{s.usable}</td>
                    <td className="num text-right">{s.azureUsable ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {result.subnets.length > 256 ? <p className="px-5 py-3 text-[12px] text-fg-faint">Showing the first 256 of {result.subnets.length}.</p> : null}
          </Card>
        ) : null}
      </div>
    </div>
  );
}

export function Reference({ entries }: { entries: RefEntry[] }) {
  const [q, setQ] = useState("");
  const groups = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const filtered = needle ? entries.filter((e) => `${e.cmd} ${e.what} ${e.example} ${e.group} ${e.note ?? ""}`.toLowerCase().includes(needle)) : entries;
    return [...new Set(filtered.map((e) => e.group))].map((g) => ({ group: g, items: filtered.filter((e) => e.group === g) }));
  }, [q, entries]);
  return (
    <div>
      <div className="relative mb-5 max-w-md">
        <Search size={14} className="pointer-events-none absolute left-2.5 top-2.5 text-fg-faint" />
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search commands, for example “disk” or “port”" aria-label="Search the reference" className="pl-8" />
      </div>
      {groups.length === 0 ? <p className="text-[13px] text-fg-muted">Nothing matches “{q}”.</p> : null}
      <div className="space-y-6">
        {groups.map((g) => (
          <Card key={g.group}>
            <CardHeader title={g.group} />
            <CardBody className="space-y-4">
              {g.items.map((e) => (
                <div key={e.cmd} data-ref={e.cmd}>
                  <div className="flex flex-wrap items-baseline gap-x-3">
                    <code className="font-mono text-[13px] font-semibold text-accent">{e.cmd}</code>
                    <span className="text-[13px] text-fg">{e.what}</span>
                  </div>
                  <CodeBlock code={e.example} className="mt-1.5" />
                  {e.note ? <p className="mt-1 text-[12.5px] text-fg-muted">{e.note}</p> : null}
                </div>
              ))}
            </CardBody>
          </Card>
        ))}
      </div>
    </div>
  );
}
