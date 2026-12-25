export type ToolKind = "checker" | "generator" | "converter" | "calculator" | "reference";
/** Section of the Workbench page a tool is listed in. */
export type ToolGroup = "check" | "generate" | "convert" | "troubleshoot" | "calculate" | "reference" | "career";
export type ToolMeta = {
  slug: string;
  name: string;
  summary: string;
  kind: ToolKind;
  group: ToolGroup;
  engine: string;
  /** Roadmap skills this tool helps practise: shown on those skills' pages, and here as links back. */
  skills: string[];
};

export const TOOL_GROUPS: { key: ToolGroup; label: string; blurb: string }[] = [
  { key: "check", label: "Check files", blurb: "Paste a file and get a review." },
  { key: "generate", label: "Generate", blurb: "Fill in a few fields, get a correct starting file." },
  { key: "convert", label: "Convert and decode", blurb: "Read and reshape tokens, encodings, JSON and YAML." },
  { key: "troubleshoot", label: "Troubleshoot", blurb: "Make sense of logs, schedules, times and status codes." },
  { key: "calculate", label: "Calculate", blurb: "Networks and permissions." },
  { key: "reference", label: "Reference", blurb: "Commands with working examples." },
  { key: "career", label: "Job change calculators", blurb: "Compare offers and plan your move. India, tax year 2026-27." },
];

/** Engine label for tools that run as pure functions in the window. */
const LOCAL = "Runs on this computer";

