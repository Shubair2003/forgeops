/** Azure DevOps multi-stage pipeline generator. Output is plain YAML text. */

export type AzdoStack = "node" | "python" | "dotnet" | "terraform" | "docker";
export type AzdoOptions = {
  stack: AzdoStack;
  defaultBranch: string;
  prValidation: boolean;
  vmImage: string;
  test: boolean;
  /** Build and push an image to Azure Container Registry. */
  dockerPush: boolean;
  /** Name of the Docker registry service connection. */
  registryConnection: string;
  /** Name of the Azure Resource Manager service connection. */
  azureConnection: string;
  deploy: "none" | "aks" | "webapp" | "terraform";
  environment: string;
  variableGroup: string;
};

export const AZDO_DEFAULTS: AzdoOptions = { stack: "node", defaultBranch: "main", prValidation: true, vmImage: "ubuntu-latest", test: true, dockerPush: true, registryConnection: "acr-connection", azureConnection: "azure-connection", deploy: "aks", environment: "production", variableGroup: "" };

function buildSteps(o: AzdoOptions): string[] {
  switch (o.stack) {
    case "node":
      return ["          - task: NodeTool@0", "            inputs:", '              versionSpec: "22.x"', "          - script: npm ci", "            displayName: Install dependencies", ...(o.test ? ["          - script: npm test --if-present", "            displayName: Run tests"] : []), "          - script: npm run build --if-present", "            displayName: Build"];
    case "python":
      return ["          - task: UsePythonVersion@0", "            inputs:", '              versionSpec: "3.12"', "          - script: pip install -r requirements.txt", "            displayName: Install dependencies", ...(o.test ? ["          - script: pip install pytest && pytest -q --junitxml=test-results.xml", "            displayName: Run tests", "          - task: PublishTestResults@2", "            condition: succeededOrFailed()", "            inputs:", '              testResultsFiles: "test-results.xml"'] : [])];
    case "dotnet":
      return ["          - task: UseDotNet@2", "            inputs:", '              version: "8.x"', "          - script: dotnet restore", "          - script: dotnet build --configuration Release --no-restore", "            displayName: Build", ...(o.test ? ["          - script: dotnet test --configuration Release --no-build", "            displayName: Run tests"] : [])];
    case "terraform":
      return ["          - script: terraform fmt -check -recursive", "            displayName: Check formatting", "          - script: terraform init -backend=false -input=false && terraform validate", "            displayName: Validate"];
    case "docker":
      return ["          - script: docker build -t local-check .", "            displayName: Check the image builds"];
  }
}

export function generateAzdo(input: Partial<AzdoOptions> = {}): string {
  const o = { ...AZDO_DEFAULTS, ...input };
  const branch = o.defaultBranch.trim() || "main";
  const L: string[] = [];
  L.push("trigger:", "  branches:", "    include:", `      - ${branch}`, "");
  L.push(...(o.prValidation ? ["pr:", "  branches:", "    include:", `      - ${branch}`] : ["pr: none"]), "");
  L.push("pool:", `  vmImage: ${o.vmImage || "ubuntu-latest"}`, "", "variables:");
  if (o.variableGroup.trim()) L.push("  # Link this group to Key Vault so secrets are fetched at run time and masked in logs.", `  - group: ${o.variableGroup.trim()}`);
  L.push("  - name: imageRepository", "    value: $(Build.Repository.Name)", "  - name: tag", "    value: $(Build.SourceVersion)", "", "stages:", "  - stage: Build", "    displayName: Build and test", "    jobs:", "      - job: build", "        steps:", ...buildSteps(o));
  if (o.dockerPush) {
    L.push(
      "          - task: Docker@2",
      "            displayName: Build and push image",
      "            # Only main publishes. Pull requests still prove the image builds.",
      `            condition: and(succeeded(), eq(variables['Build.SourceBranch'], 'refs/heads/${branch}'))`,
      "            inputs:",
      `              containerRegistry: ${o.registryConnection || "acr-connection"}`,
      "              repository: $(imageRepository)",
      "              command: buildAndPush",
      "              tags: |",
      "                $(tag)",
    );
  }
  if (o.deploy !== "none") {
    const env = o.environment.trim() || "production";
    L.push(
      "",
      "  - stage: Deploy",
      `    displayName: Deploy to ${env}`,
      "    dependsOn: Build",
      `    condition: and(succeeded(), eq(variables['Build.SourceBranch'], 'refs/heads/${branch}'))`,
      "    jobs:",
      "      - deployment: deploy",
      "        # Approvals and checks are configured on the environment, not in this file.",
      `        environment: ${env}`,
      "        strategy:",
      "          runOnce:",
      "            deploy:",
      "              steps:",
    );
    const conn = o.azureConnection || "azure-connection";
    if (o.deploy === "aks") {
      L.push(
        "                - checkout: self",
        "                - task: HelmDeploy@1",
        "                  displayName: Helm upgrade",
        "                  inputs:",
        "                    connectionType: Azure Resource Manager",
        `                    azureSubscription: ${conn}`,
        "                    azureResourceGroup: $(resourceGroup)",
        "                    kubernetesCluster: $(aksCluster)",
        `                    namespace: ${env}`,
        "                    command: upgrade",
        "                    chartType: FilePath",
        "                    chartPath: chart",
        "                    releaseName: $(imageRepository)",
        "                    overrideValues: image.tag=$(tag)",
        "                    # --atomic rolls back automatically when the release does not become healthy.",
        "                    arguments: --atomic --timeout 5m --create-namespace",
      );
    } else if (o.deploy === "webapp") {
      L.push("                - task: AzureWebAppContainer@1", "                  displayName: Deploy container to App Service", "                  inputs:", `                    azureSubscription: ${conn}`, "                    appName: $(webAppName)", "                    containers: $(containerRegistry)/$(imageRepository):$(tag)");
    } else {
      L.push(
        "                - checkout: self",
        "                - task: AzureCLI@2",
        "                  displayName: Terraform plan and apply",
        "                  inputs:",
        `                    azureSubscription: ${conn}`,
        "                    scriptType: bash",
        "                    scriptLocation: inlineScript",
        "                    addSpnToEnvironment: true",
        "                    inlineScript: |",
        "                      set -euo pipefail",
        "                      terraform init -input=false",
        "                      terraform plan -input=false -out=tfplan",
        "                      terraform apply -input=false tfplan",
      );
    }
  }
  return L.join("\n") + "\n";
}
