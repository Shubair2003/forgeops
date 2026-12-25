import { describe, expect, it } from "vitest";
import { parseCsvObjects, toCsv } from "@/lib/csv";
import { checkCompose } from "@/lib/workbench/compose";
import { checkDockerfile } from "@/lib/workbench/dockerfile";
import { checkK8s } from "@/lib/workbench/k8s";
import { findSecrets, withSecretScan } from "@/lib/workbench/secrets";
import { checkTerraform } from "@/lib/workbench/terraform";
import { checkYaml } from "@/lib/workbench/yaml-tool";

// Hostile and tricky inputs, after the safety pass on the Fernbox tools site:
// files built to exhaust memory, numbers that lose digits, secrets under innocent
// names, and spreadsheet formulas hidden in exported text.

const BOMB = [
  'a: &a ["x","x","x","x","x","x","x","x","x"]',
  "b: &b [*a,*a,*a,*a,*a,*a,*a,*a,*a]",
  "c: &c [*b,*b,*b,*b,*b,*b,*b,*b,*b]",
  "d: &d [*c,*c,*c,*c,*c,*c,*c,*c,*c]",
  "e: &e [*d,*d,*d,*d,*d,*d,*d,*d,*d]",
  "f: [*e,*e,*e,*e,*e,*e,*e,*e,*e]",
].join("\n");

describe("YAML bombs are reported, not expanded", () => {
  it("YAML to JSON", () => {
    const r = checkYaml(BOMB, { output: "json" });
    expect(r.ok).toBe(false);
    expect(r.findings.map((f) => f.rule)).toContain("Y003");
    expect(r.output).toBeUndefined();
  });
  it("Compose", () => {
    const r = checkCompose(BOMB);
    expect(r.findings).toEqual([expect.objectContaining({ rule: "CP000", severity: "error" })]);
  });
  it("Kubernetes", () => {
    expect(checkK8s(BOMB).findings.map((f) => f.rule)).toContain("K000");
  });
  it("a normal file with a few aliases still works", () => {
    const r = checkYaml("base: &b {a: 1}\none: *b\ntwo: *b\n", { output: "json" });
    expect(r.ok).toBe(true);
    expect(JSON.parse(r.output!)).toEqual({ base: { a: 1 }, one: { a: 1 }, two: { a: 1 } });
  });
});

describe("numbers keep every digit", () => {
  it("a 19-digit ID survives YAML to JSON and reformatting", () => {
    expect(checkYaml("id: 1234567890123456789\nsmall: 42\nneg: -9007199254740993\n", { output: "json" }).output).toBe('{\n  "id": 1234567890123456789,\n  "small": 42,\n  "neg": -9007199254740993\n}');
    expect(checkYaml("id: 1234567890123456789\n").output).toBe("id: 1234567890123456789\n");
  });
  it("decimals and quoted numbers are untouched", () => {
    expect(JSON.parse(checkYaml('pi: 3.14\nzip: "007"\n', { output: "json" }).output!)).toEqual({ pi: 3.14, zip: "007" });
  });
});

describe("__proto__ keys cannot change the app's own objects", () => {
  it("in YAML to JSON and in the Kubernetes checker", () => {
    checkYaml("__proto__:\n  polluted: yes\n", { output: "json" });
    checkK8s("apiVersion: v1\nkind: Pod\nmetadata:\n  name: x\n  __proto__:\n    polluted: yes\n");
    checkCompose("services:\n  web:\n    image: nginx:1.27\n    __proto__:\n      polluted: yes\n");
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });
});

describe("secrets are recognised by their shape", () => {
  const cases: [string, string][] = [
    ["An AWS access key ID", "ENV AKID=AKIAIOSFODNN7EXAMPLE"],
    ["An Azure storage account key", "ENV STORAGE=DefaultEndpointsProtocol=https;AccountName=acct;AccountKey=Zm9vYmFyYmF6cXV4Zm9vYmFyYmF6cXV4Zm9vYmE=;EndpointSuffix=core.windows.net"],
    ["A signed Azure link (SAS token)", "ENV FEED=https://acct.blob.core.windows.net/c?sv=2022-11-02&sig=abcDEF123%2F456"],
    ["A GitHub token", "ENV GH=ghp_abcdefghijklmnopqrstuvwxyz0123456789"],
    ["A bearer token", "RUN curl -H 'Authorization: Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.abcdef' https://x"],
    ["A password inside a link", "ENV DB=postgres://app:s3cretpw@db:5432/app"],
    ["A private key", "-----BEGIN OPENSSH PRIVATE KEY-----"],
    ["A Slack token", "ENV HOOK=xoxb-1234567890-abcdefghij"],
    ["A password in a connection string", 'ENV SQL="Server=db;User Id=sa;Password=Hunter2!;"'],
  ];
  for (const [label, line] of cases) {
    it(label, () => expect(findSecrets(`FROM alpine:3.20\n${line}\n`)).toEqual([{ line: 2, label }]));
  }

  it("placeholders and references are not secrets", () => {
    const text = ["ENV DB=postgres://app:${DB_PASSWORD}@db/app", "ENV SQL=Password=$SQL_PASSWORD;", "url: https://user:<password>@host", "Authorization: Bearer $TOKEN", "password: changeme-in-vault"].join("\n");
    expect(findSecrets(text)).toEqual([]);
  });

  it("the Dockerfile checker adds what its own rules missed, without repeating them", () => {
    const text = "FROM alpine:3.20\nENV AWS_SECRET_ACCESS_KEY=wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY\nENV GH=ghp_abcdefghijklmnopqrstuvwxyz0123456789\nUSER app\n";
    const r = withSecretScan(checkDockerfile(text), text);
    const onLine = (n: number) => r.findings.filter((f) => f.line === n && /secret|token|key/i.test(f.message)).map((f) => f.rule);
    expect(onLine(2)).toEqual(["DF012"]); // its own rule, once
    expect(onLine(3)).toEqual(["SEC001"]); // missed by name, caught by shape
    expect(r.ok).toBe(false);
  });

  it("Compose and Terraform too", () => {
    const compose = "services:\n  web:\n    image: nginx:1.27\n    environment:\n      CONN: DefaultEndpointsProtocol=https;AccountName=a;AccountKey=Zm9vYmFyYmF6cXV4Zm9vYmFyYmF6cXV4Zm9vYmE=\n";
    expect(withSecretScan(checkCompose(compose), compose).findings.some((f) => f.rule === "SEC001" || /CONN/.test(f.message))).toBe(true);
    const tf = 'resource "azurerm_x" "y" {\n  conn = "DefaultEndpointsProtocol=https;AccountName=a;AccountKey=Zm9vYmFyYmF6cXV4Zm9vYmFyYmF6cXV4Zm9vYmE="\n}\n';
    expect(withSecretScan(checkTerraform(tf), tf).findings.map((f) => f.rule)).toContain("SEC001");
  });

  it("stays fast on a huge single line", () => {
    const t = Date.now();
    findSecrets("x".repeat(190_000) + " ghp_abcdefghijklmnopqrstuvwxyz0123456789");
    expect(Date.now() - t).toBeLessThan(500);
  });
});

