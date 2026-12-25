import { need, type SimpleTool } from "./core";

const FIELDS: [label: string, lo: number, hi: number, names?: string][] = [
  ["Minute", 0, 59],
  ["Hour", 0, 23],
  ["Day of month", 1, 31],
  ["Month", 1, 12, "jan feb mar apr may jun jul aug sep oct nov dec"],
  ["Day of week", 0, 7, "sun mon tue wed thu fri sat"],
];
export const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS = "January February March April May June July August September October November December".split(" ");
const MACROS: Record<string, string> = { "@hourly": "0 * * * *", "@daily": "0 0 * * *", "@midnight": "0 0 * * *", "@weekly": "0 0 * * 0", "@monthly": "0 0 1 * *", "@yearly": "0 0 1 1 *", "@annually": "0 0 1 1 *" };

function field(text: string, i: number): number[] {
  const [label, lo, hi, names] = FIELDS[i];
  const bad = `“${text}” isn't valid for ${label.toLowerCase()} (${lo} to ${hi}).`;
  const value = (x: string) => {
    const k = names ? names.split(" ").indexOf(x.toLowerCase()) : -1;
    if (k >= 0) return k + (i === 3 ? 1 : 0);
    need(/^\d+$/.test(x) && +x >= lo && +x <= hi, bad);
    return +x;
  };
  const out = new Set<number>();
  for (const part of text.split(",")) {
    const m = /^(\*|\w+(?:-\w+)?)(?:\/(\d+))?$/.exec(part);
    need(m && m[2] !== "0", bad);
    let a = lo;
    let b = hi;
    if (m[1] !== "*") {
      const r = m[1].split("-");
      a = value(r[0]);
      b = r[1] ? value(r[1]) : m[2] ? hi : a;
    }
    need(a <= b, bad);
    for (let v = a; v <= b; v += Number(m[2] ?? 1)) out.add(i === 4 && v === 7 ? 0 : v);
  }
  return [...out].sort((x, y) => x - y);
}

export type Cron = { fields: string[]; values: number[][] };

export function parseCron(s: string): Cron {
  const t = s.trim();
  const expanded = MACROS[t] ?? t;
  const fields = expanded.split(/\s+/);
  need(fields.length === 5, "A cron schedule has five parts: minute, hour, day of month, month, day of week. (Kubernetes CronJobs and most CI systems use this five-part form.)");
  return { fields, values: fields.map(field) };
}

/** The next runs after `from`, in local time. Looks up to nine years ahead. */
export function nextRuns({ fields, values }: Cron, from: Date, count: number): Date[] {
  const out: Date[] = [];
  const d = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  const anyDay = [fields[2], fields[4]].map((x) => x.startsWith("*"));
  for (let k = 0; k < 366 * 9 && out.length < count; k++, d.setDate(d.getDate() + 1)) {
    const dom = values[2].includes(d.getDate());
    const dow = values[4].includes(d.getDay());
    if (!values[3].includes(d.getMonth() + 1)) continue;
    // Standard cron: when both day fields are restricted, either one matching is enough.
    if (!(anyDay[0] || anyDay[1] ? dom && dow : dom || dow)) continue;
    for (const h of values[1])
      for (const m of values[0]) {
        const t = new Date(d.getFullYear(), d.getMonth(), d.getDate(), h, m);
        if (t > from && t.getHours() === h && out.length < count) out.push(t); // skips times lost to a clock change
      }
  }
  return out;
}

const pad = (n: number) => String(n).padStart(2, "0");
export const formatRun = (t: Date) => `${DAYS[t.getDay()].slice(0, 3)} ${t.getFullYear()}-${pad(t.getMonth() + 1)}-${pad(t.getDate())} ${pad(t.getHours())}:${pad(t.getMinutes())}`;

