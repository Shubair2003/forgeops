import { z } from "zod";
import { AppError } from "@/lib/errors";
import { AZDO_DEFAULTS, generateAzdo } from "@/lib/workbench/azdo";
import { CidrError, describe, findOverlaps, prefixForHosts, split } from "@/lib/workbench/cidr";
import { checkCompose } from "@/lib/workbench/compose";
import { checkDockerfile } from "@/lib/workbench/dockerfile";
import { generateGha, GHA_DEFAULTS } from "@/lib/workbench/gha";
import { checkK8s } from "@/lib/workbench/k8s";
import { checkTerraform } from "@/lib/workbench/terraform";
import { withSecretScan } from "@/lib/workbench/secrets";
import { sortFindings, summarise, type CheckResult } from "@/lib/workbench/types";
import { checkYaml } from "@/lib/workbench/yaml-tool";
import { json, route } from "@/server/api";
import { availableTools, realComposeConfig, realHadolint, realTerraformFmt, type RealResult } from "@/server/tools";

const MAX_INPUT = 200_000;
const textBody = z.object({ text: z.string().max(MAX_INPUT, "Input is limited to 200,000 characters."), indent: z.number().int().optional(), output: z.enum(["yaml", "json"]).optional() });

/** Merge a real tool's result into the static result, real engine first. */
function merge(base: CheckResult, real: RealResult): CheckResult & { summary: ReturnType<typeof summarise> } {
  const findings = sortFindings([...(real?.findings ?? []), ...base.findings]);
  const result = { ...base, engines: real ? [real.engine, ...base.engines] : base.engines, findings, output: real?.output ?? base.output, ok: !findings.some((f) => f.severity === "error") };
  return { ...result, summary: summarise(findings) };
}

type Ctx = { params: Promise<{ tool: string }> };

export const GET = route<Ctx>(async () => json({ tools: await availableTools() }));

export const POST = route<Ctx>(async (request, { params }) => {
  const tool = (await params).tool;
  const body = (await request.json()) as unknown;
  try {
    switch (tool) {
      case "yaml": {
        const b = textBody.parse(body);
        return json(merge(withSecretScan(checkYaml(b.text, { indent: b.indent, output: b.output }), b.text), null));
      }
      case "dockerfile": {
        const b = textBody.parse(body);
        return json(merge(withSecretScan(checkDockerfile(b.text), b.text), b.text.trim() ? await realHadolint(b.text) : null));
      }
      case "compose": {
        const b = textBody.parse(body);
        const base = withSecretScan(checkCompose(b.text), b.text);
        // Only ask the real parser once the file is at least valid YAML with services.
        const real = base.findings.some((f) => f.rule === "CP001" || f.rule === "CP002") ? null : await realComposeConfig(b.text);
        return json(merge(base, real));
      }
      case "kubernetes": {
        const b = textBody.parse(body);
        const r = withSecretScan(checkK8s(b.text), b.text);
        return json({ ...merge(r, null), resources: r.resources });
      }
      case "terraform": {
        const b = textBody.parse(body);
        return json(merge(withSecretScan(checkTerraform(b.text), b.text), b.text.trim() ? await realTerraformFmt(b.text) : null));
      }
      case "cidr": {
        const b = z.object({ cidr: z.string().max(60).optional(), newPrefix: z.number().int().optional(), list: z.array(z.string().max(60)).max(64).optional(), hosts: z.number().optional(), reserved: z.number().int().min(0).max(8).optional() }).parse(body);
        return json({
          info: b.cidr ? describe(b.cidr) : null,
          subnets: b.cidr && b.newPrefix != null ? split(b.cidr, b.newPrefix) : null,
          overlaps: b.list ? findOverlaps(b.list.filter((x) => x.trim())) : null,
          prefixForHosts: b.hosts != null ? prefixForHosts(b.hosts, b.reserved ?? 2) : null,
        });
      }
      case "github-actions":
        return json({ output: generateGha({ ...GHA_DEFAULTS, ...(body as object) }) });
      case "azure-devops":
        return json({ output: generateAzdo({ ...AZDO_DEFAULTS, ...(body as object) }) });
      default:
        throw new AppError(`Unknown workbench tool “${tool}”.`, 404);
    }
  } catch (e) {
    if (e instanceof CidrError) throw new AppError(e.message);
    throw e;
  }
});
