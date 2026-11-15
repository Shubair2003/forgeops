/** GitHub Actions workflow generator. Output is plain YAML text, written to be read and edited. */

export type GhaStack = "node" | "python" | "go" | "terraform" | "docker";
export type GhaOptions = {
  name: string;
  stack: GhaStack;
  runtimeVersion?: string;
  onPush: boolean;
  onPullRequest: boolean;
  manual: boolean;
  defaultBranch: string;
  lint: boolean;
  test: boolean;
  /** Build and push a container image. */
  image: "none" | "ghcr" | "acr";
  /** Deployment target. */
  deploy: "none" | "container-app" | "aks";
  /** Require the "production" environment (configure reviewers in repository settings). */
  approval: boolean;
};

export const GHA_DEFAULTS: GhaOptions = { name: "ci", stack: "node", onPush: true, onPullRequest: true, manual: true, defaultBranch: "main", lint: true, test: true, image: "ghcr", deploy: "none", approval: true };

const DEFAULT_VERSION: Record<GhaStack, string> = { node: "22", python: "3.12", go: "1.23", terraform: "1.9.8", docker: "" };

function setupSteps(o: GhaOptions): string[] {
  const v = o.runtimeVersion?.trim() || DEFAULT_VERSION[o.stack];
  switch (o.stack) {
    case "node":
      return ["      - uses: actions/setup-node@v4", "        with:", `          node-version: "${v}"`, "          cache: npm", "      - run: npm ci", ...(o.lint ? ["      - run: npm run lint --if-present"] : []), ...(o.test ? ["      - run: npm test --if-present"] : [])];
    case "python":
      return ["      - uses: actions/setup-python@v5", "        with:", `          python-version: "${v}"`, "          cache: pip", "      - run: pip install -r requirements.txt", ...(o.lint ? ["      - run: pip install ruff && ruff check ."] : []), ...(o.test ? ["      - run: pip install pytest && pytest -q"] : [])];
    case "go":
      return ["      - uses: actions/setup-go@v5", "        with:", `          go-version: "${v}"`, ...(o.lint ? ["      - run: go vet ./..."] : []), ...(o.test ? ["      - run: go test ./..."] : []), "      - run: go build ./..."];
    case "terraform":
      return [
        "      - uses: hashicorp/setup-terraform@v3",
        "        with:",
        `          terraform_version: "${v}"`,
        "      - run: terraform fmt -check -recursive",
        "      - run: terraform init -input=false",
        "      - run: terraform validate",
        "      # Plan needs cloud credentials: add the azure/login step from the deploy job before it.",
        "      - run: terraform plan -input=false -out=tfplan",
        "        if: github.event_name == 'pull_request'",
      ];
    case "docker":
      return ["      # No language toolchain: this job only checks that the image builds.", "      - uses: docker/setup-buildx-action@v3", "      - uses: docker/build-push-action@v6", "        with:", "          context: .", "          push: false", "          cache-from: type=gha", "          cache-to: type=gha,mode=max"];
  }
}

