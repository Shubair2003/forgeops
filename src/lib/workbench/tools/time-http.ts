import { lines, need, plural, type SimpleTool } from "./core";

export function convertTimestamp(input: string): string {
  const s = input.trim();
  need(s, "Enter a Unix time (seconds or milliseconds) or a date such as 2026-01-15 10:30.");
  const n = /^-?\d+(\.\d+)?$/.test(s) ? Number(s) : null;
  // 10-digit numbers are seconds, 13-digit are milliseconds; this cut-off is around the year 5138.
  const d = new Date(n === null ? s.replace(/^(\d{4}-\d\d-\d\d) (\d)/, "$1T$2") : Math.abs(n) < 1e11 ? n * 1000 : n);
  need(!Number.isNaN(d.getTime()), "Enter a Unix time (seconds or milliseconds) or a date such as 2026-01-15 10:30.");
  return [
    `This computer's time: ${d.toLocaleString()}`,
    `UTC: ${d.toUTCString()}`,
    `ISO 8601: ${d.toISOString()}`,
    `Unix seconds: ${Math.floor(d.getTime() / 1000)}`,
    `Unix milliseconds: ${d.getTime()}`,
    ...(n !== null ? [`Read as: ${Math.abs(n) < 1e11 ? "seconds" : "milliseconds"}`] : []),
  ].join("\n");
}

export const timestampTool: SimpleTool = {
  input: "text",
  inputLabel: "Unix time or date",
  sample: "1767225600",
  note: "Log times are often UTC (Azure, Kubernetes, GitHub Actions). India is UTC+5:30.",
  run: (s) => convertTimestamp(s),
};

export const HTTP_STATUS: Record<number, string> = {
  100: "Continue", 101: "Switching Protocols (WebSockets)", 103: "Early Hints",
  200: "OK", 201: "Created: a new item was made", 202: "Accepted: will be handled later", 204: "No Content: worked, nothing to send back", 206: "Partial Content",
  301: "Moved Permanently", 302: "Found: temporary redirect", 303: "See Other", 304: "Not Modified: use your cached copy", 307: "Temporary Redirect: same method", 308: "Permanent Redirect: same method",
  400: "Bad Request: the server couldn't read it", 401: "Unauthorized: sign in first (no or bad credentials)", 403: "Forbidden: signed in but not allowed (check RBAC, firewall, WAF)",
  404: "Not Found", 405: "Method Not Allowed", 406: "Not Acceptable", 408: "Request Timeout", 409: "Conflict: clashes with the current state",
  410: "Gone: removed for good", 411: "Length Required", 412: "Precondition Failed", 413: "Content Too Large (check proxy body limits)", 414: "URI Too Long",
  415: "Unsupported Media Type", 416: "Range Not Satisfiable", 418: "I'm a teapot", 421: "Misdirected Request", 422: "Unprocessable Content: understood but not valid",
  425: "Too Early", 426: "Upgrade Required", 428: "Precondition Required", 429: "Too Many Requests: rate limited, slow down", 431: "Request Header Fields Too Large", 451: "Unavailable For Legal Reasons",
  500: "Internal Server Error: the app failed; check its logs", 501: "Not Implemented",
  502: "Bad Gateway: the proxy or load balancer got a bad answer from the app (app crashed, wrong port)",
  503: "Service Unavailable: overloaded, scaling, or no healthy backends (failing readiness probes)",
  504: "Gateway Timeout: the app behind the proxy didn't answer in time", 505: "HTTP Version Not Supported", 507: "Insufficient Storage", 511: "Network Authentication Required",
};

export function lookupStatus(query: string): string {
  const q = query.trim().toLowerCase();
  const rows = Object.entries(HTTP_STATUS).filter(([k, v]) => !q || k.startsWith(q) || v.toLowerCase().includes(q));
  return rows.map(([k, v]) => `${k}  ${v}`).join("\n") || "No status code matches that.";
}

export const httpStatusTool: SimpleTool = {
  input: "none",
  options: [{ key: "q", label: "Code or word (blank for all)", type: "text", default: "5" }],
  note: "1xx information, 2xx success, 3xx redirect, 4xx the client's mistake, 5xx the server's.",
  run: (_s, o) => lookupStatus(String(o.q ?? "")),
};

const LOG = /^(\S+) \S+ \S+ \[([^\]]+)\] "(\S+) (\S+)[^"]*" (\d{3}) (\d+|-)(?: "([^"]*)" "([^"]*)")?/;

export function summariseAccessLog(input: string, top = 5): string {
  const all = lines(input).filter((l) => l.trim());
  const rows = all.map((l) => LOG.exec(l)).filter((m): m is RegExpExecArray => m !== null);
  need(rows.length, "Paste lines from an Nginx or Apache access log (the common or combined format).");
  const count = (f: (m: RegExpExecArray) => string) => {
    const c = new Map<string, number>();
    for (const m of rows) c.set(f(m), (c.get(f(m)) ?? 0) + 1);
    return [...c].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, top).map(([k, v]) => `  ${v}\t${k}`).join("\n");
  };
  const bytes = rows.reduce((a, m) => a + (Number(m[6]) || 0), 0);
  const errors5 = rows.filter((m) => m[5].startsWith("5")).length;
  const errors4 = rows.filter((m) => m[5].startsWith("4")).length;
  const size = bytes < 1024 ? `${bytes} B` : bytes < 1048576 ? `${(bytes / 1024).toFixed(1)} KB` : `${(bytes / 1048576).toFixed(1)} MB`;
  return [
    `Requests: ${rows.length}${all.length > rows.length ? ` (${plural(all.length - rows.length, "line")} not understood)` : ""}`,
    `Data sent: ${size}`,
    `Client errors (4xx): ${errors4}`,
    `Server errors (5xx): ${errors5}${errors5 ? ` (${((errors5 / rows.length) * 100).toFixed(1)}% of requests)` : ""}`,
    "",
    "Status codes",
    count((m) => m[5]),
    "",
    "Pages",
    count((m) => m[4].split("?")[0]),
    "",
    "Visitors",
    count((m) => m[1]),
  ].join("\n");
}

export const accessLogTool: SimpleTool = {
  input: "text",
  inputLabel: "Access log lines",
  sample:
    '203.0.113.7 - - [24/Dec/2026:10:00:01 +0530] "GET / HTTP/1.1" 200 5120 "-" "Mozilla/5.0"\n203.0.113.7 - - [24/Dec/2026:10:00:02 +0530] "GET /api/items?page=2 HTTP/1.1" 500 87 "-" "Mozilla/5.0"\n198.51.100.4 - - [24/Dec/2026:10:00:05 +0530] "GET / HTTP/1.1" 200 5120 "-" "curl/8.6"',
  options: [{ key: "top", label: "Rows in each list", type: "number", default: 5, min: 1, max: 50 }],
  note: "On a server: tail -n 5000 /var/log/nginx/access.log. In Kubernetes: kubectl logs deploy/ingress-nginx-controller -n ingress-nginx --tail=5000",
  run: (s, o) => summariseAccessLog(s, Number(o.top)),
};