describe("CSV export cannot smuggle in spreadsheet formulas", () => {
  it("formula-like text gets a leading quote; numbers and ordinary text do not", () => {
    const csv = toCsv(["company", "note"], [
      ['=HYPERLINK("http://evil","x")', "+cmd|' /C calc'!A0"],
      ["@SUM(1)", "-2+3"],
      ["Acme", "-5"],
      ["Contoso", "3.5"],
    ]);
    expect(csv.split("\n")).toEqual([
      "company,note",
      `"'=HYPERLINK(""http://evil"",""x"")",'+cmd|' /C calc'!A0`,
      "'@SUM(1),'-2+3",
      "Acme,-5",
      "Contoso,3.5",
      "",
    ]);
  });
  it("importing an export gives back the original text", () => {
    const rows = [['=HYPERLINK("x")', "+44 20 7946 0000"], ["Acme", "-5"]];
    expect(parseCsvObjects(toCsv(["a", "b"], rows)).rows).toEqual([{ a: '=HYPERLINK("x")', b: "+44 20 7946 0000" }, { a: "Acme", b: "-5" }]);
  });
});

describe("every small tool survives nasty input", () => {
  const nasty = [
    "",
    " ",
    "\u0000\u0001\u0002",
    "x".repeat(199_000),
    "[".repeat(50_000) + "]".repeat(50_000),
    '{"__proto__":{"polluted":true},"constructor":{"prototype":{"polluted":true}}}',
    "a: &a [1]\nb: *a\n".repeat(2000),
    "😀𝔘nicode \u202e reversed \u200b zero-width",
    "-----BEGIN CERTIFICATE-----\n" + "A".repeat(5000) + "\n-----END CERTIFICATE-----",
    "docker run " + "-e A=1 ".repeat(5000) + "alpine",
    "eyJ" + "a".repeat(10000) + ".eyJ.x",
  ];
  it("each one answers or explains, quickly, without changing the app's objects", async () => {
    const { SIMPLE_TOOLS } = await import("@/lib/workbench/tools");
    const { ToolInputError } = await import("@/lib/workbench/tools/core");
    for (const [slug, load] of Object.entries(SIMPLE_TOOLS)) {
      const tool = await load();
      const opts = Object.fromEntries((tool.options ?? []).map((o) => [o.key, o.type === "date" && o.default === "today" ? "2026-12-28" : o.default]));
      for (const input of tool.input === "text" ? nasty : [""]) {
        const t = Date.now();
        try {
          const out = await tool.run(input, opts);
          expect(typeof out, slug).toBe("string");
        } catch (e) {
          expect(e, `${slug}: ${(e as Error).message}`).toBeInstanceOf(ToolInputError);
        }
        expect(Date.now() - t, `${slug} on ${input.slice(0, 20)}…`).toBeLessThan(3000);
      }
    }
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  }, 120_000);

  it("generators reject option values that would break the YAML they write", async () => {
    const { makeDeployment } = await import("@/lib/workbench/tools/kubernetes");
    expect(() => makeDeployment({ name: "web", image: "nginx\nkind: Secret", port: 80, replicas: 1, cpu: "1", memory: "1Gi", health: "", service: false })).toThrow(/image/);
    expect(() => makeDeployment({ name: "web", image: "nginx", port: 80, replicas: 1, cpu: "1", memory: "1Gi", health: "/x\n  injected: true", service: false })).toThrow(/health path/);
    expect(() => makeDeployment({ name: "web", image: "nginx", port: 80, replicas: 1, cpu: "1", memory: "1Gi", health: "/healthz?ready=1", service: false })).not.toThrow();
  });
});
