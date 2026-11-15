import type { RequirementSection } from "@/db/schema";

export type SeedRequirement = {
  key: string;
  section: RequirementSection;
  text: string;
  weight?: number;
  /** When true the row only counts toward the quality score once evidence is attached. */
  ev?: boolean;
  autoKey?: "repo_url" | "all_milestones";
  /** Resume phrasing. Square brackets mark numbers the user must measure and fill in. */
  bullet?: string;
  tags?: string[];
};
export type SeedMilestone = { key: string; title: string; description: string; labs?: string[] };
export type SeedTask = { key: string; milestone: string; title: string; details: string; dependsOn?: string[]; priority?: number };
export type SeedProject = {
  slug: string;
  title: string;
  kind: "flagship" | "suggested";
  summary: string;
  whyItMatters: string;
  stack: string[];
  architecture: string;
  implementation: string;
  requirements: SeedRequirement[];
  milestones: SeedMilestone[];
  tasks: SeedTask[];
};

const REPO: SeedRequirement = { key: "repo", section: "requirement", text: "Public repository linked on this project", weight: 1, autoKey: "repo_url" };
const ALL_MILESTONES: SeedRequirement = { key: "milestones", section: "rubric", text: "Every milestone is marked done", weight: 1, autoKey: "all_milestones" };

