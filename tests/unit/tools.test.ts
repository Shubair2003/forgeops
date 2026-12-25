import { parse as parseYaml } from "yaml";
import { describe, expect, it } from "vitest";
import { ROADMAP } from "@/seed/roadmap";
import { TOOL_GROUPS, TOOLS, toolsForSkill } from "@/lib/workbench/catalog";
import { checkK8s } from "@/lib/workbench/k8s";
import { SIMPLE_TOOLS } from "@/lib/workbench/tools";
import { compareRegimes, epf, gratuity, noticePeriod, taxOf } from "@/lib/workbench/tools/career";
import { readCertificates } from "@/lib/workbench/tools/certificate";
import { chmod } from "@/lib/workbench/tools/chmod";
import { ToolInputError } from "@/lib/workbench/tools/core";
import { buildCron, explainCron, nextRuns, parseCron } from "@/lib/workbench/tools/cron";
import { dockerRunToCompose } from "@/lib/workbench/tools/docker-run";
import { base64 } from "@/lib/workbench/tools/encoding";
import { convertJsonYaml, jsonDiff, jsonPath } from "@/lib/workbench/tools/json";
import { inspectJwt } from "@/lib/workbench/tools/jwt";
import { makeDeployment, makeIngress, makeSecret } from "@/lib/workbench/tools/kubernetes";
import { redactSecrets } from "@/lib/workbench/tools/redact";
import { runRegex } from "@/lib/workbench/tools/regex";
import { convertTimestamp, lookupStatus, summariseAccessLog } from "@/lib/workbench/tools/time-http";

// Worked answers, most carried over from the Fernbox specs for the same tools.
const err = (f: () => unknown, msg: RegExp) => expect(f).toThrow(msg);

describe("catalogue", () => {
  const skills = new Set(ROADMAP.categories.flatMap((c) => c.skills.map((s) => s.slug)));
  it("every linked skill exists on the roadmap, and every tool has a page", () => {
    for (const t of TOOLS) for (const s of t.skills) expect(skills.has(s), `${t.slug} → ${s}`).toBe(true);
    const custom = ["yaml", "dockerfile", "compose", "kubernetes", "terraform", "github-actions", "azure-devops", "cidr", "linux", "bash"];
    for (const t of TOOLS) expect(t.slug in SIMPLE_TOOLS || custom.includes(t.slug), t.slug).toBe(true);
    expect(new Set(TOOLS.map((t) => t.slug)).size).toBe(TOOLS.length);
    for (const t of TOOLS) expect(TOOL_GROUPS.some((g) => g.key === t.group)).toBe(true);
  });
  it("the first skill gets the chmod calculator", () => {
    expect(toolsForSkill("linux-filesystem-permissions").map((t) => t.slug)).toContain("chmod");
  });
  it("every small tool runs on its own sample or defaults without an error", async () => {
    for (const [slug, load] of Object.entries(SIMPLE_TOOLS)) {
      const t = await load();
      const opts = Object.fromEntries((t.options ?? []).map((o) => [o.key, o.type === "date" && o.default === "today" ? "2026-12-28" : o.default]));
      const out = await t.run(t.sample ?? "", opts);
      expect(out.length, slug).toBeGreaterThan(0);
    }
  });
});

describe("chmod", () => {
  it("converts both ways, with special bits", () => {
    expect(chmod("755")).toMatch(/Letters: rwxr-xr-x/);
    expect(chmod("-rw-r--r--")).toMatch(/Number: 644/);
    expect(chmod("4755")).toMatch(/Letters: rwsr-xr-x[\s\S]*setuid/);
    expect(chmod("drwxrwxrwt")).toMatch(/Number: 1777/);
    expect(chmod("777")).toMatch(/Take care/);
    err(() => chmod("999"), /755/);
  });
});

