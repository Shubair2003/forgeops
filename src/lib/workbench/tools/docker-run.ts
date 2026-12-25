import { stringify as yamlStringify } from "yaml";
import { need, shellWords, type SimpleTool } from "./core";

type Service = Record<string, unknown>;

/** Turn a docker run command into a compose.yaml service. */
export function dockerRunToCompose(command: string): string {
  const w = shellWords(command.trim().replace(/^\$\s*/, ""));
  if (w[0] === "sudo") w.shift();
  need(w[0] === "docker" && (w[1] === "run" || (w[1] === "container" && w[2] === "run")), "Start with docker run.");
  w.splice(0, w[1] === "run" ? 2 : 3);
  const sv: Service = {};
  const notes: string[] = [];
  const list = (k: string) => (v: string) => ((sv[k] as string[] | undefined) ?? (sv[k] = [] as string[]) as string[]).push(v);
  const set = (k: string) => (v: string) => void (sv[k] = v);
  const takes: Record<string, (v: string) => void> = {
    "--name": set("container_name"), "-p": list("ports"), "--publish": list("ports"), "-v": list("volumes"), "--volume": list("volumes"),
    "-e": list("environment"), "--env": list("environment"), "--env-file": list("env_file"), "--restart": set("restart"),
    "--network": list("networks"), "--net": list("networks"), "-w": set("working_dir"), "--workdir": set("working_dir"),
    "-u": set("user"), "--user": set("user"), "--entrypoint": set("entrypoint"), "-h": set("hostname"), "--hostname": set("hostname"),
    "-m": set("mem_limit"), "--memory": set("mem_limit"), "--cpus": (v) => void (sv.cpus = Number(v) || v), "-l": list("labels"), "--label": list("labels"),
    "--platform": set("platform"), "--add-host": list("extra_hosts"), "--cap-add": list("cap_add"), "--cap-drop": list("cap_drop"),
    "--device": list("devices"), "--dns": list("dns"), "--tmpfs": list("tmpfs"), "--expose": list("expose"), "--shm-size": set("shm_size"),
    "--pid": set("pid"), "--ipc": set("ipc"), "--security-opt": list("security_opt"), "--pull": set("pull_policy"),
    "--health-cmd": (v) => void (sv.healthcheck = { test: ["CMD-SHELL", v] }),
    "--log-driver": (v) => void (((sv.logging ??= {}) as Record<string, unknown>).driver = v),
    "--log-opt": (v) => {
      const i = v.indexOf("=");
      const logging = (sv.logging ??= {}) as Record<string, Record<string, string>>;
      (logging.options ??= {})[v.slice(0, i)] = v.slice(i + 1);
    },
    "--stop-timeout": (v) => void (sv.stop_grace_period = `${v}s`),
    "--gpus": () => void notes.push("--gpus needs a deploy.resources.reservations.devices block; add it by hand"),
    "--mount": () => void notes.push("--mount was left out; write it under volumes"),
  };
  const flags: Record<string, (() => void) | null> = {
    "-d": null, "--detach": null, "--rm": null,
    "-i": () => void (sv.stdin_open = true), "--interactive": () => void (sv.stdin_open = true),
    "-t": () => void (sv.tty = true), "--tty": () => void (sv.tty = true),
    "--privileged": () => void (sv.privileged = true), "--init": () => void (sv.init = true), "--read-only": () => void (sv.read_only = true),
    "-P": () => void notes.push("-P (publish all ports) has no compose match; list the ports"),
  };
  let i = 0;
  for (; i < w.length && w[i].startsWith("-"); i++) {
    let f = w[i];
    let v: string | undefined;
    if (f.startsWith("--") && f.includes("=")) {
      v = f.slice(f.indexOf("=") + 1);
      f = f.slice(0, f.indexOf("="));
    }
    if (f.startsWith("--")) {
      if (f in flags) flags[f]?.();
      else if (f in takes) takes[f](v ?? w[++i] ?? "");
      else {
        notes.push(`${f} was left out`);
        if (v === undefined && w[i + 1] && !w[i + 1].startsWith("-") && w[i + 2]) i++;
      }
      continue;
    }
    for (let k = 1; k < f.length; k++) {
      const x = `-${f[k]}`;
      if (x in flags) flags[x]?.();
      else if (x in takes) {
        takes[x](f.slice(k + 1).replace(/^=/, "") || w[++i] || "");
        break;
      } else {
        notes.push(`${x} was left out`);
        break;
      }
    }
  }
  need(w[i], "There's no image name in that command.");
  const image = w[i];
  const cmd = w.slice(i + 1);
  const name = String(sv.container_name ?? image.split("/").pop()!.split(/[:@]/)[0]).replace(/[^\w.-]/g, "-");
  const networks = sv.networks as string[] | undefined;
  if (networks?.some((n) => /^(host|none|bridge|container:)/.test(n))) {
    sv.network_mode = networks[0];
    delete sv.networks;
  }
  const doc: Record<string, unknown> = { services: { [name]: { image, ...sv, ...(cmd.length ? { command: cmd } : {}) } } };
  const named = [...new Set(((sv.volumes as string[] | undefined) ?? []).map((v) => v.split(":")).filter((p) => p.length > 1 && /^[\w][\w.-]*$/.test(p[0])).map((p) => p[0]))];
  if (named.length) doc.volumes = Object.fromEntries(named.map((v) => [v, {}]));
  if (sv.networks) doc.networks = Object.fromEntries((sv.networks as string[]).map((n) => [n, { external: true }]));
  const env = (sv.environment as string[] | undefined) ?? [];
  if (env.some((e) => /(PASSWORD|SECRET|TOKEN|KEY)=/i.test(e))) notes.push("Secret values were written into the file: move them to an env_file or Docker secrets before committing it");
  return yamlStringify(doc, { lineWidth: 0 }).trimEnd() + (notes.length ? `\n\n${notes.map((n) => `# ${n}`).join("\n")}` : "");
}

export const dockerRunTool: SimpleTool = {
  input: "text",
  filename: "compose.yaml",
  inputLabel: "docker run command",
  output: "yaml",
  sample: "docker run -d --name web -p 8080:80 -v data:/usr/share/nginx/html -e TZ=Asia/Kolkata --restart unless-stopped nginx:1.27",
  note: "Check the result in the Docker Compose checker. Then run it with: docker compose up -d",
  run: (s) => dockerRunToCompose(s),
};