export const PROJECTS: SeedProject[] = [
  /* ====================================================================== */
  {
    slug: "azure-terraform-platform",
    title: "Azure Infrastructure Automation with Terraform",
    kind: "flagship",
    summary:
      "A modular Terraform codebase that provisions a hub-and-spoke Azure environment for dev and prod, with remote state, security scanning and a plan-on-pull-request, apply-on-approval pipeline.",
    whyItMatters:
      "Terraform appears by name in most DevOps job descriptions. This project lets you answer state, module and pipeline questions from experience, and gives interviewers a repository to read.",
    stack: ["Terraform", "Azure", "GitHub Actions", "OIDC", "tflint", "Checkov", "Key Vault"],
    architecture: `## Overview
Two environments (dev, prod) are built from the same modules. Each has its own state file in a shared, locked-down storage account. Changes reach Azure only through the pipeline.

\`\`\`mermaid
flowchart LR
  dev[Engineer] -->|pull request| gh[GitHub]
  gh -->|fmt, validate, tflint, scan, plan| pr[Plan posted on PR]
  gh -->|merge + approval| apply[terraform apply]
  apply -->|OIDC| az[(Azure)]
  apply --> state[(State: Azure Storage, blob-lease lock)]
  subgraph az_env[Per environment]
    hub[Hub VNet] --- spoke[Spoke VNet]
    spoke --> web[web subnet + NSG]
    spoke --> app[app subnet + NSG]
    spoke --> data[data subnet + NSG]
    kv[Key Vault]
  end
  az --> az_env
\`\`\`

## Components
- **modules/network**: VNet, subnets (for_each over a map), NSGs and associations.
- **modules/compute**: a Linux VM or scale set with cloud-init, no public IP.
- **modules/keyvault**: Key Vault with RBAC authorisation and a private endpoint (optional).
- **envs/dev, envs/prod**: root modules that pin providers, configure the backend and pass inputs.
- **.github/workflows**: \`plan.yml\` on pull requests, \`apply.yml\` on main behind an environment approval.

## Decisions to make and write down
- Workspaces vs a directory per environment (and why).
- One state file per environment vs per component.
- How module versions are pinned.
- Which identity the pipeline uses and at what scope.`,
    implementation: `Build it in the order of the milestones. Develop each module against dev only; prod is planned but need not stay deployed.

Keep cost near zero: VNets, NSGs, resource groups, role assignments and policy are free. Use the smallest VM size, and destroy compute when you are not actively testing. Key Vault and storage cost very little at this scale.

Commit small. Every pull request should show a plan. The pull-request history is part of the portfolio.`,
    requirements: [
      { key: "r1", section: "requirement", text: "Remote state in Azure Storage with locking, blob versioning and Entra ID authentication (no storage keys)", weight: 3, ev: true, tags: ["terraform", "azure"], bullet: "Configured Terraform remote state in Azure Storage with blob-lease locking, versioning and Entra ID authentication, removing storage account keys from the workflow" },
      { key: "r2", section: "requirement", text: "Reusable modules for network, compute and Key Vault with typed, validated variables and documented outputs", weight: 3, ev: true, tags: ["terraform"], bullet: "Built reusable Terraform modules for networking, compute and Key Vault with validated inputs, consumed by separate dev and prod environments" },
      { key: "r3", section: "requirement", text: "Dev and prod built from the same modules with separate state", weight: 2, ev: true, tags: ["terraform"] },
      { key: "r4", section: "requirement", text: "Hub-and-spoke network with NSGs on every subnet and no public IPs on workloads", weight: 2, ev: true, tags: ["azure", "networking"], bullet: "Provisioned a hub-and-spoke Azure network with subnet-level NSGs and no public IPs on workloads, entirely through Terraform" },
      { key: "r5", section: "requirement", text: "Secrets live in Key Vault; none in code, tfvars or plain outputs", weight: 2, tags: ["security", "azure"] },
      { key: "r6", section: "requirement", text: "Naming convention and mandatory tags applied through locals or a policy", weight: 1, tags: ["azure"] },
      { key: "r7", section: "requirement", text: "Pull-request pipeline: fmt, validate, tflint and plan, with the plan visible on the PR", weight: 3, ev: true, tags: ["cicd", "terraform", "github-actions"], bullet: "Implemented a pull-request pipeline running terraform fmt, validate, tflint and plan, publishing the plan for review before merge" },
      { key: "r8", section: "requirement", text: "Apply from main after manual approval, authenticating with OIDC (no stored cloud credentials)", weight: 3, ev: true, tags: ["cicd", "security", "github-actions"], bullet: "Automated Terraform apply from GitHub Actions using OIDC federation and environment approvals, with no long-lived cloud credentials" },
      REPO,
      { key: "t1", section: "testing", text: "terraform validate and tflint pass in CI", weight: 1, ev: true },
      { key: "t2", section: "testing", text: "A plan immediately after apply shows no changes", weight: 2, ev: true },
      { key: "t3", section: "testing", text: "Full destroy and re-create succeeds from a clean clone", weight: 2, ev: true },
      { key: "t4", section: "testing", text: "At least one module has `terraform test` cases or equivalent input-validation tests", weight: 1 },
      { key: "s1", section: "security", text: "IaC scan (Checkov or Trivy) runs in CI; high-severity findings are fixed or justified in writing", weight: 2, ev: true, tags: ["security", "cicd"], bullet: "Added infrastructure-as-code security scanning to the pipeline and resolved or documented every high-severity finding" },
      { key: "s2", section: "security", text: "Pipeline identity is scoped to its resource groups, not the whole subscription", weight: 2 },
      { key: "s3", section: "security", text: "State storage has public access disabled, TLS 1.2 minimum and versioning enabled", weight: 1 },
      { key: "s4", section: "security", text: "Secret scan of the full git history is clean (gitleaks or similar)", weight: 1, ev: true },
      { key: "d1", section: "documentation", text: "README: purpose, architecture diagram, prerequisites, quick start", weight: 2 },
      { key: "d2", section: "documentation", text: "Architecture document recording decisions and trade-offs", weight: 1 },
      { key: "d3", section: "documentation", text: "Cost estimate and teardown instructions", weight: 1 },
      { key: "d4", section: "documentation", text: "Module input and output reference (terraform-docs)", weight: 1 },
      { key: "c1", section: "rubric", text: "Someone else can go from clone to a deployed dev environment using only the README", weight: 2, ev: true },
      ALL_MILESTONES,
      { key: "c3", section: "rubric", text: "You can draw the architecture and defend three design decisions in five minutes (record yourself or do it in a mock interview)", weight: 1 },
    ],
    milestones: [
      { key: "m1", title: "Foundations: repository, backend, provider pinning", description: "A repository with a working remote backend and a trivial resource applied through it.", labs: ["tf-local-workflow", "tf-azure-remote-state"] },
      { key: "m2", title: "Network module and environments", description: "Hub-and-spoke network deployed to dev from a module; prod plans cleanly.", labs: ["net-address-plan", "tf-module-environments", "az-hub-spoke"] },
      { key: "m3", title: "Compute and Key Vault modules", description: "A private VM reads a secret from Key Vault using a managed identity.", labs: ["az-rbac-policy"] },
      { key: "m4", title: "Pull-request pipeline", description: "Every PR runs fmt, validate, tflint, scan and plan.", labs: ["git-pr-workflow"] },
      { key: "m5", title: "Gated apply with OIDC", description: "Merges to main apply after approval with no stored credentials.", labs: ["gha-oidc-azure"] },
      { key: "m6", title: "Hardening and documentation", description: "Scans clean, destroy/re-create proven, README and architecture document complete." },
    ],
    tasks: [
      { key: "k1", milestone: "m1", title: "Create the repository structure", details: "Create `modules/`, `envs/dev`, `envs/prod`, `.github/workflows`. Add a `.gitignore` for `.terraform/`, `*.tfstate*` and `*.tfvars` holding secrets. Commit `.terraform.lock.hcl`.", priority: 1 },
      { key: "k2", milestone: "m1", title: "Bootstrap the state backend", details: "Create the storage account with the CLI or a separate `bootstrap/` configuration: public access off, TLS 1.2, versioning on. Grant yourself Storage Blob Data Contributor. Record the commands in the README.", dependsOn: ["k1"], priority: 1 },
      { key: "k3", milestone: "m1", title: "Configure the backend and pin versions", details: "Add an `azurerm` backend with `use_azuread_auth = true` and a distinct `key` per environment. Pin `required_version` and provider versions with `~>`.", dependsOn: ["k2"] },
      { key: "k4", milestone: "m2", title: "Write the network module", details: "Inputs: name, location, address_space, subnets (map), tags. Create subnets and NSGs with `for_each`. Add `validation` blocks. Output subnet IDs as a map.", dependsOn: ["k3"], priority: 1 },
      { key: "k5", milestone: "m2", title: "Deploy dev and plan prod", details: "Call the module from both environments with ranges from your address plan. Apply dev. Confirm prod plans without errors.", dependsOn: ["k4"] },
      { key: "k6", milestone: "m2", title: "Add hub VNet and peering", details: "Create the hub and two-way peering. Decide whether the hub lives in its own root module and write the reason in the architecture document.", dependsOn: ["k5"] },
      { key: "k7", milestone: "m3", title: "Write the Key Vault module", details: "Use RBAC authorisation rather than access policies. Enable purge protection for prod only via a variable. Output the vault URI.", dependsOn: ["k5"] },
      { key: "k8", milestone: "m3", title: "Write the compute module", details: "Linux VM with no public IP, a system-assigned identity and cloud-init. Grant the identity Key Vault Secrets User. Prove it can read a secret with `az vm run-command`.", dependsOn: ["k7"] },
      { key: "k9", milestone: "m4", title: "Create the plan workflow", details: "Use the Workbench GitHub Actions generator (Terraform stack) as a starting point. Run fmt -check, validate, tflint and plan on pull requests. Post the plan as a PR comment or job summary.", dependsOn: ["k5"], priority: 1 },
      { key: "k10", milestone: "m4", title: "Add IaC scanning", details: "Add Checkov or `trivy config`. Fail on HIGH and above. Fix findings, or suppress with an inline justification.", dependsOn: ["k9"] },
      { key: "k11", milestone: "m5", title: "Set up OIDC and the apply workflow", details: "Create an app registration with a federated credential for the `production` environment. Scope its role to the project's resource groups. The apply job uses the saved plan and an environment with a required reviewer.", dependsOn: ["k9"], priority: 1 },
      { key: "k12", milestone: "m6", title: "Prove destroy and re-create", details: "Destroy dev, then apply from a clean clone. Record the run links as evidence. Check that a second plan shows no changes.", dependsOn: ["k8", "k11"] },
      { key: "k13", milestone: "m6", title: "Write the documentation", details: "Generate the README and architecture templates from this page, then replace every TODO with what you actually built. Add terraform-docs output and a cost and teardown section.", dependsOn: ["k12"] },
    ],
  },

  /* ====================================================================== */
  {
    slug: "cicd-container-pipeline",
    title: "Automated CI/CD Pipeline with Docker and GitHub Actions",
    kind: "flagship",
    summary:
      "A small web service with a production-grade delivery pipeline: lint, test, scan, build, push, deploy to staging automatically and to production after approval, with a rehearsed rollback.",
    whyItMatters:
      "“Walk me through your pipeline” is the most common DevOps interview question. This project is the answer, and the Azure DevOps variant covers enterprise and GCC interviews.",
    stack: ["Docker", "GitHub Actions", "Azure DevOps", "GHCR or ACR", "Trivy", "Azure Container Apps", "OIDC"],
    architecture: `## Overview
One repository holds the application, its Dockerfile and its pipeline. An image is built once per commit, tagged with the commit SHA and promoted unchanged from staging to production.

\`\`\`mermaid
flowchart LR
  pr[Pull request] --> ci[Lint + unit tests + build]
  ci --> scan[Image scan gate]
  main[Merge to main] --> build[Build once, tag with SHA]
  build --> reg[(Registry)]
  reg --> stg[Deploy to staging]
  stg --> smoke[Smoke test /health]
  smoke --> gate{Manual approval}
  gate --> prod[Deploy same image to production]
  prod -.->|failure| rb[Rollback to previous SHA]
\`\`\`

## Components
- **app/**: a small HTTP service with a \`/health\` endpoint and unit tests.
- **Dockerfile**: multi-stage, non-root, pinned base image.
- **.github/workflows/ci.yml**: pull-request checks.
- **.github/workflows/release.yml**: build, scan, push, deploy, promote.
- **Staging and production**: two Azure Container Apps (or App Service slots) in separate resource groups.

## Decisions to make and write down
- Why build once and promote, rather than rebuild per environment.
- Branching strategy and how releases are identified.
- Where the approval sits and who can give it.
- How a rollback is performed and how long it takes.`,
    implementation: `Start with the smallest possible application; the pipeline is the product. Use any language you can test in. Get a green pipeline on day one, then add one capability per pull request.

Container Apps has a free monthly grant and scales to zero, which keeps this project close to free. Delete or scale down when idle.

The optional final milestone ports the pipeline to Azure DevOps. Do it: many Indian enterprises and GCCs run Azure DevOps and will ask about it directly.`,
    requirements: [
      { key: "r1", section: "requirement", text: "Application has unit tests and a /health endpoint", weight: 1, ev: true },
      { key: "r2", section: "requirement", text: "Multi-stage Dockerfile, non-root user, pinned base image; before and after image sizes recorded", weight: 2, ev: true, tags: ["docker"], bullet: "Containerised the service with a multi-stage, non-root Dockerfile, cutting image size from [before] to [after]" },
      { key: "r3", section: "requirement", text: "Pull requests run lint, tests and a build; merging is blocked when any fail", weight: 3, ev: true, tags: ["cicd", "github-actions"], bullet: "Built a pull-request pipeline in GitHub Actions running lint, unit tests and container builds, with merges blocked on failure through branch protection" },
      { key: "r4", section: "requirement", text: "Image is built once, tagged with the commit SHA and pushed to a registry on main", weight: 2, ev: true, tags: ["docker", "cicd"] },
      { key: "r5", section: "requirement", text: "Vulnerability scan gate fails the pipeline on critical findings", weight: 2, ev: true, tags: ["security", "docker"], bullet: "Added a container vulnerability gate (Trivy) that fails the build on fixable critical findings" },
      { key: "r6", section: "requirement", text: "Automatic deployment to staging; production requires manual approval and receives the same image", weight: 3, ev: true, tags: ["cicd", "azure"], bullet: "Automated deployment to staging with a smoke test, and promotion of the same image to production behind a manual approval" },
      { key: "r7", section: "requirement", text: "Rollback procedure exists and has been rehearsed, with the time taken recorded", weight: 2, ev: true, tags: ["cicd"], bullet: "Designed and rehearsed a rollback procedure, restoring the previous release in [measured time]" },
      { key: "r8", section: "requirement", text: "Pipeline duration measured before and after adding caching", weight: 1, ev: true, tags: ["cicd"], bullet: "Reduced pipeline run time from [before] to [after] using dependency and layer caching" },
      REPO,
      { key: "t1", section: "testing", text: "Unit tests run in CI and a failing test demonstrably blocks a merge", weight: 2, ev: true },
      { key: "t2", section: "testing", text: "Smoke test after each deployment checks /health and fails the pipeline on a bad response", weight: 2, ev: true },
      { key: "t3", section: "testing", text: "A deliberately broken release is caught before production", weight: 1, ev: true },
      { key: "s1", section: "security", text: "Cloud login uses OIDC; no cloud credentials stored as secrets", weight: 2, ev: true, tags: ["security", "cicd"] },
      { key: "s2", section: "security", text: "Workflows declare least-privilege `permissions`", weight: 1 },
      { key: "s3", section: "security", text: "Third-party actions are pinned to a commit SHA", weight: 1 },
      { key: "s4", section: "security", text: "Dependency updates and secret scanning are enabled on the repository", weight: 1 },
      { key: "d1", section: "documentation", text: "README with pipeline diagram, how to run locally and how to release", weight: 2 },
      { key: "d2", section: "documentation", text: "Runbook: deploy, roll back, and what to check when a stage fails", weight: 1 },
      { key: "d3", section: "documentation", text: "Decision record for build-once-promote and the branching strategy", weight: 1 },
      { key: "c1", section: "rubric", text: "A merged change reaches staging with no manual step", weight: 2, ev: true },
      ALL_MILESTONES,
      { key: "c3", section: "rubric", text: "You can explain every line of the workflow file without notes", weight: 1 },
    ],
    milestones: [
      { key: "m1", title: "Application and Dockerfile", description: "A tested service in a small, non-root image.", labs: ["docker-multistage"] },
      { key: "m2", title: "CI on pull requests", description: "Checks run on every PR and protect main.", labs: ["git-pr-workflow", "gha-ci-docker"] },
      { key: "m3", title: "Security gates", description: "Image scanning, pinned actions, least-privilege permissions.", labs: ["docker-image-scan"] },
      { key: "m4", title: "Deploy to staging and production", description: "OIDC login, automatic staging, approved production.", labs: ["gha-oidc-azure"] },
      { key: "m5", title: "Rollback and documentation", description: "Rehearsed rollback, runbook and README." },
      { key: "m6", title: "Port the pipeline to Azure DevOps", description: "The same stages as a multi-stage YAML pipeline with templates and environment approvals.", labs: ["azdo-multistage"] },
    ],
    tasks: [
      { key: "k1", milestone: "m1", title: "Write the service and tests", details: "Two endpoints are enough: `/` and `/health`. Add unit tests and a linter. Keep it boring.", priority: 1 },
      { key: "k2", milestone: "m1", title: "Write the Dockerfile", details: "Multi-stage, pinned base, non-root user, `.dockerignore`. Run it through the Workbench Dockerfile checker and record image size before and after.", dependsOn: ["k1"] },
      { key: "k3", milestone: "m2", title: "Create the CI workflow", details: "Generate a starting point in the Workbench. Jobs: lint, test, build. Add dependency caching. Record run time.", dependsOn: ["k2"], priority: 1 },
      { key: "k4", milestone: "m2", title: "Protect main", details: "Ruleset: require a pull request and the CI status check. Capture a screenshot of a blocked merge.", dependsOn: ["k3"] },
      { key: "k5", milestone: "m3", title: "Add the scan gate", details: "Trivy with `--exit-code 1 --severity CRITICAL --ignore-unfixed`. Upload results as an artifact or SARIF.", dependsOn: ["k3"] },
      { key: "k6", milestone: "m3", title: "Harden the workflows", details: "Top-level `permissions: contents: read`, widen per job only where needed. Pin third-party actions to SHAs. Enable Dependabot and secret scanning.", dependsOn: ["k3"] },
      { key: "k7", milestone: "m4", title: "Create staging and production targets", details: "Two Container Apps in separate resource groups, created with the CLI, Bicep or Terraform. Record the commands.", dependsOn: ["k2"] },
      { key: "k8", milestone: "m4", title: "Deploy with OIDC", details: "Federated credentials for `staging` and `production` environments, each scoped to its own resource group. Deploy the SHA-tagged image, then smoke test /health.", dependsOn: ["k5", "k7"], priority: 1 },
      { key: "k9", milestone: "m4", title: "Add the production approval", details: "Required reviewer on the production environment. Production deploys the image that passed staging, never a rebuild.", dependsOn: ["k8"] },
      { key: "k10", milestone: "m5", title: "Rehearse a rollback", details: "Ship a release with a broken /health, watch the smoke test fail, then redeploy the previous SHA. Time it. Write the steps into the runbook.", dependsOn: ["k9"] },
      { key: "k11", milestone: "m5", title: "Write the documentation", details: "Generate the README template here and fill in the measured numbers. Add the runbook and decision record.", dependsOn: ["k10"] },
      { key: "k12", milestone: "m6", title: "Build the Azure DevOps version", details: "Use the Workbench Azure DevOps generator. Stages: build, test, deploy staging, deploy production. Use a template for shared steps, a variable group, a service connection with workload identity federation and an environment approval.", dependsOn: ["k9"], priority: 3 },
    ],
  },

  /* ====================================================================== */
  {
    slug: "aks-production-platform",
    title: "Production-style Kubernetes Deployment on AKS with Helm and Monitoring",
    kind: "flagship",
    summary:
      "An application running on AKS the way a careful team would run it: provisioned by Terraform, packaged with Helm, secured with workload identity and network policy, observed with Prometheus and Grafana, and proven with failure drills.",
    whyItMatters:
      "Kubernetes questions decide most DevOps interviews at the 10+ LPA level. A cluster you built, broke and fixed yourself gives you real answers to troubleshooting questions.",
    stack: ["AKS", "Terraform", "Helm", "ACR", "Workload identity", "Key Vault", "Prometheus", "Grafana", "GitHub Actions", "kind"],
    architecture: `## Overview
Everything is developed on a local kind cluster first, then deployed to a small AKS cluster that exists only while you are working on it.

\`\`\`mermaid
flowchart TB
  user[User] -->|HTTPS| ing[Ingress controller + TLS]
  subgraph aks[AKS cluster]
    ing --> svc[Service]
    svc --> pods[App pods: probes, limits, HPA, PDB]
    pods -->|workload identity| kv[(Key Vault)]
    prom[Prometheus] -->|scrape| pods
    graf[Grafana] --> prom
    np[NetworkPolicy: default deny]
  end
  acr[(ACR)] -->|kubelet identity, AcrPull| aks
  tf[Terraform] --> aks
  tf --> acr
  ci[Pipeline] -->|helm upgrade --install --atomic| aks
\`\`\`

## Components
- **infra/**: Terraform for the resource group, ACR, AKS, Key Vault and identities.
- **chart/**: the Helm chart, with \`values-dev.yaml\` and \`values-prod.yaml\`.
- **monitoring/**: kube-prometheus-stack values, dashboards and alert rules.
- **.github/workflows/**: build, scan, push, \`helm lint\`, deploy.
- **docs/**: runbook and failure-drill postmortems.

## Decisions to make and write down
- Network plugin (Azure CNI Overlay vs others) and address sizing.
- Ingress controller choice and where TLS terminates.
- Self-managed Prometheus vs Azure Monitor managed Prometheus.
- How you keep the cost of the cluster under control.`,
    implementation: `The cluster is the expensive part, so do as much as possible on kind. Milestones 1 and 2 cost nothing. From milestone 3, work in focused sessions and run \`terraform destroy\` at the end of each. Because everything is code, bringing it back takes minutes.

Record every failure drill as a short postmortem. Those documents are the best interview material this project produces.`,
    requirements: [
      { key: "r1", section: "requirement", text: "AKS and ACR provisioned by Terraform; the cluster can be destroyed and re-created from code", weight: 3, ev: true, tags: ["aks", "terraform", "kubernetes"], bullet: "Provisioned AKS and Azure Container Registry with Terraform, with the full environment reproducible from code" },
      { key: "r2", section: "requirement", text: "Application packaged as a Helm chart with separate values per environment", weight: 2, ev: true, tags: ["helm", "kubernetes"], bullet: "Packaged the application as a Helm chart with per-environment values, deployed identically to local and AKS clusters" },
      { key: "r3", section: "requirement", text: "Readiness and liveness probes, resource requests and limits, a PodDisruptionBudget and an HPA are configured", weight: 2, ev: true, tags: ["kubernetes"] },
      { key: "r4", section: "requirement", text: "Application is reachable through an ingress controller over HTTPS", weight: 2, ev: true, tags: ["kubernetes", "networking"] },
      { key: "r5", section: "requirement", text: "Pods read secrets from Key Vault using workload identity; no secret values in manifests or values files", weight: 3, ev: true, tags: ["aks", "security"], bullet: "Implemented Entra workload identity so pods read Key Vault secrets without any credentials stored in the cluster" },
      { key: "r6", section: "requirement", text: "Prometheus and Grafana deployed, with a dashboard showing request rate, error rate, latency and saturation", weight: 3, ev: true, tags: ["monitoring", "kubernetes"], bullet: "Deployed Prometheus and Grafana and built a golden-signals dashboard (traffic, errors, latency, saturation) for the workload" },
      { key: "r7", section: "requirement", text: "An alert rule fires on a real fault and the firing is captured", weight: 2, ev: true, tags: ["monitoring"] },
      { key: "r8", section: "requirement", text: "Pipeline deploys with `helm upgrade --install --atomic`", weight: 2, ev: true, tags: ["cicd", "helm"], bullet: "Automated releases to AKS with Helm atomic upgrades so failed rollouts revert automatically" },
      { key: "r9", section: "requirement", text: "Developed on kind first; cost controls for AKS are documented", weight: 1, tags: ["kubernetes"] },
      REPO,
      { key: "t1", section: "testing", text: "helm lint and manifest validation run in CI", weight: 1, ev: true },
      { key: "t2", section: "testing", text: "Load test makes the HPA scale out, with a graph as proof", weight: 2, ev: true },
      { key: "t3", section: "testing", text: "Failure drill: pods killed or a node drained while the service stays available", weight: 2, ev: true },
      { key: "t4", section: "testing", text: "A bad release is rolled back automatically by --atomic", weight: 1, ev: true },
      { key: "s1", section: "security", text: "Containers run as non-root with a read-only root filesystem and dropped capabilities", weight: 2 },
      { key: "s2", section: "security", text: "Default-deny NetworkPolicy with explicit allows", weight: 2, ev: true },
      { key: "s3", section: "security", text: "Images are pulled from ACR by the kubelet identity; registry admin user is disabled", weight: 1 },
      { key: "s4", section: "security", text: "Image and manifest scans run in CI", weight: 1, ev: true },
      { key: "d1", section: "documentation", text: "README with architecture diagram, prerequisites and deploy steps", weight: 2 },
      { key: "d2", section: "documentation", text: "Runbook: deploy, roll back, scale, and debug a failing pod", weight: 2 },
      { key: "d3", section: "documentation", text: "Cost notes and teardown instructions", weight: 1 },
      { key: "d4", section: "documentation", text: "At least one failure-drill postmortem", weight: 1, ev: true },
      { key: "c1", section: "rubric", text: "From nothing: terraform apply plus one pipeline run gives a working HTTPS endpoint", weight: 2, ev: true },
      ALL_MILESTONES,
      { key: "c3", section: "rubric", text: "You can trace a request from DNS to container and explain each hop", weight: 1 },
    ],
    milestones: [
      { key: "m1", title: "Run it locally on kind", description: "Deployment, Service, probes and config working on a local cluster.", labs: ["k8s-deploy-rollback", "k8s-services-config-probes"] },
      { key: "m2", title: "Helm chart", description: "The application installs from a chart with per-environment values.", labs: ["k8s-helm-chart"] },
      { key: "m3", title: "AKS and ACR with Terraform", description: "A cluster and registry created and destroyed from code.", labs: ["aks-terraform-cluster"] },
      { key: "m4", title: "Ingress, identity and secrets", description: "HTTPS ingress, workload identity and Key Vault integration." },
      { key: "m5", title: "Observability", description: "Dashboards and alerts that reflect real workload health.", labs: ["obs-prometheus-grafana"] },
      { key: "m6", title: "Delivery pipeline and failure drills", description: "Automated atomic deploys, load test, failure drills and postmortems.", labs: ["k8s-break-fix"] },
    ],
    tasks: [
      { key: "k1", milestone: "m1", title: "Write the base manifests", details: "Deployment, Service and ConfigMap for the service from the CI/CD project (or any small API). Add probes, requests and limits. Validate in the Workbench.", priority: 1 },
      { key: "k2", milestone: "m1", title: "Add security context and NetworkPolicy", details: "runAsNonRoot, readOnlyRootFilesystem, drop ALL capabilities. Add a default-deny policy and allow only ingress-to-app. kind needs a CNI that enforces policy (Calico) to test this.", dependsOn: ["k1"] },
      { key: "k3", milestone: "m2", title: "Convert to a Helm chart", details: "Template the manifests. Put labels in `_helpers.tpl`. Create values-dev.yaml and values-prod.yaml. `helm lint` must pass.", dependsOn: ["k1"], priority: 1 },
      { key: "k4", milestone: "m2", title: "Add HPA and PodDisruptionBudget to the chart", details: "Make both optional through values. Test the HPA on kind with metrics-server installed.", dependsOn: ["k3"] },
      { key: "k5", milestone: "m3", title: "Write the Terraform", details: "Resource group, ACR (admin disabled), AKS with one small node, OIDC issuer and workload identity enabled, AcrPull for the kubelet identity. Set a budget alert first.", priority: 1 },
      { key: "k6", milestone: "m3", title: "Deploy the chart to AKS", details: "Push the image to ACR, install the chart with values-prod.yaml, confirm pods pull without a pull secret. Destroy at the end of the session.", dependsOn: ["k3", "k5"] },
      { key: "k7", milestone: "m4", title: "Ingress with TLS", details: "Install an ingress controller with Helm. Use cert-manager with Let's Encrypt staging, or a self-signed certificate if you have no domain. Document which you chose.", dependsOn: ["k6"] },
      { key: "k8", milestone: "m4", title: "Workload identity and Key Vault", details: "User-assigned identity, federated credential for the service account, Key Vault Secrets User role. Read one secret through the CSI driver or the SDK.", dependsOn: ["k6"], priority: 1 },
      { key: "k9", milestone: "m5", title: "Install kube-prometheus-stack", details: "Install with a small values file. Expose metrics from the app or use ingress controller metrics. Build the golden-signals dashboard and export its JSON into the repository.", dependsOn: ["k6"] },
      { key: "k10", milestone: "m5", title: "Write and trigger an alert", details: "A PrometheusRule for high error ratio or repeated restarts. Cause the fault and capture the alert firing.", dependsOn: ["k9"] },
      { key: "k11", milestone: "m6", title: "Build the deploy pipeline", details: "Build, scan, push, `helm lint`, then `helm upgrade --install --atomic --timeout 5m` using OIDC. Test with a deliberately bad image tag.", dependsOn: ["k8"], priority: 1 },
      { key: "k12", milestone: "m6", title: "Run failure drills and write postmortems", details: "Load test until the HPA scales. Delete pods under load. Drain the node if you have two. For each drill write: what you did, what you expected, what happened, what you changed.", dependsOn: ["k10", "k11"] },
    ],
  },

  /* ============================ Suggested ============================== */
  {
    slug: "slo-observability-stack",
    title: "Service Level Objectives and Alerting for a Running Service",
    kind: "suggested",
    summary: "Define SLIs and SLOs for a service, implement them in Prometheus with burn-rate alerts, and run a game day against them.",
    whyItMatters: "Moves you from “I installed Grafana” to “I can define and defend reliability targets”, which is what SRE-titled roles ask about.",
    stack: ["Prometheus", "Grafana", "Alertmanager", "Docker Compose", "k6"],
    architecture: `## Overview
A small API emits request metrics. Recording rules compute availability and latency SLIs. Multi-window burn-rate alerts page only when the error budget is genuinely at risk.

\`\`\`mermaid
flowchart LR
  load[k6 load generator] --> api[API with /metrics]
  prom[Prometheus] -->|scrape| api
  prom --> rules[Recording rules: SLIs]
  rules --> alerts[Burn-rate alerts]
  alerts --> am[Alertmanager]
  graf[Grafana: SLO dashboard] --> prom
\`\`\``,
    implementation: "Run everything with Docker Compose. Start from the Prometheus and Grafana lab, add an instrumented API and a load generator, then write the SLO rules.",
    requirements: [
      { key: "r1", section: "requirement", text: "Availability and latency SLIs defined in writing with the exact queries", weight: 2, ev: true, tags: ["monitoring"], bullet: "Defined availability and latency SLOs for a service and implemented them as Prometheus recording rules" },
      { key: "r2", section: "requirement", text: "Error budget calculated and shown on a dashboard", weight: 2, ev: true, tags: ["monitoring"] },
      { key: "r3", section: "requirement", text: "Multi-window burn-rate alerts routed through Alertmanager", weight: 3, ev: true, tags: ["monitoring"], bullet: "Implemented multi-window burn-rate alerting, replacing threshold alerts with error-budget-based paging" },
      { key: "r4", section: "requirement", text: "Game day: inject errors and latency, record which alerts fired and when", weight: 2, ev: true },
      REPO,
      { key: "t1", section: "testing", text: "Alert rules have unit tests (promtool test rules)", weight: 2, ev: true },
      { key: "s1", section: "security", text: "Grafana and Prometheus are not exposed beyond localhost; default passwords changed", weight: 1 },
      { key: "d1", section: "documentation", text: "README explaining each SLO and why its target was chosen", weight: 2 },
      { key: "d2", section: "documentation", text: "Game-day report", weight: 1, ev: true },
      ALL_MILESTONES,
    ],
    milestones: [
      { key: "m1", title: "Instrumented service and dashboards", description: "API exposing request count, errors and duration histograms.", labs: ["obs-prometheus-grafana"] },
      { key: "m2", title: "SLOs and burn-rate alerts", description: "Recording rules, error budget panel and alerts with tests." },
      { key: "m3", title: "Game day", description: "Fault injection and a written report." },
    ],
    tasks: [
      { key: "k1", milestone: "m1", title: "Instrument an API", details: "Expose a request counter labelled by status and a duration histogram at /metrics." },
      { key: "k2", milestone: "m2", title: "Write SLI recording rules", details: "Availability = good requests ÷ all requests. Latency = share of requests under your threshold.", dependsOn: ["k1"] },
      { key: "k3", milestone: "m2", title: "Add burn-rate alerts with tests", details: "Fast burn (1h and 5m windows) and slow burn (6h and 30m). Test with promtool.", dependsOn: ["k2"] },
      { key: "k4", milestone: "m3", title: "Run the game day", details: "Inject 5% errors, then 50%. Record time to alert for each.", dependsOn: ["k3"] },
    ],
  },
  {
    slug: "python-azure-governance",
    title: "Azure Cost and Tag Compliance Automation in Python",
    kind: "suggested",
    summary: "A scheduled Python tool that finds untagged, idle and oversized Azure resources and publishes a report, with tests and a pipeline.",
    whyItMatters: "Shows scripting ability with a business outcome (cost and governance). Every cloud team has this problem, so it maps directly to real work.",
    stack: ["Python", "Azure SDK", "pytest", "GitHub Actions", "OIDC"],
    architecture: `## Overview
A CLI queries Azure Resource Graph, applies rules and writes a Markdown and CSV report. A scheduled workflow runs it with a read-only identity.

\`\`\`mermaid
flowchart LR
  cron[Scheduled workflow] -->|OIDC, Reader| cli[Python CLI]
  cli --> arg[Azure Resource Graph]
  cli --> rules[Rules: tags, idle, unattached]
  rules --> report[Markdown + CSV report]
  report --> issue[GitHub issue or artifact]
\`\`\``,
    implementation: "Start with one rule (missing tags) end to end, including tests and the scheduled run. Add rules one at a time: unattached disks, stopped-but-allocated VMs, public IPs not in use.",
    requirements: [
      { key: "r1", section: "requirement", text: "CLI with argparse, logging and meaningful exit codes", weight: 2, ev: true, tags: ["python"] },
      { key: "r2", section: "requirement", text: "At least three rules: missing tags, unattached disks, unused public IPs", weight: 3, ev: true, tags: ["python", "azure"], bullet: "Built a Python tool using Azure Resource Graph to detect untagged resources, unattached disks and unused public IPs across a subscription" },
      { key: "r3", section: "requirement", text: "Runs on a schedule with a read-only identity via OIDC and publishes the report", weight: 2, ev: true, tags: ["cicd", "security"], bullet: "Scheduled the compliance report in GitHub Actions with a read-only OIDC identity and no stored credentials" },
      REPO,
      { key: "t1", section: "testing", text: "Rules are unit tested with pytest against recorded sample data", weight: 2, ev: true },
      { key: "t2", section: "testing", text: "Lint and type checks run in CI", weight: 1 },
      { key: "s1", section: "security", text: "Identity has Reader only; the tool never modifies resources", weight: 2 },
      { key: "d1", section: "documentation", text: "README with sample report and how to add a rule", weight: 2 },
      ALL_MILESTONES,
    ],
    milestones: [
      { key: "m1", title: "One rule end to end", description: "Missing-tag rule with tests and a report." },
      { key: "m2", title: "More rules", description: "Unattached disks and unused public IPs." },
      { key: "m3", title: "Scheduled and published", description: "Runs weekly and posts the report.", labs: ["gha-oidc-azure"] },
    ],
    tasks: [
      { key: "k1", milestone: "m1", title: "Query Resource Graph", details: "Use azure-identity DefaultAzureCredential and azure-mgmt-resourcegraph. Save a sample response for tests." },
      { key: "k2", milestone: "m1", title: "Write the first rule with tests", details: "Pure function: resources in, findings out. Test it with pytest.", dependsOn: ["k1"] },
      { key: "k3", milestone: "m2", title: "Add two more rules", details: "Each rule is one function plus tests.", dependsOn: ["k2"] },
      { key: "k4", milestone: "m3", title: "Schedule it", details: "Workflow with `schedule:` and `workflow_dispatch:`. Upload the report as an artifact or open an issue.", dependsOn: ["k3"] },
    ],
  },
  {
    slug: "gitops-argocd",
    title: "GitOps Delivery with Argo CD",
    kind: "suggested",
    summary: "Replace push-based deployment with a pull-based GitOps flow: Argo CD watches a config repository and reconciles the cluster to match.",
    whyItMatters: "GitOps is asked about in most platform-engineering interviews. This is a short add-on to the AKS project that works entirely on kind.",
    stack: ["Argo CD", "Kubernetes", "Helm", "kind", "GitHub Actions"],
    architecture: `## Overview
CI builds the image and commits the new tag to a config repository. Argo CD detects the change and syncs the cluster. Nobody runs kubectl or helm against the cluster.

\`\`\`mermaid
flowchart LR
  app[App repo] --> ci[CI: build, push image]
  ci -->|commit new image tag| cfg[Config repo]
  argo[Argo CD] -->|watch| cfg
  argo -->|sync| cluster[Cluster]
  cluster -.->|drift| argo
\`\`\``,
    implementation: "Do it on kind. Install Argo CD, register an Application pointing at your Helm chart, then automate the image-tag commit from CI.",
    requirements: [
      { key: "r1", section: "requirement", text: "Argo CD manages the application from a Git repository with automated sync and self-heal", weight: 3, ev: true, tags: ["gitops", "kubernetes"], bullet: "Implemented GitOps delivery with Argo CD, with automated sync and self-healing from a Git source of truth" },
      { key: "r2", section: "requirement", text: "CI updates the image tag by commit; no pipeline has cluster credentials", weight: 2, ev: true, tags: ["cicd", "gitops"] },
      { key: "r3", section: "requirement", text: "Manual drift is detected and reverted, with a capture as proof", weight: 2, ev: true },
      { key: "r4", section: "requirement", text: "Dev and prod are separate Applications or an ApplicationSet", weight: 1, ev: true },
      REPO,
      { key: "t1", section: "testing", text: "Rollback by `git revert` restores the previous version", weight: 2, ev: true },
      { key: "s1", section: "security", text: "Argo CD admin password rotated; repository access is read-only", weight: 1 },
      { key: "d1", section: "documentation", text: "README comparing push-based and pull-based delivery from your own experience of both", weight: 2 },
      ALL_MILESTONES,
    ],
    milestones: [
      { key: "m1", title: "Argo CD on kind", description: "Installed and syncing one application.", labs: ["k8s-helm-chart"] },
      { key: "m2", title: "CI writes to the config repo", description: "A merge produces a new image tag commit." },
      { key: "m3", title: "Drift and rollback drills", description: "Self-heal and git revert demonstrated." },
    ],
    tasks: [
      { key: "k1", milestone: "m1", title: "Install Argo CD and create an Application", details: "Point it at the chart from the AKS project. Enable automated sync with prune and selfHeal." },
      { key: "k2", milestone: "m2", title: "Automate the tag bump", details: "CI commits the new tag to the config repo using a deploy key or a fine-grained token limited to that repository.", dependsOn: ["k1"] },
      { key: "k3", milestone: "m3", title: "Run the drills", details: "`kubectl scale` manually and watch Argo revert it. Then git revert a release.", dependsOn: ["k2"] },
    ],
  },
  {
    slug: "ansible-linux-baseline",
    title: "Linux Server Baseline with Ansible",
    kind: "suggested",
    summary: "Idempotent Ansible roles that harden and configure Linux servers: users, SSH, patching, a systemd service and monitoring agent, tested in containers.",
    whyItMatters: "Ansible shows up in many DevOps job descriptions alongside Terraform. This project also proves your Linux administration skills in a reviewable form.",
    stack: ["Ansible", "Linux", "systemd", "Molecule", "GitHub Actions"],
    architecture: `## Overview
Roles are applied to an inventory of hosts. Molecule runs each role against a container and checks it is idempotent. Terraform (optional) creates the hosts; Ansible configures them.

\`\`\`mermaid
flowchart LR
  inv[Inventory] --> play[Playbook]
  play --> r1[role: baseline users + SSH]
  play --> r2[role: patching]
  play --> r3[role: app service]
  ci[CI: ansible-lint + Molecule] --> play
\`\`\``,
    implementation: "Develop against local containers or Multipass VMs, so this project is free. Write one role at a time and make each pass Molecule's idempotence check before starting the next.",
    requirements: [
      { key: "r1", section: "requirement", text: "Baseline role: admin user with SSH key, password login disabled, sudo configured", weight: 2, ev: true, tags: ["ansible", "linux", "security"], bullet: "Wrote idempotent Ansible roles to baseline Linux servers (users, key-only SSH, sudo, patching)" },
      { key: "r2", section: "requirement", text: "Patching role with a controlled reboot", weight: 2, ev: true, tags: ["ansible", "linux"] },
      { key: "r3", section: "requirement", text: "Application role that deploys a systemd service from a template with handlers", weight: 2, ev: true, tags: ["ansible", "linux"] },
      { key: "r4", section: "requirement", text: "Secrets handled with Ansible Vault; nothing sensitive in plain text", weight: 1 },
      REPO,
      { key: "t1", section: "testing", text: "Every role passes Molecule converge and idempotence", weight: 3, ev: true, tags: ["ansible", "cicd"], bullet: "Tested Ansible roles with Molecule in CI, enforcing idempotence on every change" },
      { key: "t2", section: "testing", text: "ansible-lint runs in CI with no errors", weight: 1, ev: true },
      { key: "s1", section: "security", text: "SSH hardening verified by a scan or a checklist", weight: 1 },
      { key: "d1", section: "documentation", text: "README with role variables and an example inventory", weight: 2 },
      ALL_MILESTONES,
    ],
    milestones: [
      { key: "m1", title: "Baseline role", description: "Users, SSH and sudo, idempotent.", labs: ["linux-users-permissions"] },
      { key: "m2", title: "Patching and application roles", description: "Controlled patching and a templated systemd service.", labs: ["linux-systemd-service"] },
      { key: "m3", title: "Testing in CI", description: "ansible-lint and Molecule on every pull request." },
    ],
    tasks: [
      { key: "k1", milestone: "m1", title: "Write the baseline role", details: "Use the user, authorized_key and lineinfile or template modules. Never use shell where a module exists." },
      { key: "k2", milestone: "m2", title: "Write the application role", details: "Template the unit file, notify a handler to reload systemd and restart the service.", dependsOn: ["k1"] },
      { key: "k3", milestone: "m3", title: "Add Molecule and CI", details: "Molecule with the Docker driver. The idempotence step must report zero changes on the second run.", dependsOn: ["k2"] },
    ],
  },
  {
    slug: "aws-second-cloud",
    title: "The Same Service on AWS with Terraform",
    kind: "suggested",
    summary: "Redeploy the service from the CI/CD project to AWS (VPC, ECS Fargate or EKS, ALB) using Terraform, and document how each piece maps to Azure.",
    whyItMatters: "Turns “I know Azure and a little AWS” into evidence. The mapping document is a ready answer to multi-cloud interview questions.",
    stack: ["AWS", "Terraform", "VPC", "ECS Fargate", "ALB", "IAM", "GitHub Actions OIDC"],
    architecture: `## Overview
A two-AZ VPC with public and private subnets. The service runs on Fargate in private subnets behind an Application Load Balancer. The pipeline assumes an IAM role through OIDC.

\`\`\`mermaid
flowchart TB
  user[User] --> alb[Application Load Balancer: public subnets]
  alb --> svc[ECS Fargate service: private subnets]
  svc --> ecr[(ECR)]
  svc --> nat[NAT gateway]
  ci[Pipeline] -->|OIDC AssumeRole| iam[IAM role]
  iam --> svc
\`\`\``,
    implementation: "Stay inside the AWS free tier where possible and destroy after every session: NAT gateways and load balancers are billed hourly. Write the Azure-to-AWS mapping table as you go, not at the end.",
    requirements: [
      { key: "r1", section: "requirement", text: "VPC with public and private subnets across two availability zones, built with Terraform", weight: 3, ev: true, tags: ["aws", "terraform", "networking"], bullet: "Built a two-AZ AWS VPC with public and private subnets, NAT and an Application Load Balancer using Terraform" },
      { key: "r2", section: "requirement", text: "Service running on Fargate or EKS behind an ALB with health checks", weight: 3, ev: true, tags: ["aws", "docker"], bullet: "Deployed a containerised service to ECS Fargate behind an ALB, mirroring an existing Azure deployment" },
      { key: "r3", section: "requirement", text: "Pipeline authenticates with OIDC and an IAM role with a least-privilege policy", weight: 2, ev: true, tags: ["aws", "security", "cicd"] },
      { key: "r4", section: "requirement", text: "Written service-by-service comparison with the Azure version", weight: 2, tags: ["aws", "azure"] },
      REPO,
      { key: "t1", section: "testing", text: "Destroy and re-create succeeds; a second plan shows no changes", weight: 2, ev: true },
      { key: "s1", section: "security", text: "Security groups allow only ALB-to-service traffic; no public IPs on tasks", weight: 2 },
      { key: "d1", section: "documentation", text: "README with architecture diagram, cost warning and teardown", weight: 2 },
      ALL_MILESTONES,
    ],
    milestones: [
      { key: "m1", title: "Network", description: "VPC, subnets, routing and NAT." },
      { key: "m2", title: "Service and load balancer", description: "Container running and reachable through the ALB." },
      { key: "m3", title: "Pipeline and comparison document", description: "OIDC deploys and the Azure mapping written up." },
    ],
    tasks: [
      { key: "k1", milestone: "m1", title: "Write the VPC", details: "Two public and two private subnets, internet gateway, one NAT gateway, route tables." },
      { key: "k2", milestone: "m2", title: "Deploy the service", details: "ECR repository, task definition, Fargate service, ALB with a target group health check on /health.", dependsOn: ["k1"] },
      { key: "k3", milestone: "m3", title: "OIDC pipeline and mapping document", details: "IAM OIDC provider for GitHub, a role with a trust policy limited to your repository, and the comparison table.", dependsOn: ["k2"] },
    ],
  },
];