describe("cron", () => {
  it("explains a schedule and its next runs", () => {
    const out = explainCron("30 9 * * 1-5", 3, new Date(2026, 11, 25, 12, 0)); // Friday noon
    expect(out).toMatch(/Minute: 30\nHour: 9\nDay of month: every\nMonth: every\nDay of week: Monday, Tuesday, Wednesday, Thursday, Friday/);
    expect(out).toMatch(/Mon 2026-12-28 09:30\n  Tue 2026-12-29 09:30\n  Wed 2026-12-30 09:30/);
  });
  it("rejects bad lines", () => {
    err(() => parseCron("61 * * * *"), /minute/);
    err(() => parseCron("* * *"), /five parts/);
  });
  it("finds leap days and understands macros", () => {
    expect(nextRuns(parseCron("0 0 29 2 *"), new Date(2026, 0, 1), 2).map((d) => d.getFullYear())).toEqual([2028, 2032]);
    expect(parseCron("@daily").fields).toEqual(["0", "0", "*", "*", "*"]);
  });
  it("builds a line", () => {
    expect(buildCron({ repeat: "Every week", hour: 9, minute: 30, weekday: "Friday", day: 1, every: 15 })).toMatch(/^30 9 \* \* 5\n/);
    expect(buildCron({ repeat: "Every few minutes", hour: 9, minute: 30, weekday: "Monday", day: 1, every: 7 })).toMatch(/^\*\/7 \* \* \* \*[\s\S]*last gap/);
  });
});

describe("JWT", () => {
  const SAMPLE = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIiwiaWF0IjoxNTE2MjM5MDIyfQ.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c";
  it("decodes, and checks an HS256 signature", async () => {
    const out = await inspectJwt(`Bearer ${SAMPLE}`);
    expect(out).toMatch(/"name": "John Doe"/);
    expect(out).toMatch(/iat \(issued\): 2018-01-18 01:30:22 UTC/);
    expect(out).toMatch(/no expiry/);
    expect(await inspectJwt(SAMPLE, "your-256-bit-secret")).toMatch(/^The signature matches this secret\./);
    expect(await inspectJwt(SAMPLE, "wrong")).toMatch(/does NOT match/);
  });
  it("explains what it can't check", async () => {
    const rs = "eyJhbGciOiJSUzI1NiJ9.eyJzdWIiOiJ4In0.c2ln";
    await expect(inspectJwt(rs, "secret")).rejects.toThrow(/public key/);
    await expect(inspectJwt("not.a")).rejects.toThrow(/three parts/);
  });
});

