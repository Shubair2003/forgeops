export type ToolMeta = { slug: string; name: string; summary: string; kind: "checker" | "generator" | "calculator" | "reference"; engine: string };

export const TOOLS: ToolMeta[] = [
  { slug: "yaml", name: "YAML formatter and validator", summary: "Validate syntax, catch duplicate keys, reformat, or convert to JSON.", kind: "checker", engine: "Real YAML 1.2 parser" },
  { slug: "dockerfile", name: "Dockerfile checker", summary: "Best-practice review: pinned bases, non-root user, cache order, secrets in layers.", kind: "checker", engine: "Static analysis (hadolint when installed)" },
  { slug: "compose", name: "Docker Compose checker", summary: "Structure, undefined references, health checks, exposed ports and secrets.", kind: "checker", engine: "Static analysis plus docker compose config when installed" },
  { slug: "kubernetes", name: "Kubernetes manifest validator", summary: "Required fields, removed API versions, selector mismatches, probes, limits and security context.", kind: "checker", engine: "Static analysis" },
  { slug: "terraform", name: "Terraform helper", summary: "Format HCL and check version pinning, hard-coded secrets, variables and risky settings.", kind: "checker", engine: "Static analysis (terraform fmt when installed)" },
  { slug: "github-actions", name: "GitHub Actions generator", summary: "A CI/CD workflow with least-privilege permissions, caching, image publishing and OIDC deployment.", kind: "generator", engine: "Template" },
  { slug: "azure-devops", name: "Azure DevOps pipeline generator", summary: "A multi-stage YAML pipeline with build, image push and a gated deployment job.", kind: "generator", engine: "Template" },
  { slug: "cidr", name: "CIDR and subnet calculator", summary: "Ranges, usable hosts with Azure and AWS reservations, subnet splitting and overlap detection.", kind: "calculator", engine: "Exact arithmetic" },
  { slug: "linux", name: "Linux command reference", summary: "The commands a cloud engineer is expected to know, with a working example of each.", kind: "reference", engine: "Reference" },
  { slug: "bash", name: "Bash reference", summary: "Script building blocks: safe headers, quoting, tests, loops, text processing.", kind: "reference", engine: "Reference" },
];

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
