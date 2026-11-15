import { describe, expect, it } from "vitest";
import { parse, parseAllDocuments } from "yaml";
import { generateAzdo } from "@/lib/workbench/azdo";
import { SAMPLES } from "@/lib/workbench/catalog";
import { checkCompose } from "@/lib/workbench/compose";
import { checkDockerfile, parseDockerfile } from "@/lib/workbench/dockerfile";
import { generateGha } from "@/lib/workbench/gha";
import { checkK8s } from "@/lib/workbench/k8s";
import { BASH_REFERENCE, LINUX_REFERENCE } from "@/lib/workbench/reference";
import { checkTerraform, formatTerraform } from "@/lib/workbench/terraform";
import { checkYaml } from "@/lib/workbench/yaml-tool";

const rules = (r: { findings: { rule: string }[] }) => r.findings.map((f) => f.rule);

describe("YAML validator", () => {
  it("accepts valid YAML and reformats it", () => {
    const r = checkYaml("a:   1\nlist: [x,  y]\n");
    expect(r.ok).toBe(true);
    expect(r.engines[0].kind).toBe("real");
    expect(parse(r.output!)).toEqual({ a: 1, list: ["x", "y"] });
  });
  it("reports duplicate keys with a line number", () => {
    const r = checkYaml(SAMPLES.yaml);
    expect(r.ok).toBe(false);
    expect(r.findings[0]).toMatchObject({ severity: "error", rule: "DUPLICATE_KEY", line: 7 });
    expect(r.output).toBeUndefined();
  });
  it("reports syntax errors, tabs and empty input", () => {
    expect(checkYaml("a: [1, 2").ok).toBe(false);
    expect(checkYaml("a:\n\tb: 1\n").findings.some((f) => f.message.includes("Tab"))).toBe(true);
    expect(checkYaml("   ").ok).toBe(false);
  });
  it("converts to JSON and handles multiple documents", () => {
    expect(JSON.parse(checkYaml("a: 1", { output: "json" }).output!)).toEqual({ a: 1 });
    const multi = checkYaml("a: 1\n---\nb: 2\n");
    expect(multi.documents).toBe(2);
    expect(parseAllDocuments(multi.output!)).toHaveLength(2);
  });
});

describe("Dockerfile checker", () => {
  it("is labelled as static analysis", () => {
    expect(checkDockerfile("FROM alpine:3.20\n").engines[0].kind).toBe("static");
  });
  it("joins continuation lines and skips comments", () => {
    const ins = parseDockerfile("# comment\nFROM alpine:3.20\nRUN apk add --no-cache \\\n    curl \\\n    git\n");
    expect(ins).toHaveLength(2);
    expect(ins[1]).toMatchObject({ name: "RUN", line: 3 });
    expect(ins[1].args).toContain("curl git");
  });
  it("flags the problems in the sample", () => {
    const r = checkDockerfile(SAMPLES.dockerfile);
    expect(r.ok).toBe(false);
    expect(rules(r)).toEqual(expect.arrayContaining(["DF002", "DF003", "DF009", "DF012", "DF013", "DF016", "DF017"]));
  });
  it("passes a careful multi-stage Dockerfile without errors or warnings", () => {
    const good = `FROM golang:1.23-alpine AS build
WORKDIR /src
COPY go.mod ./
RUN go mod download
COPY . .
RUN CGO_ENABLED=0 go build -o /app .

FROM gcr.io/distroless/static-debian12:nonroot
COPY --from=build /app /app
USER nonroot
ENTRYPOINT ["/app"]
`;
    const r = checkDockerfile(good);
    expect(r.ok).toBe(true);
    expect(r.findings.filter((f) => f.severity !== "info")).toEqual([]);
  });
  it("catches apt, pipe-to-shell, sudo and root problems", () => {
    const r = checkDockerfile("FROM ubuntu\nRUN apt-get install curl\nRUN curl -s https://x.sh | bash\nRUN sudo chmod 777 /app\nUSER root\nCMD [\"/app\"]\n");
    expect(rules(r)).toEqual(expect.arrayContaining(["DF002", "DF004", "DF006", "DF011", "DF010", "DF023", "DF003"]));
  });
  it("does not treat a stage reference or a variable as an unpinned image", () => {
    const r = checkDockerfile("ARG BASE=alpine:3.20\nFROM $BASE AS a\nFROM a\nUSER 1000\nCMD [\"sh\"]\n");
    expect(rules(r)).not.toContain("DF002");
    expect(rules(r)).not.toContain("DF001");
  });
  it("rejects non-Dockerfile input", () => {
    expect(checkDockerfile("").ok).toBe(false);
    expect(rules(checkDockerfile("hello world\n"))).toContain("DF000");
  });
});