export const TOOLS: ToolMeta[] = [
  { slug: "yaml", name: "YAML formatter and validator", summary: "Validate syntax, catch duplicate keys, reformat, or convert to JSON.", kind: "checker", group: "check", engine: "Real YAML 1.2 parser", skills: ["k8s-workloads", "gha-workflow-basics", "azdo-pipelines-yaml"] },
  { slug: "dockerfile", name: "Dockerfile checker", summary: "Best-practice review: pinned bases, non-root user, cache order, secrets in layers.", kind: "checker", group: "check", engine: "Static analysis (hadolint when installed)", skills: ["docker-dockerfile", "docker-security-registries"] },
  { slug: "compose", name: "Docker Compose checker", summary: "Structure, undefined references, health checks, exposed ports and secrets.", kind: "checker", group: "check", engine: "Static analysis plus docker compose config when installed", skills: ["docker-compose", "docker-networking-storage"] },
  { slug: "kubernetes", name: "Kubernetes manifest validator", summary: "Required fields, removed API versions, selector mismatches, probes, limits and security context.", kind: "checker", group: "check", engine: "Static analysis", skills: ["k8s-workloads", "k8s-scaling-health", "k8s-rbac-security", "k8s-troubleshooting"] },
  { slug: "terraform", name: "Terraform helper", summary: "Format HCL and check version pinning, hard-coded secrets, variables and risky settings.", kind: "checker", group: "check", engine: "Static analysis (terraform fmt when installed)", skills: ["tf-core-workflow", "tf-modules", "tf-advanced-hcl"] },
  { slug: "redact", name: "Hide secrets in text", summary: "Mask keys, tokens and passwords in a log or config before you share it.", kind: "converter", group: "check", engine: LOCAL, skills: ["sec-secrets-management", "sec-devsecops-pipeline", "obs-slo-incident"] },
  { slug: "github-actions", name: "GitHub Actions generator", summary: "A CI/CD workflow with least-privilege permissions, caching, image publishing and OIDC deployment.", kind: "generator", group: "generate", engine: "Template", skills: ["gha-workflow-basics", "gha-ci-pipelines", "gha-secrets-oidc"] },
  { slug: "azure-devops", name: "Azure DevOps pipeline generator", summary: "A multi-stage YAML pipeline with build, image push and a gated deployment job.", kind: "generator", group: "generate", engine: "Template", skills: ["azdo-pipelines-yaml", "azdo-templates-variables", "azdo-release-strategies"] },
  { slug: "k8s-deployment", name: "Kubernetes Deployment generator", summary: "A Deployment and Service with requests, probes and a locked-down security context.", kind: "generator", group: "generate", engine: LOCAL, skills: ["k8s-workloads", "k8s-scaling-health", "k8s-rbac-security", "aks-cluster-basics"] },
  { slug: "k8s-ingress", name: "Kubernetes Ingress generator", summary: "Route a host name to a Service, with TLS if you want it.", kind: "generator", group: "generate", engine: LOCAL, skills: ["k8s-networking", "aks-networking", "net-load-balancing-nat"] },
  { slug: "k8s-secret", name: "Kubernetes Secret maker and reader", summary: "Turn KEY=value lines into a Secret, or read one back.", kind: "generator", group: "generate", engine: LOCAL, skills: ["k8s-config-storage", "sec-secrets-management", "aks-identity-acr"] },
  { slug: "docker-run", name: "docker run to Compose", summary: "Turn a long docker run command into a compose.yaml service.", kind: "converter", group: "generate", engine: LOCAL, skills: ["docker-compose", "docker-fundamentals", "docker-networking-storage"] },
  { slug: "cron-builder", name: "Cron schedule builder", summary: "Pick when a job should run and get the cron line, with its next runs.", kind: "generator", group: "generate", engine: LOCAL, skills: ["linux-processes-systemd", "k8s-workloads", "gha-workflow-basics", "azdo-pipelines-yaml"] },
  { slug: "jwt", name: "JWT decoder and verifier", summary: "Read a token's claims and expiry, and check an HS256 signature.", kind: "converter", group: "convert", engine: LOCAL, skills: ["gha-secrets-oidc", "az-identity-governance", "sec-iam-least-privilege", "aks-identity-acr"] },
  { slug: "base64", name: "Base64 encode and decode", summary: "Convert text to Base64 and back, including URL-safe Base64.", kind: "converter", group: "convert", engine: LOCAL, skills: ["k8s-config-storage", "sec-secrets-management", "bash-scripting"] },
  { slug: "certificate", name: "Certificate reader", summary: "See who a TLS certificate is for, the names it covers and when it expires.", kind: "converter", group: "convert", engine: LOCAL, skills: ["net-http-tls", "k8s-networking", "aks-networking"] },
  { slug: "json-yaml", name: "JSON and YAML converter", summary: "Turn JSON into YAML and back, keeping long numbers exact.", kind: "converter", group: "convert", engine: LOCAL, skills: ["k8s-config-storage", "az-cli-arm-bicep", "gha-workflow-basics", "bash-text-processing"] },
  { slug: "json-path", name: "Pick from JSON", summary: "Get one part of kubectl, az or API JSON output with a path such as items[*].metadata.name.", kind: "converter", group: "convert", engine: LOCAL, skills: ["bash-text-processing", "az-cli-arm-bicep", "k8s-troubleshooting"] },
  { slug: "json-diff", name: "Compare JSON", summary: "See which values were added, removed or changed between two JSON documents.", kind: "converter", group: "convert", engine: LOCAL, skills: ["k8s-troubleshooting", "tf-state", "bash-text-processing"] },
  { slug: "regex", name: "Regex tester", summary: "Try a pattern on log lines and list every match and group.", kind: "converter", group: "troubleshoot", engine: LOCAL, skills: ["bash-text-processing", "linux-troubleshooting", "python-automation"] },
  { slug: "access-log", name: "Access log summary", summary: "Count status codes, top pages and top clients in an Nginx or Apache log.", kind: "converter", group: "troubleshoot", engine: LOCAL, skills: ["obs-fundamentals", "linux-troubleshooting", "obs-slo-incident"] },
  { slug: "cron", name: "Cron schedule explainer", summary: "Read a cron line in plain words and see when it runs next.", kind: "converter", group: "troubleshoot", engine: LOCAL, skills: ["linux-processes-systemd", "k8s-workloads", "gha-workflow-basics", "azdo-pipelines-yaml"] },
  { slug: "timestamp", name: "Timestamp converter", summary: "Switch between Unix time and dates in UTC and your own time.", kind: "converter", group: "troubleshoot", engine: LOCAL, skills: ["obs-fundamentals", "linux-troubleshooting"] },
  { slug: "http-status", name: "HTTP status codes", summary: "What a response code means, and where to look for a 502, 503 or 504.", kind: "reference", group: "troubleshoot", engine: "Reference", skills: ["net-http-tls", "obs-fundamentals", "k8s-troubleshooting", "linux-troubleshooting"] },
  { slug: "cidr", name: "CIDR and subnet calculator", summary: "Ranges, usable hosts with Azure and AWS reservations, subnet splitting and overlap detection.", kind: "calculator", group: "calculate", engine: "Exact arithmetic", skills: ["net-subnetting-cidr", "az-networking", "aws-compute-network", "aks-networking"] },
  { slug: "chmod", name: "Chmod calculator", summary: "Switch between 755 and rwxr-xr-x, including setuid, setgid and the sticky bit.", kind: "calculator", group: "calculate", engine: LOCAL, skills: ["linux-filesystem-permissions", "linux-ssh-packages"] },
  { slug: "linux", name: "Linux command reference", summary: "The commands a cloud engineer is expected to know, with a working example of each.", kind: "reference", group: "reference", engine: "Reference", skills: ["linux-filesystem-permissions", "linux-processes-systemd", "linux-storage", "linux-networking-tools", "linux-troubleshooting"] },
  { slug: "bash", name: "Bash reference", summary: "Script building blocks: safe headers, quoting, tests, loops, text processing.", kind: "reference", group: "reference", engine: "Reference", skills: ["bash-scripting", "bash-text-processing"] },
  { slug: "tax-regime", name: "Old or new tax regime", summary: "Which income tax regime costs you less on an offer, and by how much.", kind: "calculator", group: "career", engine: LOCAL, skills: [] },
  { slug: "epf", name: "EPF balance", summary: "What your provident fund grows to, with PF on full basic or on the ₹25,000 limit.", kind: "calculator", group: "career", engine: LOCAL, skills: [] },
  { slug: "gratuity", name: "Gratuity", summary: "The lump sum you are owed when you leave a job.", kind: "calculator", group: "career", engine: LOCAL, skills: [] },
  { slug: "notice-period", name: "Last working day", summary: "Your last day after a notice period, and the earliest you can join.", kind: "calculator", group: "career", engine: LOCAL, skills: [] },
];

