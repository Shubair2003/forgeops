import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/primitives";
import { StarButton, TrackToolVisit } from "@/components/workbench-home";
import { Checker, CidrCalculator, Generator, Reference } from "@/components/workbench";
import { AZDO_DEFAULTS, generateAzdo } from "@/lib/workbench/azdo";
import { SAMPLES, TOOLS } from "@/lib/workbench/catalog";
import { generateGha, GHA_DEFAULTS } from "@/lib/workbench/gha";
import { BASH_REFERENCE, LINUX_REFERENCE } from "@/lib/workbench/reference";

export async function generateMetadata({ params }: { params: Promise<{ tool: string }> }) {
  const slug = (await params).tool;
  return { title: TOOLS.find((t) => t.slug === slug)?.name ?? "Workbench" };
}

export default async function ToolPage({ params }: { params: Promise<{ tool: string }> }) {
  const slug = (await params).tool;
  const tool = TOOLS.find((t) => t.slug === slug);
  if (!tool) notFound();
  return (
    <>
      <PageHeader crumbs={[{ label: "Command Centre", href: "/" }, { label: "Workbench", href: "/workbench" }, { label: tool.name }]} title={tool.name} description={tool.summary} context={tool.engine} actions={<StarButton slug={tool.slug} />} />
      <TrackToolVisit slug={tool.slug} />
      {slug === "yaml" ? <Checker tool="yaml" sample={SAMPLES.yaml} label="YAML" options="yaml" outputLabel="Formatted output" /> : null}
      {slug === "dockerfile" ? <Checker tool="dockerfile" sample={SAMPLES.dockerfile} label="Dockerfile" /> : null}
      {slug === "compose" ? <Checker tool="compose" sample={SAMPLES.compose} label="compose.yaml" /> : null}
      {slug === "kubernetes" ? <Checker tool="kubernetes" sample={SAMPLES.kubernetes} label="Kubernetes manifests" /> : null}
      {slug === "terraform" ? <Checker tool="terraform" sample={SAMPLES.terraform} label="Terraform (HCL)" outputLabel="Formatted" /> : null}
      {slug === "cidr" ? <CidrCalculator /> : null}
      {slug === "linux" ? <Reference entries={LINUX_REFERENCE} /> : null}
      {slug === "bash" ? <Reference entries={BASH_REFERENCE} /> : null}
      {slug === "github-actions" ? (
        <Generator
          tool="github-actions"
          filename=".github/workflows/ci.yml"
          defaults={{ ...GHA_DEFAULTS }}
          initial={generateGha()}
          fields={[
            { key: "name", label: "Workflow name", type: "text" },
            { key: "stack", label: "Stack", type: "select", options: [["node", "Node.js"], ["python", "Python"], ["go", "Go"], ["terraform", "Terraform"], ["docker", "Docker only"]] },
            { key: "defaultBranch", label: "Default branch", type: "text" },
            { key: "onPush", label: "Run on push to the default branch", type: "checkbox" },
            { key: "onPullRequest", label: "Run on pull requests", type: "checkbox" },
            { key: "manual", label: "Allow manual runs", type: "checkbox" },
            { key: "lint", label: "Lint", type: "checkbox" },
            { key: "test", label: "Run tests", type: "checkbox" },
            { key: "image", label: "Container image", type: "select", options: [["none", "Do not publish"], ["ghcr", "GitHub Container Registry"], ["acr", "Azure Container Registry (OIDC)"]] },
            { key: "deploy", label: "Deploy to", type: "select", options: [["none", "No deployment"], ["container-app", "Azure Container Apps"], ["aks", "AKS with Helm"]] },
            { key: "approval", label: "Gate deployment on the production environment", type: "checkbox" },
          ]}
        />
      ) : null}
      {slug === "azure-devops" ? (
        <Generator
          tool="azure-devops"
          filename="azure-pipelines.yml"
          defaults={{ ...AZDO_DEFAULTS }}
          initial={generateAzdo()}
          fields={[
            { key: "stack", label: "Stack", type: "select", options: [["node", "Node.js"], ["python", "Python"], ["dotnet", ".NET"], ["terraform", "Terraform"], ["docker", "Docker only"]] },
            { key: "defaultBranch", label: "Default branch", type: "text" },
            { key: "prValidation", label: "Validate pull requests", type: "checkbox" },
            { key: "test", label: "Run tests", type: "checkbox" },
            { key: "dockerPush", label: "Build and push an image to ACR", type: "checkbox" },
            { key: "registryConnection", label: "Registry service connection", type: "text" },
            { key: "azureConnection", label: "Azure service connection", type: "text" },
            { key: "deploy", label: "Deploy with", type: "select", options: [["none", "No deployment"], ["aks", "Helm to AKS"], ["webapp", "App Service container"], ["terraform", "Terraform apply"]] },
            { key: "environment", label: "Environment", type: "text", hint: "approvals live here" },
            { key: "variableGroup", label: "Variable group", type: "text", hint: "optional" },
          ]}
        />
      ) : null}
    </>
  );
}
