import { notFound } from "@/lib/errors";
import { generateArchitectureDoc, generateReadme } from "@/lib/project-docs";
import { route } from "@/server/api";
import { getProject } from "@/server/services/projects";

type Ctx = { params: Promise<{ slug: string }> };

export const GET = route<Ctx>(async (request, { params }) => {
  const d = getProject((await params).slug);
  if (!d) throw notFound("Project");
  const p = d.project;
  const project = { title: p.title, summary: p.summary, whyItMatters: p.whyItMatters, stack: p.stack, repoUrl: p.repoUrl, liveUrl: p.liveUrl, architecture: p.architecture, implementation: p.implementation };
  const reqs = d.requirements.map((r) => ({ section: r.section, text: r.text, state: r.state }));
  const architecture = new URL(request.url).searchParams.get("file") === "architecture";
  const body = architecture ? generateArchitectureDoc(project, reqs) : generateReadme(project, reqs, d.milestones);
  return new Response(body, {
    headers: { "content-type": "text/markdown; charset=utf-8", "content-disposition": `attachment; filename="${architecture ? "ARCHITECTURE.md" : "README.md"}"`, "cache-control": "no-store" },
  });
});
