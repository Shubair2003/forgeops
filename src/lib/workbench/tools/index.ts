import type { SimpleTool } from "./core";

/**
 * The small tools, loaded on demand so each page only downloads its own code.
 * Slugs match the Workbench catalogue.
 */
export const SIMPLE_TOOLS: Record<string, () => Promise<SimpleTool>> = {
  cron: () => import("./cron").then((m) => m.cronExplainer),
  "cron-builder": () => import("./cron").then((m) => m.cronBuilder),
  chmod: () => import("./chmod").then((m) => m.chmodTool),
  jwt: () => import("./jwt").then((m) => m.jwtTool),
  base64: () => import("./encoding").then((m) => m.base64Tool),
  certificate: () => import("./certificate").then((m) => m.certificateTool),
  regex: () => import("./regex").then((m) => m.regexTool),
  "json-yaml": () => import("./json").then((m) => m.jsonYamlTool),
  "json-path": () => import("./json").then((m) => m.jsonPathTool),
  "json-diff": () => import("./json").then((m) => m.jsonDiffTool),
  redact: () => import("./redact").then((m) => m.redactTool),
  "k8s-deployment": () => import("./kubernetes").then((m) => m.deploymentTool),
  "k8s-ingress": () => import("./kubernetes").then((m) => m.ingressTool),
  "k8s-secret": () => import("./kubernetes").then((m) => m.secretTool),
  "docker-run": () => import("./docker-run").then((m) => m.dockerRunTool),
  timestamp: () => import("./time-http").then((m) => m.timestampTool),
  "http-status": () => import("./time-http").then((m) => m.httpStatusTool),
  "access-log": () => import("./time-http").then((m) => m.accessLogTool),
  "tax-regime": () => import("./career").then((m) => m.taxRegimeTool),
  epf: () => import("./career").then((m) => m.epfTool),
  gratuity: () => import("./career").then((m) => m.gratuityTool),
  "notice-period": () => import("./career").then((m) => m.noticeTool),
};