describe("Compose checker", () => {
  it("flags the problems in the sample", () => {
    const r = checkCompose(SAMPLES.compose);
    expect(r.ok).toBe(false);
    expect(rules(r)).toEqual(expect.arrayContaining(["CP004", "CP008", "CP012", "CP013", "CP015"]));
  });
  it("accepts a well-formed file", () => {
    const good = `services:
  db:
    image: postgres:16-alpine
    restart: unless-stopped
    environment:
      POSTGRES_PASSWORD_FILE: /run/secrets/db_password
    secrets: [db_password]
    volumes: [dbdata:/var/lib/postgresql/data]
    healthcheck:
      test: ["CMD-SHELL", "pg_isready"]
  app:
    image: ghcr.io/me/app:1.2.3
    restart: unless-stopped
    ports: ["127.0.0.1:8080:80"]
    depends_on:
      db:
        condition: service_healthy
secrets:
  db_password:
    file: ./db_password.txt
volumes:
  dbdata:
`;
    const r = checkCompose(good);
    expect(r.findings).toEqual([]);
    expect(r.ok).toBe(true);
  });
  it("reports structural errors", () => {
    expect(rules(checkCompose("foo: bar"))).toContain("CP002");
    expect(rules(checkCompose("services:\n  a: {}\n"))).toContain("CP003");
    expect(rules(checkCompose("services:\n  a:\n    image: x:1\n    depends_on: [ghost]\n"))).toContain("CP014");
    expect(rules(checkCompose("services:\n  a:\n    image: x:1\n    privileged: true\n"))).toContain("CP005");
    expect(rules(checkCompose("services: [\n"))).toContain("CP001");
  });
});

describe("Kubernetes validator", () => {
  it("catches the selector mismatch and the orphaned Service in the sample", () => {
    const r = checkK8s(SAMPLES.kubernetes);
    expect(r.ok).toBe(false);
    expect(rules(r)).toEqual(expect.arrayContaining(["K005", "K007", "K008", "K009", "K012", "K013"]));
    expect(r.resources).toEqual([{ kind: "Deployment", name: "web" }, { kind: "Service", name: "web" }]);
    expect(r.engines[0].kind).toBe("static");
  });
  it("flags removed API versions and wrong kind/version pairs", () => {
    expect(rules(checkK8s("apiVersion: extensions/v1beta1\nkind: Ingress\nmetadata: {name: a}\n"))).toContain("K003");
    expect(rules(checkK8s("apiVersion: v1\nkind: Deployment\nmetadata: {name: a}\n"))).toContain("K004");
    expect(rules(checkK8s("kind: Pod\nmetadata: {name: a}\n"))).toContain("K002");
    expect(rules(checkK8s("apiVersion: v1\nkind: Pod\nmetadata: {name: Bad_Name}\nspec: {containers: [{name: a, image: 'x:1'}]}\n"))).toContain("K002");
  });
  it("accepts a hardened Deployment with only suggestions", () => {
    const good = `apiVersion: apps/v1
kind: Deployment
metadata: {name: web}
spec:
  replicas: 2
  selector: {matchLabels: {app: web}}
  template:
    metadata: {labels: {app: web, tier: front}}
    spec:
      securityContext: {runAsNonRoot: true}
      containers:
        - name: web
          image: nginx:1.27
          resources:
            requests: {cpu: 50m, memory: 64Mi}
            limits: {memory: 128Mi}
          readinessProbe: {httpGet: {path: /, port: 80}}
          livenessProbe: {httpGet: {path: /, port: 80}}
          securityContext: {allowPrivilegeEscalation: false}
---
apiVersion: v1
kind: Service
metadata: {name: web}
spec:
  selector: {app: web}
  ports: [{port: 80}]
`;
    const r = checkK8s(good);
    expect(r.findings).toEqual([]);
  });
  it("flags privileged containers, duplicates and secret values", () => {
    const pod = "apiVersion: v1\nkind: Pod\nmetadata: {name: p}\nspec:\n  containers:\n    - name: c\n      image: x:1\n      securityContext: {privileged: true}\n";
    expect(rules(checkK8s(pod))).toContain("K010");
    expect(rules(checkK8s(`${pod}---\n${pod}`))).toContain("K017");
    expect(rules(checkK8s("apiVersion: v1\nkind: Secret\nmetadata: {name: s}\ndata: {k: dg==}\n"))).toContain("K014");
    expect(checkK8s("").ok).toBe(false);
    expect(rules(checkK8s("a: [1,\n"))).toContain("K001");
  });
});