export function explainCron(s: string, count = 5, now = new Date()): string {
  const c = parseCron(s);
  const name = (i: number, x: number) => (i === 3 ? MONTHS[x - 1] : i === 4 ? DAYS[x] : String(x));
  const said = FIELDS.map(([label], i) => {
    const t = c.fields[i];
    const v = c.values[i];
    const step = /^\*\/(\d+)$/.exec(t);
    const listed = (list: number[]) => list.slice(0, 12).map((x) => name(i, x)).join(", ") + (list.length > 12 ? "…" : "");
    return `${label}: ${t === "*" ? "every" : step ? `every ${step[1]} (${listed(v)})` : listed(v)}`;
  });
  const both = !c.fields[2].startsWith("*") && !c.fields[4].startsWith("*");
  const runs = nextRuns(c, now, count);
  return `${said.join("\n")}${both ? "\n\nBoth day fields are set, so it runs when either one matches." : ""}\n\nNext runs (this computer's time)\n${runs.map((t) => "  " + formatRun(t)).join("\n") || "  None in the next nine years"}\n\nKubernetes CronJobs use the controller's time zone (usually UTC) unless spec.timeZone is set. GitHub Actions schedules are always UTC.`;
}

export const cronExplainer: SimpleTool = {
  input: "text",
  inputLabel: "Cron schedule",
  sample: "30 9 * * 1-5",
  options: [{ key: "count", label: "Next runs to show", type: "number", default: 5, min: 1, max: 50 }],
  run: (s, o) => explainCron(s, Number(o.count)),
};

const REPEATS = ["Every day", "Weekdays", "Every week", "Every month", "Every hour", "Every few minutes"];
export function buildCron(o: { repeat: string; hour: number; minute: number; weekday: string; day: number; every: number }, now = new Date()): string {
  need(REPEATS.includes(o.repeat), "Choose how often it repeats.");
  need(Number.isInteger(o.hour) && o.hour >= 0 && o.hour <= 23, "The hour must be 0 to 23.");
  need(Number.isInteger(o.minute) && o.minute >= 0 && o.minute <= 59, "The minute must be 0 to 59.");
  const line = {
    "Every day": `${o.minute} ${o.hour} * * *`,
    Weekdays: `${o.minute} ${o.hour} * * 1-5`,
    "Every week": `${o.minute} ${o.hour} * * ${DAYS.indexOf(o.weekday)}`,
    "Every month": `${o.minute} ${o.hour} ${o.day} * *`,
    "Every hour": `${o.minute} * * * *`,
    "Every few minutes": `*/${o.every} * * * *`,
  }[o.repeat]!;
  const runs = nextRuns(parseCron(line), now, 3);
  return `${line}\n\nNext runs (this computer's time)\n${runs.map((t) => "  " + formatRun(t)).join("\n")}${o.repeat === "Every month" && o.day > 28 ? `\n\nMonths without a day ${o.day} are skipped.` : ""}${o.repeat === "Every few minutes" && 60 % o.every ? "\n\nThe count restarts each hour, so the last gap of the hour is shorter." : ""}`;
}

export const cronBuilder: SimpleTool = {
  input: "none",
  options: [
    { key: "repeat", label: "Repeat", type: "select", default: "Weekdays", choices: REPEATS },
    { key: "hour", label: "Hour (0 to 23)", type: "number", default: 9, min: 0, max: 23 },
    { key: "minute", label: "Minute", type: "number", default: 30, min: 0, max: 59 },
    { key: "weekday", label: "Day (for every week)", type: "select", default: "Monday", choices: [...DAYS.slice(1), "Sunday"] },
    { key: "day", label: "Day of the month (for every month)", type: "number", default: 1, min: 1, max: 31 },
    { key: "every", label: "Minutes apart (for every few minutes)", type: "number", default: 15, min: 1, max: 30 },
  ],
  run: (_s, o) => buildCron({ repeat: String(o.repeat), hour: Number(o.hour), minute: Number(o.minute), weekday: String(o.weekday), day: Number(o.day), every: Number(o.every) }),
};
