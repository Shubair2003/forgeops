import { parseAllDocuments } from "yaml";
import { BOMB_MESSAGE, safeToJS } from "./yaml-safe";
import { sortFindings, type CheckResult, type Finding } from "./types";

type Dict = Record<string, unknown>;
const isDict = (v: unknown): v is Dict => typeof v === "object" && v !== null && !Array.isArray(v);
const get = (o: unknown, path: string): unknown => path.split(".").reduce<unknown>((acc, k) => (isDict(acc) ? acc[k] : undefined), o);

/** apiVersions that have been removed from Kubernetes, with what replaced them. */
const REMOVED: Record<string, string> = {
  "extensions/v1beta1": "apps/v1 (workloads) or networking.k8s.io/v1 (Ingress)",
  "apps/v1beta1": "apps/v1",
  "apps/v1beta2": "apps/v1",
  "networking.k8s.io/v1beta1": "networking.k8s.io/v1",
  "batch/v1beta1": "batch/v1",
  "policy/v1beta1": "policy/v1",
  "autoscaling/v2beta1": "autoscaling/v2",
  "autoscaling/v2beta2": "autoscaling/v2",
  "rbac.authorization.k8s.io/v1beta1": "rbac.authorization.k8s.io/v1",
};
/** The current apiVersion for the kinds this checker understands. */
const EXPECTED: Record<string, string[]> = {
  Pod: ["v1"],
  Service: ["v1"],
  ConfigMap: ["v1"],
  Secret: ["v1"],
  Namespace: ["v1"],
  PersistentVolumeClaim: ["v1"],
  ServiceAccount: ["v1"],
  Deployment: ["apps/v1"],
  StatefulSet: ["apps/v1"],
  DaemonSet: ["apps/v1"],
  ReplicaSet: ["apps/v1"],
  Job: ["batch/v1"],
  CronJob: ["batch/v1"],
  Ingress: ["networking.k8s.io/v1"],
  NetworkPolicy: ["networking.k8s.io/v1"],
  HorizontalPodAutoscaler: ["autoscaling/v2", "autoscaling/v1"],
  PodDisruptionBudget: ["policy/v1"],
  Role: ["rbac.authorization.k8s.io/v1"],
  RoleBinding: ["rbac.authorization.k8s.io/v1"],
  ClusterRole: ["rbac.authorization.k8s.io/v1"],
  ClusterRoleBinding: ["rbac.authorization.k8s.io/v1"],
};
const WORKLOADS = ["Deployment", "StatefulSet", "DaemonSet", "ReplicaSet", "Job", "CronJob", "Pod"];

function podSpecOf(kind: string, doc: Dict): { spec: unknown; labels: unknown } {
  if (kind === "Pod") return { spec: doc.spec, labels: get(doc, "metadata.labels") };
  if (kind === "CronJob") return { spec: get(doc, "spec.jobTemplate.spec.template.spec"), labels: get(doc, "spec.jobTemplate.spec.template.metadata.labels") };
  return { spec: get(doc, "spec.template.spec"), labels: get(doc, "spec.template.metadata.labels") };
}

/**
 * Kubernetes manifest checks. Static analysis: required fields, removed API
 * versions, selector and label consistency, and workload best practice. It
 * does not validate against the full Kubernetes OpenAPI schema and never
 * contacts a cluster.
 */