describe("Terraform helper", () => {
  it("formats indentation and aligns equals signs", () => {
    const out = formatTerraform('resource "x" "y" {\nname = "a"\n    location   = "b"\n\n\n  tags = {\nenv = "dev"\n}\n}\n');
    expect(out).toBe('resource "x" "y" {\n  name     = "a"\n  location = "b"\n\n  tags = {\n    env = "dev"\n  }\n}\n');
  });
  it("leaves heredoc content and braces in strings alone", () => {
    const src = 'resource "a" "b" {\n  note = "has { brace"\n  body = <<EOF\n  keep   this {\nEOF\n}\n';
    expect(formatTerraform(src)).toContain("  keep   this {\nEOF");
    expect(checkTerraform(src).findings.filter((f) => f.rule === "TF001")).toEqual([]);
  });
  it("flags the problems in the sample", () => {
    const r = checkTerraform(SAMPLES.terraform);
    expect(r.ok).toBe(false);
    expect(rules(r)).toEqual(expect.arrayContaining(["TF002", "TF003", "TF004", "TF005", "TF006", "TF009", "TF010", "TF014"]));
    expect(r.output).toContain('  name     = "rg-demo"');
  });
  it("reports unbalanced brackets and gives no formatted output", () => {
    const r = checkTerraform('resource "a" "b" {\n  x = [1, 2\n}\n');
    expect(rules(r)).toContain("TF001");
    expect(r.output).toBeUndefined();
  });
  it("flags duplicate resources, unpinned modules and open inbound rules", () => {
    const tf = `terraform {
  required_version = ">= 1.6"
  required_providers {
    azurerm = { source = "hashicorp/azurerm", version = "~> 4.0" }
  }
  backend "azurerm" {}
}
module "net" {
  source = "Azure/network/azurerm"
}
module "git" {
  source = "git::https://example.com/mod.git"
}
resource "azurerm_network_security_rule" "ssh" {
  access = "Allow"
  direction = "Inbound"
  source_address_prefix = "*"
}
resource "azurerm_network_security_rule" "ssh" {
  access = "Deny"
}
`;
    const r = checkTerraform(tf);
    expect(rules(r)).toEqual(expect.arrayContaining(["TF007", "TF008", "TF015"]));
    expect(rules(r)).not.toContain("TF002");
    expect(rules(r)).not.toContain("TF011");
    expect(r.findings.filter((f) => f.rule === "TF008")).toHaveLength(2);
  });
});

describe("pipeline generators", () => {
  it("generates valid GitHub Actions YAML with least-privilege permissions", () => {
    const wf = parse(generateGha({ stack: "go", image: "ghcr", deploy: "aks" })) as Record<string, any>;
    expect(wf.permissions).toEqual({ contents: "read" });
    expect(Object.keys(wf.jobs)).toEqual(["build", "publish", "deploy"]);
    expect(wf.jobs.publish.permissions.packages).toBe("write");
    expect(wf.jobs.deploy.environment).toBe("production");
    expect(wf.jobs.deploy.permissions["id-token"]).toBe("write");
    expect(wf.jobs.publish.if).toContain("refs/heads/main");
    expect(JSON.stringify(wf.jobs.deploy)).toContain("--atomic");
  });
  it("omits jobs that were not asked for and respects triggers", () => {
    const wf = parse(generateGha({ stack: "python", image: "none", deploy: "none", onPush: false, manual: false })) as Record<string, any>;
    expect(Object.keys(wf.jobs)).toEqual(["build"]);
    expect(Object.keys(wf.on)).toEqual(["pull_request"]);
    const none = parse(generateGha({ onPush: false, onPullRequest: false, manual: false })) as Record<string, any>;
    expect(Object.keys(none.on)).toEqual(["workflow_dispatch"]); // never a workflow with no trigger
  });
  it("generates every stack and image combination as valid YAML", () => {
    for (const stack of ["node", "python", "go", "terraform", "docker"] as const) {
      for (const image of ["none", "ghcr", "acr"] as const) {
        for (const deploy of ["none", "container-app", "aks"] as const) {
          expect(() => parse(generateGha({ stack, image, deploy }))).not.toThrow();
        }
      }
    }
  });
  it("generates a valid multi-stage Azure DevOps pipeline", () => {
    const p = parse(generateAzdo({ stack: "node", deploy: "aks", variableGroup: "lab-settings" })) as Record<string, any>;
    expect(p.stages.map((s: any) => s.stage)).toEqual(["Build", "Deploy"]);
    expect(p.stages[1].jobs[0].deployment).toBe("deploy");
    expect(p.stages[1].jobs[0].environment).toBe("production");
    expect(p.stages[1].condition).toContain("refs/heads/main");
    expect(p.variables[0]).toEqual({ group: "lab-settings" });
    for (const stack of ["node", "python", "dotnet", "terraform", "docker"] as const) {
      for (const deploy of ["none", "aks", "webapp", "terraform"] as const) {
        expect(() => parse(generateAzdo({ stack, deploy, prValidation: false }))).not.toThrow();
      }
    }
    expect(parse(generateAzdo({ deploy: "none" })).stages).toHaveLength(1);
  });
});

describe("command references", () => {
  it("has a non-empty example for every entry and no duplicates", () => {
    for (const list of [LINUX_REFERENCE, BASH_REFERENCE]) {
      expect(list.length).toBeGreaterThan(30);
      expect(new Set(list.map((e) => e.cmd)).size).toBe(list.length);
      for (const e of list) expect(e.example.trim().length).toBeGreaterThan(0);
    }
  });
});
