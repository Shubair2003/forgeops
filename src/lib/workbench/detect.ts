/**
 * Guess what a pasted or dropped file is, so the Workbench can open the right
 * checker. Checks the file name first, then the content. Returns null when it
 * cannot tell.
 */
export type DetectedTool = "dockerfile" | "compose" | "kubernetes" | "terraform" | "github-actions" | "yaml";
export type Detection = { tool: DetectedTool; label: string };

const LABEL: Record<DetectedTool, string> = {
  dockerfile: "a Dockerfile",
  compose: "a Docker Compose file",
  kubernetes: "Kubernetes manifests",
  terraform: "Terraform",
  "github-actions": "a GitHub Actions workflow",
  yaml: "YAML or JSON",
};

const DOCKER_INSTRUCTION = /^\s*(FROM|RUN|COPY|ADD|CMD|ENTRYPOINT|ENV|ARG|EXPOSE|WORKDIR|USER|LABEL|HEALTHCHECK|VOLUME|SHELL|ONBUILD|STOPSIGNAL)\b/i;

function byName(name: string): DetectedTool | null {
  const n = name.toLowerCase().split(/[\\/]/).pop() ?? "";
  if (/^(dockerfile|containerfile)(\..+)?$/.test(n) || n.endsWith(".dockerfile")) return "dockerfile";
  if (/^(docker-)?compose(\.[\w-]+)?\.ya?ml$/.test(n)) return "compose";
  if (/\.(tf|tfvars|hcl)$/.test(n)) return "terraform";
  return null;
}

function byContent(text: string): DetectedTool | null {
  const t = text.slice(0, 50_000);
  const lines = t.split("\n").filter((l) => l.trim() && !l.trim().startsWith("#"));
  if (!lines.length) return null;
  if (/^\s*FROM\s+\S+/im.test(t) && lines.filter((l) => DOCKER_INSTRUCTION.test(l)).length >= Math.min(2, lines.length) && !/^\s*\w[\w-]*:\s*$/m.test(t)) return "dockerfile";
  if (/^\s*(resource|data|provider|module|variable|output|locals|terraform)\b[^\n]*\{\s*$/m.test(t)) return "terraform";
  if (/^\s*apiVersion:\s*\S+/m.test(t) && /^\s*kind:\s*\S+/m.test(t)) return "kubernetes";
  if (/^on:\s*($|\[|\{|push|pull_request|workflow_dispatch)/m.test(t) && /^jobs:\s*$/m.test(t)) return "github-actions";
  if (/^services:\s*$/m.test(t)) return "compose";
  if (/^\s*[\w"'.-]+\s*:\s*/m.test(t) || /^\s*[[{]/.test(t)) return "yaml";
  return null;
}

export function detectFile(text: string, fileName = ""): Detection | null {
  const tool = (fileName && byName(fileName)) || byContent(text);
  return tool ? { tool, label: LABEL[tool] } : null;
}

/** sessionStorage key a checker reads once, to receive text handed over from the Workbench page. */
export const HANDOFF_KEY = "forgeops-workbench-handoff";
