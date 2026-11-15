import type { RequirementSection } from "@/db/schema";

export type DocProject = {
  title: string;
  summary: string;
  whyItMatters: string;
  stack: string[];
  repoUrl: string;
  liveUrl: string;
  architecture: string;
  implementation: string;
};
export type DocRequirement = { section: RequirementSection; text: string; state: "verified" | "claimed" | "open" };
export type DocMilestone = { title: string; description: string; status: string };

const TODO = (what: string) => `> **TODO:** ${what}`;
const box = (state: DocRequirement["state"]) => (state === "verified" ? "x" : " ");

function checklist(reqs: DocRequirement[], section: RequirementSection): string {
  const rows = reqs.filter((r) => r.section === section);
  if (!rows.length) return TODO("List what applies to this project.");
  return rows.map((r) => `- [${box(r.state)}] ${r.text}`).join("\n");
}

/**
 * A README skeleton filled from what is recorded about the project. Checkboxes
 * reflect verified items only. Anything not yet known is left as an explicit
 * TODO so the document never claims work that has not been done.
 */
export function generateReadme(p: DocProject, reqs: DocRequirement[], milestones: DocMilestone[]): string {
  const repoName = p.repoUrl ? p.repoUrl.replace(/\/+$/, "").split("/").pop() : "<repository>";
  return `# ${p.title}

${p.summary || TODO("One paragraph: what this project is and what problem it solves.")}

${p.repoUrl ? `**Repository:** ${p.repoUrl}` : TODO("Add the repository URL.")}${p.liveUrl ? `  \n**Live:** ${p.liveUrl}` : ""}

## Why this project

${p.whyItMatters || TODO("Why you built it and what it demonstrates.")}

## Architecture

${p.architecture || TODO("Add a diagram and a short description of each component.")}

## Tech stack

${p.stack.length ? p.stack.map((s) => `- ${s}`).join("\n") : TODO("List the tools and services used.")}

## What it does

${checklist(reqs, "requirement")}

## Prerequisites

${TODO("List accounts, CLIs and versions needed. Example: Azure subscription, Azure CLI 2.x, Terraform >= 1.6.")}

## Quick start

\`\`\`bash
git clone ${p.repoUrl || "<repository-url>"}
cd ${repoName}
# TODO: the exact commands to deploy or run this project
\`\`\`

## Repository layout

\`\`\`text
TODO: paste the output of \`tree -L 2\` and add a one-line description per directory
\`\`\`

## Testing

${checklist(reqs, "testing")}

${TODO("Say how to run the tests locally and link a passing pipeline run.")}

## Security

${checklist(reqs, "security")}

## Cost and clean-up

${TODO("State what this costs to run and give the exact teardown commands.")}

## Results

${TODO("Add measured results and screenshots: pipeline duration, image size, dashboard, a successful run. Only numbers you measured.")}

## Roadmap

${milestones.length ? milestones.map((m) => `- [${m.status === "done" ? "x" : " "}] ${m.title}`).join("\n") : TODO("List what is done and what is next.")}

## What I learned

${TODO("Three to five specific lessons, including something that went wrong and how you fixed it.")}
`;
}

/** Architecture document skeleton in a lightweight decision-record style. */
export function generateArchitectureDoc(p: DocProject, reqs: DocRequirement[]): string {
  return `# ${p.title}: architecture

## Context

${p.summary || TODO("What this system is for and who uses it.")}

${TODO("Constraints that shaped the design: budget, time, skills being demonstrated.")}

## Overview

${p.architecture || TODO("Diagram plus a paragraph per component.")}

## Components

| Component | Responsibility | Technology |
|---|---|---|
| TODO | TODO | TODO |

## Request and deployment flow

${TODO("Describe one request end to end, and one change from commit to production.")}

## Decisions

Record each significant decision. An interviewer will ask why, and what you rejected.

### Decision 1: TODO title

- **Context:** TODO
- **Options considered:** TODO
- **Decision:** TODO
- **Consequences:** TODO

## Security

${checklist(reqs, "security")}

${TODO("Identity model, secret handling, network exposure.")}

## Reliability and operations

${TODO("How it is monitored, how a bad change is rolled back, what happens when a component fails.")}

## Cost

${TODO("What drives cost and how it is kept low.")}

## Known limitations and next steps

${TODO("Be honest about what this does not do. It shows judgement.")}
`;
}