/** Tools to suggest next to one: those sharing the most skills first, then others from the same section. */
export function relatedTools(slug: string, limit = 6): ToolMeta[] {
  const me = TOOLS.find((t) => t.slug === slug);
  if (!me) return [];
  return TOOLS.filter((t) => t.slug !== slug)
    .map((t, i) => ({ t, i, shared: t.skills.filter((s) => me.skills.includes(s)).length, sameGroup: t.group === me.group ? 1 : 0 }))
    .filter((x) => x.shared > 0 || x.sameGroup)
    .sort((a, b) => b.shared - a.shared || b.sameGroup - a.sameGroup || a.i - b.i)
    .slice(0, limit)
    .map((x) => x.t);
}

/** Tools that help practise a skill, in catalogue order. */
export function toolsForSkill(skillSlug: string): ToolMeta[] {
  return TOOLS.filter((t) => t.skills.includes(skillSlug));
}

export const SAMPLES: Record<string, string> = {
  yaml: `service:
  name: web
  replicas: 3
  ports: [80, 443]
  env:
    LOG_LEVEL: info
    LOG_LEVEL: debug
`,
  dockerfile: `FROM node:latest
WORKDIR app
COPY . .
RUN npm install
ENV API_KEY=abc123secret
EXPOSE 3000
CMD npm start
`,
  compose: `version: "3.8"
services:
  web:
    image: nginx
    ports:
      - "8080:80"
    depends_on:
      - db
  db:
    image: postgres:16
    environment:
      POSTGRES_PASSWORD: example
    ports:
      - "5432:5432"
    volumes:
      - dbdata:/var/lib/postgresql/data
`,
  kubernetes: `apiVersion: apps/v1
kind: Deployment
metadata:
  name: web
spec:
  replicas: 1
  selector:
    matchLabels:
      app: web
  template:
    metadata:
      labels:
        app: website
    spec:
      containers:
        - name: nginx
          image: nginx
---
apiVersion: v1
kind: Service
metadata:
  name: web
spec:
  selector:
    app: web
  ports:
    - port: 80
`,
  terraform: `provider "azurerm" {
features {}
}

variable "admin_password" {
  default = "P@ssw0rd123!"
}

resource "azurerm_resource_group" "main" {
name = "rg-demo"
  location   = "centralindia"
}

resource "azurerm_storage_account" "data" {
  name = "stdemo001"
  resource_group_name = azurerm_resource_group.main.name
  location = "\${azurerm_resource_group.main.location}"
  account_tier = "Standard"
  account_replication_type = "LRS"
  min_tls_version = "TLS1_0"
}
`,
};
