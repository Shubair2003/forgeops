"use client";

import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

export type Series = { key: string; label: string; color: string };

const AXIS = { fontSize: 11, fill: "var(--fg-faint)" } as const;

function TooltipBox({ active, payload, label, unit }: { active?: boolean; payload?: { name?: string; value?: number | string; color?: string }[]; label?: string | number; unit?: string }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-md border border-border-strong bg-surface-2 px-3 py-2 text-[12px] shadow-lg shadow-black/30">
      <div className="mb-1 font-medium text-fg">{label}</div>
      {payload.map((p) => (
        <div key={p.name} className="flex items-center gap-2 text-fg-muted">
          <span className="h-2 w-2 rounded-full" style={{ background: p.color }} />
          <span>{p.name}</span>
          <span className="num ml-auto pl-3 text-fg">
            {p.value}
            {unit}
          </span>
        </div>
      ))}
    </div>
  );
}

/** Legend rendered as HTML so labels use text colours and the swatch carries identity. */
export function ChartLegend({ series }: { series: Series[] }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-fg-muted">
      {series.map((s) => (
        <li key={s.key} className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full" style={{ background: s.color }} aria-hidden />
          {s.label}
        </li>
      ))}
    </ul>
  );
}

/** Change over time, one shared percentage axis. */
export function TrendChart({ data, series, xKey, height = 260, unit = "%", domain = [0, 100] }: { data: Record<string, string | number>[]; series: Series[]; xKey: string; height?: number; unit?: string; domain?: [number, number | "auto"] }) {
  return (
    <div>
      <div style={{ height }} role="img" aria-label={`Line chart of ${series.map((s) => s.label).join(", ")}`}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: -18 }}>
            <CartesianGrid stroke="var(--border)" strokeDasharray="3 4" vertical={false} />
            <XAxis dataKey={xKey} tick={AXIS} tickLine={false} axisLine={{ stroke: "var(--border-strong)" }} minTickGap={24} />
            <YAxis domain={domain} tick={AXIS} tickLine={false} axisLine={false} width={48} />
            <Tooltip content={<TooltipBox unit={unit} />} cursor={{ stroke: "var(--border-strong)", strokeDasharray: "3 3" }} />
            {series.map((s) => (
              <Line key={s.key} type="monotone" dataKey={s.key} name={s.label} stroke={s.color} strokeWidth={2} dot={{ r: 4, fill: s.color, stroke: "var(--surface)", strokeWidth: 2 }} activeDot={{ r: 5 }} isAnimationActive={false} />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
      {series.length > 1 ? (
        <div className="mt-3">
          <ChartLegend series={series} />
        </div>
      ) : null}
    </div>
  );
}

/** Magnitude across categories or periods, single series. */
export function BarChartSimple({ data, xKey, yKey, label, color = "var(--series-1)", height = 220, unit = "" }: { data: Record<string, string | number>[]; xKey: string; yKey: string; label: string; color?: string; height?: number; unit?: string }) {
  return (
    <div style={{ height }} role="img" aria-label={`Bar chart of ${label}`}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -18 }} barCategoryGap="28%">
          <CartesianGrid stroke="var(--border)" strokeDasharray="3 4" vertical={false} />
          <XAxis dataKey={xKey} tick={AXIS} tickLine={false} axisLine={{ stroke: "var(--border-strong)" }} interval={0} />
          <YAxis tick={AXIS} tickLine={false} axisLine={false} width={48} allowDecimals={false} />
          <Tooltip content={<TooltipBox unit={unit} />} cursor={{ fill: "var(--surface-2)" }} />
          <Bar dataKey={yKey} name={label} fill={color} radius={[4, 4, 0, 0]} maxBarSize={28} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
