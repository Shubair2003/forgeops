
import { bytesToB64, envParse, need, strictUtf8, b64ToBytes, utf8, type SimpleTool } from "./core";

const DNS1123 = /^[a-z0-9]([-a-z0-9]{0,61}[a-z0-9])?$/;
function k8sName(n: string, what = "name"): string {
  need(DNS1123.test(n), `“${n}” isn't a valid Kubernetes ${what}: use lower-case letters, digits and hyphens, starting and ending with a letter or digit (at most 63).`);
  return n;
}
function cpu(v: string): string {
  need(/^\d+(\.\d+)?m?$/.test(v), `“${v}” isn't a CPU amount such as 250m or 0.5.`);
  return v;
}
function mem(v: string): string {
  need(/^\d+(\.\d+)?(Ki|Mi|Gi|Ti|k|M|G|T)?$/.test(v), `“${v}” isn't a memory amount such as 512Mi or 1Gi.`);
  return v;
}

export type DeploymentInput = { name: string; image: string; port: number; replicas: number; cpu: string; memory: string; health: string; service: boolean };

export function makeDeployment(o: DeploymentInput): string {
  k8sName(o.name);
  cpu(o.cpu);
  mem(o.memory);
  need(o.image.trim() && !/\s/.test(o.image.trim()), "Enter an image such as nginx:1.27.");
  need(Number.isInteger(o.port) && o.port >= 1 && o.port <= 65535, "The container port must be 1 to 65535.");
  need(Number.isInteger(o.replicas) && o.replicas >= 0 && o.replicas <= 1000, "Replicas must be 0 to 1000.");
  need(!o.health || /^\/[^\s#"'{}[\],&*!|>%@`]*$/.test(o.health), "The health path should start with / and have no spaces or special characters, such as /healthz.");
  const probes = o.health
    ? ["readiness", "liveness"].map((k, i) => `\n          ${k}Probe:\n            httpGet:\n              path: ${o.health}\n              port: http\n            periodSeconds: ${i ? 20 : 10}`).join("")
    : "";
  const deployment = `apiVersion: apps/v1
kind: Deployment
metadata:
  name: ${o.name}
  labels:
    app.kubernetes.io/name: ${o.name}
spec:
  replicas: ${o.replicas}
  selector:
    matchLabels:
      app.kubernetes.io/name: ${o.name}
  template:
    metadata:
      labels:
        app.kubernetes.io/name: ${o.name}
    spec:
      securityContext:
        runAsNonRoot: true
      containers:
        - name: ${o.name}
          image: ${o.image.trim()}
          ports:
            - name: http
              containerPort: ${o.port}
          resources:
            requests:
              cpu: ${o.cpu}
              memory: ${o.memory}
            limits:
              memory: ${o.memory}${probes}
          securityContext:
            allowPrivilegeEscalation: false
            readOnlyRootFilesystem: true
            capabilities:
              drop: ["ALL"]`;
  const service = `
---
apiVersion: v1
kind: Service
metadata:
  name: ${o.name}
spec:
  selector:
    app.kubernetes.io/name: ${o.name}
  ports:
    - name: http
      port: 80
      targetPort: http`;
  return `${deployment}${o.service ? service : ""}\n\n# Memory limit = request, no CPU limit: a common choice that avoids CPU throttling.\n# runAsNonRoot needs an image that runs as a non-root user (nginx:1.27 doesn't; nginxinc/nginx-unprivileged does).\n# Check it in the Kubernetes manifest validator, or with: kubectl apply --dry-run=server -f file.yaml`;
}

export const deploymentTool: SimpleTool = {
  input: "none",
  filename: "deployment.yaml",
  output: "yaml",
  options: [
    { key: "name", label: "Name", type: "text", default: "web" },
    { key: "image", label: "Image", type: "text", default: "nginxinc/nginx-unprivileged:1.27" },
    { key: "port", label: "Container port", type: "number", default: 8080, min: 1, max: 65535 },
    { key: "replicas", label: "Replicas", type: "number", default: 2, min: 0, max: 1000 },
    { key: "cpu", label: "CPU request", type: "text", default: "100m" },
    { key: "memory", label: "Memory request and limit", type: "text", default: "128Mi" },
    { key: "health", label: "Health check path (blank = none)", type: "text", default: "/" },
    { key: "service", label: "Add a Service", type: "checkbox", default: true },
  ],
  run: (_s, o) => makeDeployment({ name: String(o.name), image: String(o.image), port: Number(o.port), replicas: Number(o.replicas), cpu: String(o.cpu), memory: String(o.memory), health: String(o.health), service: Boolean(o.service) }),
};

export function makeIngress(o: { name: string; host: string; service: string; port: number; className: string; tls: boolean }): string {
  k8sName(o.name);
  k8sName(o.service, "Service name");
  need(/^(\*\.)?[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/.test(o.host), "Enter a host such as app.example.com.");
  need(Number.isInteger(o.port) && o.port >= 1 && o.port <= 65535, "The Service port must be 1 to 65535.");
  need(/^[a-z0-9.-]+$/.test(o.className), "Enter an ingress class such as nginx, or webapprouting.kubernetes.azure.com on AKS.");
  return `apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: ${o.name}
spec:
  ingressClassName: ${o.className}${o.tls ? `\n  tls:\n    - hosts:\n        - ${o.host}\n      secretName: ${o.name}-tls` : ""}
  rules:
    - host: ${o.host}
      http:
        paths:
          - path: /
            pathType: Prefix
            backend:
              service:
                name: ${o.service}
                port:
                  number: ${o.port}${o.tls ? `\n\n# TLS: the Secret ${o.name}-tls must hold the certificate (cert-manager can create it).` : ""}`;
}

export const ingressTool: SimpleTool = {
  input: "none",
  filename: "ingress.yaml",
  output: "yaml",
  options: [
    { key: "name", label: "Name", type: "text", default: "web" },
    { key: "host", label: "Host", type: "text", default: "app.example.com" },
    { key: "service", label: "Service name", type: "text", default: "web" },
    { key: "port", label: "Service port", type: "number", default: 80, min: 1, max: 65535 },
    { key: "className", label: "Ingress class", type: "text", default: "nginx" },
    { key: "tls", label: "Use TLS", type: "checkbox", default: true },
  ],
  run: (_s, o) => makeIngress({ name: String(o.name), host: String(o.host).trim().toLowerCase(), service: String(o.service), port: Number(o.port), className: String(o.className), tls: Boolean(o.tls) }),
};

export function makeSecret(input: string, o: { mode: string; name: string; namespace: string }): string {
  if (o.mode === "Make a Secret") {
    k8sName(o.name);
    k8sName(o.namespace, "namespace");
    const env = envParse(input);
    need(Object.keys(env).length, "Add lines such as DB_USER=demo.");
    const data = Object.entries(env).map(([k, v]) => {
      need(/^[-._a-zA-Z0-9]+$/.test(k), `“${k}” isn't a valid Secret key.`);
      return `  ${k}: ${bytesToB64(utf8(v)) || '""'}`;
    });
    return `apiVersion: v1\nkind: Secret\nmetadata:\n  name: ${o.name}\n  namespace: ${o.namespace}\ntype: Opaque\ndata:\n${data.join("\n")}\n\n# Base64 hides nothing: anyone who can read this file can read the values.\n# Don't commit it. Prefer: kubectl create secret generic ${o.name} --from-env-file=.env\n# or keep secrets in Azure Key Vault with the CSI driver.`;
  }
  const out = [...input.matchAll(/^\s+["']?([\w.-]+)["']?:\s*["']?([A-Za-z0-9+/]+=*)["']?\s*$/gm)]
    .map((m) => {
      try {
        return m[2].length % 4 ? null : `${m[1]}=${strictUtf8(b64ToBytes(m[2]))}`;
      } catch {
        return null;
      }
    })
    .filter((x): x is string => x !== null);
  need(out.length, "Paste a Secret with a data section (kubectl get secret NAME -o yaml).");
  return out.join("\n");
}

export const secretTool: SimpleTool = {
  input: "text",
  filename: "secret.yaml",
  inputLabel: "KEY=value lines, or a Secret to read",
  output: "yaml",
  sample: "DB_USER=demo\nDB_PASS=sample-pass",
  options: [
    { key: "mode", label: "Do", type: "select", default: "Make a Secret", choices: ["Make a Secret", "Read a Secret"] },
    { key: "name", label: "Name", type: "text", default: "app-secrets" },
    { key: "namespace", label: "Namespace", type: "text", default: "default" },
  ],
  run: (s, o) => makeSecret(s, { mode: String(o.mode), name: String(o.name), namespace: String(o.namespace) }),
};