export function generateGha(input: Partial<GhaOptions> = {}): string {
  const o = { ...GHA_DEFAULTS, ...input };
  const name = o.name.trim() || "ci";
  const branch = o.defaultBranch.trim() || "main";
  const L: string[] = [];
  L.push(`name: ${name}`, "", "on:");
  if (o.onPush) L.push("  push:", `    branches: [${branch}]`);
  if (o.onPullRequest) L.push("  pull_request:", `    branches: [${branch}]`);
  if (o.manual || (!o.onPush && !o.onPullRequest)) L.push("  workflow_dispatch:");
  L.push(
    "",
    "# Least privilege by default. Jobs widen this only where they need to.",
    "permissions:",
    "  contents: read",
    "",
    "# A newer run for the same branch cancels the one in progress.",
    "concurrency:",
    "  group: ${{ github.workflow }}-${{ github.ref }}",
    "  cancel-in-progress: true",
    "",
    "jobs:",
    "  build:",
    "    runs-on: ubuntu-latest",
    "    steps:",
    "      - uses: actions/checkout@v4",
    ...setupSteps(o),
  );

  const onMain = `github.event_name == 'push' && github.ref == 'refs/heads/${branch}'`;
  if (o.image !== "none") {
    L.push("", "  publish:", "    # Build once, tag with the commit SHA, and promote that same image.", "    needs: build", `    if: ${onMain}`, "    runs-on: ubuntu-latest", "    permissions:", "      contents: read");
    if (o.image === "ghcr") L.push("      packages: write");
    else L.push("      id-token: write");
    L.push("    outputs:", "      image: ${{ steps.meta.outputs.image }}", "    steps:", "      - uses: actions/checkout@v4", "      - uses: docker/setup-buildx-action@v3");
    if (o.image === "ghcr") {
      L.push("      - uses: docker/login-action@v3", "        with:", "          registry: ghcr.io", "          username: ${{ github.actor }}", "          password: ${{ secrets.GITHUB_TOKEN }}", "      - id: meta", "        # Image names must be lower-case.", '        run: echo "image=ghcr.io/${GITHUB_REPOSITORY,,}:${GITHUB_SHA}" >> "$GITHUB_OUTPUT"');
    } else {
      L.push(
        "      # Passwordless login with OIDC. Create a federated credential for this repository first.",
        "      - uses: azure/login@v2",
        "        with:",
        "          client-id: ${{ vars.AZURE_CLIENT_ID }}",
        "          tenant-id: ${{ vars.AZURE_TENANT_ID }}",
        "          subscription-id: ${{ vars.AZURE_SUBSCRIPTION_ID }}",
        "      - run: az acr login --name ${{ vars.ACR_NAME }}",
        "      - id: meta",
        '        run: echo "image=${{ vars.ACR_NAME }}.azurecr.io/${{ github.event.repository.name }}:${GITHUB_SHA}" >> "$GITHUB_OUTPUT"',
      );
    }
    L.push("      - uses: docker/build-push-action@v6", "        with:", "          context: .", "          push: true", "          tags: ${{ steps.meta.outputs.image }}", "          cache-from: type=gha", "          cache-to: type=gha,mode=max");
  }

  if (o.deploy !== "none") {
    L.push("", "  deploy:", `    needs: ${o.image !== "none" ? "publish" : "build"}`, `    if: ${onMain}`, "    runs-on: ubuntu-latest");
    if (o.approval) L.push("    # Add required reviewers to this environment in Settings → Environments.", "    environment: production");
    L.push(
      "    permissions:",
      "      contents: read",
      "      id-token: write",
      "    steps:",
      "      - uses: actions/checkout@v4",
      "      - uses: azure/login@v2",
      "        with:",
      "          client-id: ${{ vars.AZURE_CLIENT_ID }}",
      "          tenant-id: ${{ vars.AZURE_TENANT_ID }}",
      "          subscription-id: ${{ vars.AZURE_SUBSCRIPTION_ID }}",
    );
    const image = o.image !== "none" ? "${{ needs.publish.outputs.image }}" : "REPLACE_WITH_IMAGE";
    if (o.deploy === "container-app") {
      L.push("      - name: Deploy to Azure Container Apps", "        run: |", "          az containerapp update \\", "            --name ${{ vars.CONTAINER_APP_NAME }} \\", "            --resource-group ${{ vars.RESOURCE_GROUP }} \\", `            --image ${image}`);
    } else {
      L.push(
        "      - uses: azure/aks-set-context@v4",
        "        with:",
        "          resource-group: ${{ vars.RESOURCE_GROUP }}",
        "          cluster-name: ${{ vars.AKS_CLUSTER }}",
        "      - name: Deploy with Helm",
        "        # --atomic rolls the release back automatically if it does not become healthy.",
        "        run: |",
        "          helm upgrade --install ${{ github.event.repository.name }} ./chart \\",
        "            --namespace production --create-namespace \\",
        `            --set image.repository=$(echo ${image} | cut -d: -f1) \\`,
        "            --set image.tag=${{ github.sha }} \\",
        "            --atomic --timeout 5m",
      );
    }
  }
  return L.join("\n") + "\n";
}