describe("Base64", () => {
  it("round-trips text and URL-safe output", () => {
    expect(base64("sample-password", "Encode", false)).toBe("c2FtcGxlLXBhc3N3b3Jk");
    expect(base64("c2FtcGxlLXBhc3N3b3Jk", "Decode", false)).toBe("sample-password");
    expect(base64("subjects?_d", "Encode", true)).toBe("c3ViamVjdHM_X2Q");
    expect(base64("c3ViamVjdHM_X2Q", "Decode", false)).toBe("subjects?_d");
    expect(base64("नमस्ते", "Encode", false)).toBe("4KSo4KSu4KS44KWN4KSk4KWH");
    err(() => base64("!!!", "Decode", false), /isn't Base64/);
  });
});

describe("certificate reader", () => {
  const PEM =
    "-----BEGIN CERTIFICATE-----\nMIIB1TCCAXugAwIBAgIUDWxWI8JvFTsr+Vni73IUWUWmT4MwCgYIKoZIzj0EAwIw\nOTELMAkGA1UEBhMCSU4xFDASBgNVBAoMC0V4YW1wbGUgTHRkMRQwEgYDVQQDDAtl\neGFtcGxlLmNvbTAeFw0yNjEyMjQxMzQzNDdaFw0zNjEyMjExMzQzNDdaMDkxCzAJ\nBgNVBAYTAklOMRQwEgYDVQQKDAtFeGFtcGxlIEx0ZDEUMBIGA1UEAwwLZXhhbXBs\nZS5jb20wWTATBgcqhkjOPQIBBggqhkjOPQMBBwNCAARa+zTWBk9cgUxKzKze0RZj\ni2q8EIdG+jyxKOTNHvR2cyXJLJx5G+Mq8P0UFKTnwPiSr4rYp4toOaxrBOA9d8tc\no2EwXzAdBgNVHQ4EFgQUEikU/bCImcvk0FdBchYRVHWYvacwDwYDVR0TAQH/BAUw\nAwEB/zAtBgNVHREEJjAkggtleGFtcGxlLmNvbYIPd3d3LmV4YW1wbGUuY29thwQK\nAAABMAoGCCqGSM49BAMCA0gAMEUCIQC9f6YlG01J8j+xnbEejK7oui7f2ORNYrKs\nlz9RD2zGfQIgYTCUBaC6QQ3M703SpqwUtV8dWoX534y5GkljUOMM4Q4=\n-----END CERTIFICATE-----";
  it("reads who it's for, the names, key and dates", async () => {
    const [c] = await readCertificates(PEM, Date.UTC(2026, 11, 25));
    expect(c).toMatchObject({ subject: "C=IN, O=Example Ltd, CN=example.com", names: ["example.com", "www.example.com", "10.0.0.1"], key: "Elliptic curve P-256", isCa: true });
    expect(c.notAfter.toISOString()).toBe("2036-12-21T13:43:47.000Z");
    expect(c.daysLeft).toBe(3649);
    expect(c.sha256).toMatch(/^[0-9a-f]{64}$/);
  });
  it("refuses damaged or missing input", async () => {
    await expect(readCertificates("hello")).rejects.toThrow(/BEGIN CERTIFICATE/);
    await expect(readCertificates("-----BEGIN CERTIFICATE-----\nMIIB1TCCAXug\n-----END CERTIFICATE-----")).rejects.toBeInstanceOf(ToolInputError);
  });
});

describe("regex", () => {
  it("lists matches with groups and line numbers", async () => {
    const out = await runRegex("ERROR\\s+(\\S+)", "", "a\nERROR web down\nok\nERROR api slow");
    expect(out).toBe('2 matches\n\n1. "ERROR web" on line 2\n     group 1: web\n2. "ERROR api" on line 4\n     group 1: api');
    await expect(runRegex("(", "", "x")).rejects.toThrow(/isn't valid/);
    expect(await runRegex("zzz", "", "abc")).toBe("No matches.");
  });
});

describe("JSON and YAML", () => {
  it("converts both ways and keeps long numbers", () => {
    expect(convertJsonYaml('{"id":12345678901234567890,"n":[1,2]}', "Work it out")).toBe("id: 12345678901234567890\nn:\n  - 1\n  - 2\n");
    expect(convertJsonYaml("id: 12345678901234567890\nok: true\n", "Work it out")).toBe('{\n  "id": 12345678901234567890,\n  "ok": true\n}');
    err(() => convertJsonYaml('{"a":', "JSON to YAML"), /valid JSON/);
    err(() => convertJsonYaml("a: 1\na: 2\n", "YAML to JSON"), /YAML/);
    err(() => convertJsonYaml('a: &a ["x","x","x","x","x","x","x","x","x"]\nb: &b [*a,*a,*a,*a,*a,*a,*a,*a,*a]\nc: &c [*b,*b,*b,*b,*b,*b,*b,*b,*b]\nd: [*c,*c,*c,*c,*c,*c,*c,*c,*c]\n', "YAML to JSON"), /YAML bomb/);
  });
  it("picks with a path", () => {
    const doc = '{"items":[{"metadata":{"name":"web"},"status":{"phase":"Running"}},{"metadata":{"name":"worker"},"status":{"phase":"Pending"}}]}';
    expect(jsonPath(doc, "items[*].metadata.name")).toBe('[\n  "web",\n  "worker"\n]');
    expect(jsonPath(doc, "$.items[-1].status.phase")).toBe("Pending");
    err(() => jsonPath(doc, "items[5]"), /Nothing/);
  });
  it("compares", () => {
    expect(jsonDiff('{"replicas":2,"name":"web","port":80,"tags":["a"]}', '{"name":"web","replicas":3,"tags":["a"]}')).toBe("~ replicas: 2 → 3\n- port: 80");
    expect(jsonDiff('{"a":1}', '{"a":1}')).toBe("Both hold the same data.");
  });
});

describe("hide secrets", () => {
  it("masks secrets but keeps the shape of the text", () => {
    const out = redactSecrets(
      ["postgres://app:s3cretpw@db:5432/orders", "export AWS_ACCESS_KEY_ID=AKIAIOSFODNN7EXAMPLE", "DB_PASSWORD=sample-pass-123", "AccountKey=Zm9vYmFyYmF6cXV4Zm9vYmFy==;EndpointSuffix=core.windows.net", "Authorization: Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0In0.c2lnbmF0dXJlLXNhbXBsZQ", "token: ghp_abcdefghijklmnopqrstuvwxyz0123456789"].join("\n"),
    );
    expect(out.split("\n")).toEqual(["postgres://app:[REDACTED]@db:5432/orders", "export AWS_ACCESS_KEY_ID=[AWS KEY ID]", "DB_PASSWORD=[REDACTED]", "AccountKey=[REDACTED];EndpointSuffix=core.windows.net", "Authorization: Bearer [JWT]", "token: [GITHUB TOKEN]"]);
  });
  it("leaves placeholders, and hides emails and IPs only when asked", () => {
    expect(redactSecrets("password: ${DB_PASSWORD}\nurl=postgres://u:${PW}@h/db")).toBe("password: ${DB_PASSWORD}\nurl=postgres://u:${PW}@h/db");
    expect(redactSecrets("from a@b.com at 10.0.0.1")).toBe("from a@b.com at 10.0.0.1");
    expect(redactSecrets("from a@b.com at 10.0.0.1", { emails: true, ips: true })).toBe("from [EMAIL] at [IP]");
  });
});

describe("Kubernetes generators", () => {
  const noErrors = (yaml: string) => checkK8s(yaml).findings.filter((f) => f.severity === "error");
  it("a Deployment and Service that pass the ForgeOps validator", () => {
    const y = makeDeployment({ name: "web", image: "nginxinc/nginx-unprivileged:1.27", port: 8080, replicas: 2, cpu: "100m", memory: "128Mi", health: "/", service: true });
    expect(y).toMatch(/containerPort: 8080[\s\S]*readinessProbe[\s\S]*kind: Service/);
    expect(noErrors(y)).toEqual([]);
    err(() => makeDeployment({ name: "Bad_Name", image: "x", port: 1, replicas: 1, cpu: "1", memory: "1Gi", health: "", service: false }), /valid Kubernetes name/);
    err(() => makeDeployment({ name: "web", image: "x", port: 80, replicas: 1, cpu: "lots", memory: "1Gi", health: "", service: false }), /CPU amount/);
  });
  it("an Ingress that passes the validator", () => {
    const y = makeIngress({ name: "web", host: "app.example.com", service: "web", port: 80, className: "nginx", tls: true });
    expect(y).toMatch(/host: app\.example\.com[\s\S]*number: 80/);
    expect(noErrors(y)).toEqual([]);
    err(() => makeIngress({ name: "web", host: "not a host", service: "web", port: 80, className: "nginx", tls: false }), /host/);
  });
  it("Secrets: make and read back", () => {
    const y = makeSecret("DB_USER=demo\nDB_PASS=sample-pass\n# comment\n", { mode: "Make a Secret", name: "app-secrets", namespace: "default" });
    expect(y).toMatch(/DB_USER: ZGVtbw==\n  DB_PASS: c2FtcGxlLXBhc3M=/);
    expect(makeSecret(y, { mode: "Read a Secret", name: "", namespace: "" })).toBe("DB_USER=demo\nDB_PASS=sample-pass");
  });
});

describe("docker run to Compose", () => {
  it("maps flags to a service", () => {
    const y = dockerRunToCompose("docker run -d --name web -p 8080:80 -v data:/usr/share/nginx/html -e TZ=Asia/Kolkata --restart unless-stopped nginx:1.27");
    expect(parseYaml(y)).toEqual({ services: { web: { image: "nginx:1.27", container_name: "web", ports: ["8080:80"], volumes: ["data:/usr/share/nginx/html"], environment: ["TZ=Asia/Kolkata"], restart: "unless-stopped" } }, volumes: { data: {} } });
  });
  it("handles combined flags, host networking, commands and unknown flags", () => {
    const y = dockerRunToCompose("docker run --rm -itp 80:80 --network host --weird x alpine sh -c 'echo hi'");
    expect(parseYaml(y).services.alpine).toEqual({ image: "alpine", stdin_open: true, tty: true, ports: ["80:80"], network_mode: "host", command: ["sh", "-c", "echo hi"] });
    expect(y).toMatch(/# --weird was left out/);
    err(() => dockerRunToCompose("ls"), /docker run/);
    expect(dockerRunToCompose("docker run -e DB_PASSWORD=x postgres:16")).toMatch(/Secret values were written/);
  });
});

describe("time and HTTP", () => {
  it("converts timestamps in seconds and milliseconds", () => {
    expect(convertTimestamp("1767225600")).toMatch(/ISO 8601: 2026-01-01T00:00:00\.000Z[\s\S]*Read as: seconds/);
    expect(convertTimestamp("1767225600000")).toMatch(/ISO 8601: 2026-01-01T00:00:00\.000Z[\s\S]*Read as: milliseconds/);
    err(() => convertTimestamp("next tuesday"), /Unix time/);
  });
  it("looks up status codes", () => {
    expect(lookupStatus("404")).toBe("404  Not Found");
    expect(lookupStatus("gateway")).toMatch(/^502 [\s\S]*\n504 /);
  });
  it("summarises an access log", () => {
    const log = '203.0.113.7 - - [24/Dec/2026:10:00:01 +0530] "GET / HTTP/1.1" 200 5120 "-" "Mozilla/5.0"\n203.0.113.7 - - [24/Dec/2026:10:00:02 +0530] "GET /api/items?page=2 HTTP/1.1" 500 87 "-" "Mozilla/5.0"\n198.51.100.4 - - [24/Dec/2026:10:00:05 +0530] "GET / HTTP/1.1" 200 5120 "-" "curl/8.6"\nnot a log line';
    expect(summariseAccessLog(log)).toMatch(/Requests: 3 \(1 line not understood\)\nData sent: 10\.1 KB\nClient errors \(4xx\): 0\nServer errors \(5xx\): 1 \(33\.3% of requests\)[\s\S]*2\t200\n  1\t500[\s\S]*2\t\/\n  1\t\/api\/items[\s\S]*2\t203\.0\.113\.7/);
  });
});

describe("career calculators", () => {
  it("tax, worked by hand", () => {
    // New regime on ₹20L: taxed on 19.25L. 5% of 4L + 10% of 4L + 15% of 4L + 20% of 3.25L = 1,85,000, plus 4% cess.
    expect(taxOf(1925000, "new")).toBe(192400);
    // Just over the ₹12L rebate: marginal relief caps the tax at the ₹10,000 above it, plus cess.
    expect(taxOf(1210000, "new")).toBe(10400);
    // Old regime on 7,72,500: 12,500 + 20% of 2,72,500 = 67,000, plus cess.
    expect(taxOf(772500, "old")).toBe(69680);
    const out = compareRegimes({ salary: 1000000, other: 0, age: "Below 60", c80: 150000, hra: 0, health: 25000, parents: 0, parentSenior: false, nps: 0, homeLoan: 0, employerNps: 0, profTax: 2500, otherDeductions: 0 });
    expect(out).toMatch(/^The new regime saves you ₹69,680 a year\.\n\nNew regime tax: ₹0/);
  });
  it("gratuity", () => {
    expect(gratuity({ basic: 40000, total: 0, years: 5, months: 0, kind: "Permanent" })).toMatch(/^Gratuity: ₹1,15,385/);
    expect(gratuity({ basic: 40000, total: 0, years: 4, months: 11, kind: "Permanent" })).toMatch(/^Nothing is due yet/);
    expect(gratuity({ basic: 40000, total: 0, years: 1, months: 0, kind: "Fixed-term contract" })).toMatch(/^Gratuity: ₹23,077/);
    expect(gratuity({ basic: 500000, total: 0, years: 20, months: 0, kind: "Permanent" })).toMatch(/^Gratuity: ₹20,00,000[\s\S]*limit is ₹20 lakh/);
  });
  it("EPF", () => {
    expect(epf({ basic: 30000, onFull: true, age: 25, until: 26, balance: 0, raise: 0, rate: 0, pension: false })).toMatch(/^At 26: ₹86,400/);
    expect(epf({ basic: 30000, onFull: false, age: 25, until: 26, balance: 0, raise: 0, rate: 8.25, pension: true })).toMatch(/From your pay: ₹3,000\n  From your employer: ₹918, plus ₹2,083 to the pension fund/);
  });
  it("notice period", () => {
    expect(noticePeriod({ resign: "2026-12-28", notice: 60, unit: "Days", bought: 0, leave: 0, gap: 0 })).toMatch(/Last working day: Friday, 26 February 2027\nEarliest joining day: Monday, 1 March 2027\nDays from resigning to joining: 63/);
    expect(noticePeriod({ resign: "2027-01-31", notice: 1, unit: "Months", bought: 0, leave: 0, gap: 0 })).toMatch(/Last working day: Sunday, 28 February 2027/);
    err(() => noticePeriod({ resign: "2026-12-28", notice: 10, unit: "Days", bought: 20, leave: 0, gap: 0 }), /more than the notice/);
  });
});