export function checkK8s(text: string): CheckResult & { resources: { kind: string; name: string }[] } {
  const f: Finding[] = [];
  const engines = [{ name: "ForgeOps Kubernetes rules", kind: "static" as const, note: "Structural and best-practice checks on the parsed YAML. Not a full schema validation: use kubectl apply --dry-run=server or kubeconform for that." }];
  const resources: { kind: string; name: string }[] = [];
  if (!text.trim()) return { ok: false, engines, findings: [{ severity: "error", rule: "K000", message: "Nothing to validate: the input is empty." }], resources };

  const docs = parseAllDocuments(text, { prettyErrors: true, uniqueKeys: true });
  const seen = new Set<string>();
  const podLabelSets: Dict[] = [];
  const services: { name: string; selector: Dict; line?: number }[] = [];

  for (const doc of docs) {
    const line = doc.range ? text.slice(0, doc.range[0]).split("\n").length : undefined;
    for (const e of doc.errors) f.push({ severity: "error", rule: "K001", message: `YAML: ${e.message.split("\n")[0]}`, line: e.linePos?.[0].line });
    if (doc.errors.length) continue;
    const parsed = safeToJS(doc);
    if (!parsed) {
      f.push({ severity: "error", rule: "K000", message: BOMB_MESSAGE, line });
      continue;
    }
    const obj = parsed.value;
    if (obj == null) continue;
    if (!isDict(obj)) {
      f.push({ severity: "error", rule: "K002", message: "Each document must be a mapping with apiVersion, kind and metadata.", line });
      continue;
    }
    const kind = typeof obj.kind === "string" ? obj.kind : "";
    const apiVersion = typeof obj.apiVersion === "string" ? obj.apiVersion : "";
    const name = String(get(obj, "metadata.name") ?? "");
    const ns = String(get(obj, "metadata.namespace") ?? "");
    const where = `${kind || "Resource"}${name ? ` “${name}”` : ""}`;
    const add = (severity: Finding["severity"], rule: string, message: string, fix?: string) => f.push({ severity, rule, message: `${where}: ${message}`, line, fix });

    if (!apiVersion) add("error", "K002", "apiVersion is missing.");
    if (!kind) add("error", "K002", "kind is missing.");
    if (!name && !get(obj, "metadata.generateName")) add("error", "K002", "metadata.name is missing.");
    if (name && !/^[a-z0-9]([-a-z0-9.]*[a-z0-9])?$/.test(name)) add("error", "K002", "metadata.name must be lower-case letters, digits, “-” or “.”, and start and end with a letter or digit.");
    if (!kind || !apiVersion) continue;
    resources.push({ kind, name });

    const key = `${kind}/${ns}/${name}`;
    if (name && seen.has(key)) add("error", "K017", "defined more than once in this input.");
    seen.add(key);

    if (REMOVED[apiVersion]) add("error", "K003", `apiVersion ${apiVersion} has been removed from Kubernetes.`, `Use ${REMOVED[apiVersion]}.`);
    else if (EXPECTED[kind] && !EXPECTED[kind].includes(apiVersion)) add("error", "K004", `apiVersion ${apiVersion} is not valid for ${kind}.`, `Use ${EXPECTED[kind][0]}.`);

    if (WORKLOADS.includes(kind)) {
      const { spec, labels } = podSpecOf(kind, obj);
      if (["Deployment", "StatefulSet", "DaemonSet", "ReplicaSet"].includes(kind)) {
        const match = get(obj, "spec.selector.matchLabels");
        if (!isDict(match) && !get(obj, "spec.selector.matchExpressions")) add("error", "K005", "spec.selector is required and must select the pod template's labels.");
        else if (isDict(match)) {
          const tl = isDict(labels) ? labels : {};
          const miss = Object.entries(match).filter(([k, v]) => tl[k] !== v);
          if (miss.length) add("error", "K005", `selector ${miss.map(([k, v]) => `${k}=${String(v)}`).join(", ")} does not match the pod template labels, so the API server will reject it.`, "Make spec.selector.matchLabels a subset of spec.template.metadata.labels.");
        }
        if (kind === "Deployment" && (get(obj, "spec.replicas") ?? 1) === 1) add("info", "K013", "runs a single replica, so any restart or node drain causes downtime.", "Run at least two replicas for anything that needs to stay available.");
      }
      if (isDict(labels)) podLabelSets.push(labels);
      if (!isDict(spec)) {
        add("error", "K006", "the pod spec is missing.");
        continue;
      }
      const containers = Array.isArray(spec.containers) ? spec.containers : [];
      if (!containers.length) add("error", "K006", "spec.containers is missing or empty.");
      if (spec.hostNetwork === true) add("warning", "K011", "uses hostNetwork, which removes network isolation.");
      if (spec.hostPID === true) add("warning", "K011", "uses hostPID.");
      for (const v of Array.isArray(spec.volumes) ? spec.volumes : []) {
        if (isDict(v) && v.hostPath) add("warning", "K011", `volume “${String(v.name)}” is a hostPath mount, which ties the pod to a node and exposes the host filesystem.`);
      }
      const podRunAsNonRoot = get(spec, "securityContext.runAsNonRoot") === true;
      const longRunning = !["Job", "CronJob"].includes(kind);
      for (const c of containers) {
        if (!isDict(c)) continue;
        const cn = `container “${String(c.name ?? "?")}”`;
        if (!c.name) add("error", "K006", "a container has no name.");
        const image = typeof c.image === "string" ? c.image : "";
        if (!image) add("error", "K006", `${cn} has no image.`);
        else if (!image.includes("@sha256:")) {
          const tag = (image.split("/").pop() ?? "").split(":")[1] ?? "";
          if (!tag || tag === "latest") add("warning", "K007", `${cn} uses ${tag ? "the :latest tag" : "an untagged image"}, so rollouts and rollbacks are not repeatable.`, "Pin a version tag or a digest.");
        }
        if (!isDict(get(c, "resources.requests"))) add("warning", "K008", `${cn} has no resource requests, so the scheduler cannot place it sensibly and it gets the lowest QoS class.`, "Set resources.requests for cpu and memory.");
        if (get(c, "resources.limits.memory") == null) add("warning", "K008", `${cn} has no memory limit, so a leak can take down the node.`, "Set resources.limits.memory.");
        if (longRunning && !c.readinessProbe) add("warning", "K009", `${cn} has no readinessProbe, so traffic is sent to it before it can serve.`, "Add a readinessProbe.");
        if (longRunning && !c.livenessProbe) add("info", "K009", `${cn} has no livenessProbe.`, "Add one only if a restart genuinely fixes a hung process.");
        const sc = isDict(c.securityContext) ? c.securityContext : {};
        if (sc.privileged === true) add("error", "K010", `${cn} is privileged, which gives it almost full control of the node.`, "Remove privileged: true.");
        if (!podRunAsNonRoot && sc.runAsNonRoot !== true) add("info", "K010", `${cn} does not set runAsNonRoot.`, "Set securityContext.runAsNonRoot: true.");
        if (sc.allowPrivilegeEscalation !== false) add("info", "K010", `${cn} does not set allowPrivilegeEscalation: false.`);
      }
    }

    if (kind === "Service") {
      const ports = get(obj, "spec.ports");
      const type = get(obj, "spec.type") ?? "ClusterIP";
      if (type !== "ExternalName" && (!Array.isArray(ports) || !ports.length)) add("error", "K012", "spec.ports is missing or empty.");
      const selector = get(obj, "spec.selector");
      if (!isDict(selector) && type !== "ExternalName") add("warning", "K012", "has no selector, so it will have no endpoints unless you manage them yourself.");
      if (isDict(selector)) services.push({ name, selector, line });
    }
    if (kind === "Secret" && (isDict(obj.data) || isDict(obj.stringData))) add("warning", "K014", "contains secret values. base64 is encoding, not encryption.", "Keep plain Secret manifests out of version control: use an external secret store, Sealed Secrets or SOPS.");
    if (kind === "Ingress" && !Array.isArray(get(obj, "spec.tls"))) add("info", "K015", "has no TLS section, so it serves plain HTTP.");
  }

  // A Service whose selector matches no pod template in this input usually means a typo.
  if (podLabelSets.length) {
    for (const s of services) {
      const matches = podLabelSets.some((labels) => Object.entries(s.selector).every(([k, v]) => labels[k] === v));
      if (!matches) f.push({ severity: "warning", rule: "K012", message: `Service “${s.name}”: selector ${Object.entries(s.selector).map(([k, v]) => `${k}=${String(v)}`).join(", ")} matches no workload in this input, so it would have no endpoints.`, line: s.line, fix: "Check the selector against the pod template labels." });
    }
  }

  if (!resources.length && !f.length) f.push({ severity: "error", rule: "K000", message: "No Kubernetes resources found in the input." });
  const findings = sortFindings(f);
  return { ok: !findings.some((x) => x.severity === "error"), engines, findings, resources };
}
