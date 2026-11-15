import type { ExtractedSkill } from "@/db/schema";

/**
 * Skill taxonomy used to read job descriptions. Each entry maps wording found
 * in adverts to roadmap skills (by slug), roadmap areas (by slug) and the tags
 * used on project requirements, so a job can be compared with evidence.
 */
export type TaxonomyEntry = {
  key: string;
  label: string;
  aliases: string[];
  /** Roadmap area slugs whose skills count toward this entry. */
  areas?: string[];
  /** Individual skill slugs that count toward this entry. */
  skills?: string[];
  /** Project requirement tags that count as evidence. Defaults to [key]. */
  tags?: string[];
};

export const TAXONOMY: TaxonomyEntry[] = [
  { key: "azure", label: "Azure", aliases: ["azure", "microsoft azure"], areas: ["azure-admin"] },
  { key: "aws", label: "AWS", aliases: ["aws", "amazon web services", "ec2", "s3"], areas: ["aws"] },
  { key: "gcp", label: "Google Cloud", aliases: ["gcp", "google cloud", "gke"], skills: ["aws-azure-mapping"] },
  { key: "terraform", label: "Terraform", aliases: ["terraform", "opentofu"], areas: ["terraform"] },
  { key: "iac", label: "Infrastructure as code", aliases: ["infrastructure as code", "iac", "bicep", "arm templates", "arm template", "cloudformation", "pulumi"], areas: ["terraform"], skills: ["az-cli-arm-bicep"], tags: ["terraform"] },
  { key: "ansible", label: "Ansible / configuration management", aliases: ["ansible", "chef", "puppet", "configuration management"] },
  { key: "kubernetes", label: "Kubernetes", aliases: ["kubernetes", "k8s", "openshift"], areas: ["kubernetes"] },
  { key: "aks", label: "AKS", aliases: ["aks", "azure kubernetes service"], areas: ["aks"] },
  { key: "eks", label: "EKS", aliases: ["eks", "elastic kubernetes service"] },
  { key: "docker", label: "Docker / containers", aliases: ["docker", "containers", "containerization", "containerisation", "containerized", "containerised"], areas: ["docker"] },
  { key: "helm", label: "Helm", aliases: ["helm"], areas: ["helm"] },
  { key: "gitops", label: "GitOps / Argo CD", aliases: ["gitops", "argo cd", "argocd", "flux", "fluxcd"], skills: ["helm-release-management"] },
  { key: "cicd", label: "CI/CD", aliases: ["ci/cd", "cicd", "ci cd", "ci-cd", "continuous integration", "continuous delivery", "continuous deployment", "build pipelines", "release pipelines", "pipelines"], areas: ["github-actions", "azure-devops"] },
  { key: "azure-devops", label: "Azure DevOps", aliases: ["azure devops", "azure pipelines", "ado"], areas: ["azure-devops"], tags: ["azure-devops", "cicd"] },
  { key: "github-actions", label: "GitHub Actions", aliases: ["github actions", "github action"], areas: ["github-actions"] },
  { key: "jenkins", label: "Jenkins", aliases: ["jenkins"] },
  { key: "gitlab", label: "GitLab CI", aliases: ["gitlab ci", "gitlab"] },
  { key: "git", label: "Git", aliases: ["git", "github", "bitbucket", "version control", "source control"], areas: ["git"] },
  { key: "linux", label: "Linux", aliases: ["linux", "unix", "rhel", "red hat", "ubuntu", "centos"], areas: ["linux"] },
  { key: "bash", label: "Bash / shell", aliases: ["bash", "shell scripting", "shell script", "shell scripts", "shell"], skills: ["bash-scripting", "bash-text-processing"] },
  { key: "python", label: "Python", aliases: ["python"], skills: ["python-fundamentals", "python-automation"] },
  { key: "powershell", label: "PowerShell", aliases: ["powershell"] },
  { key: "networking", label: "Networking", aliases: ["networking", "tcp/ip", "dns", "load balancer", "load balancers", "load balancing", "vpn", "firewall", "firewalls", "vnet", "vpc", "subnet", "subnets"], areas: ["networking"], skills: ["az-networking"] },
  { key: "monitoring", label: "Monitoring / observability", aliases: ["monitoring", "observability", "prometheus", "grafana", "datadog", "new relic", "dynatrace", "elk", "splunk", "azure monitor", "cloudwatch", "alerting", "log analytics"], areas: ["observability"] },
  { key: "security", label: "Security / DevSecOps", aliases: ["devsecops", "security", "vulnerability", "sast", "dast", "sonarqube", "trivy", "key vault", "secrets management", "compliance"], areas: ["security"] },
  { key: "iam", label: "IAM / RBAC", aliases: ["iam", "rbac", "identity", "entra", "entra id", "active directory", "azure ad"], skills: ["az-identity-governance", "sec-iam-least-privilege", "aws-iam"], tags: ["security"] },
  { key: "sre", label: "SRE and incident practice", aliases: ["sre", "site reliability", "slo", "slos", "sla", "incident management", "on-call", "on call", "postmortem", "rca", "root cause analysis"], skills: ["obs-slo-incident", "linux-troubleshooting"], tags: ["monitoring"] },
  { key: "dr", label: "Backup and disaster recovery", aliases: ["disaster recovery", "backup", "backups", "site recovery", "high availability", "failover"], skills: ["az-monitor-backup"] },
  { key: "registry", label: "Artifact and image registries", aliases: ["nexus", "artifactory", "acr", "ecr", "container registry", "artifact"], skills: ["docker-security-registries", "azdo-repos-boards-artifacts"], tags: ["docker"] },
  { key: "databases", label: "Databases", aliases: ["sql", "postgresql", "postgres", "mysql", "mongodb", "database", "databases", "redis", "cosmos db"] },
  { key: "serverless", label: "Serverless", aliases: ["serverless", "lambda", "azure functions", "logic apps"] },
  { key: "webservers", label: "Web servers and proxies", aliases: ["nginx", "apache", "tomcat", "iis", "haproxy"] },
  { key: "programming", label: "Application programming", aliases: ["java", "golang", "node.js", "nodejs", ".net", "c#", "javascript", "typescript"] },
  { key: "cost", label: "Cost optimisation", aliases: ["cost optimization", "cost optimisation", "finops", "cost management"] },
  { key: "agile", label: "Agile delivery", aliases: ["agile", "scrum", "jira", "kanban"] },
];

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const MATCHERS = TAXONOMY.map((entry) => ({
  entry,
  // Lookarounds stop "git" matching inside "github" and "ado" inside "avocado".
  re: new RegExp(`(?<![a-z0-9+#.])(?:${entry.aliases.map(escape).join("|")})(?![a-z0-9+#])`, "gi"),
}));

const PREFERRED_HEADING = /\b(nice[- ]to[- ]have|good[- ]to[- ]have|preferred|bonus|desirable|optional|added advantage|plus points?)\b/i;
const REQUIRED_HEADING = /\b(requirements?|required|must[- ]have|mandatory|responsibilit(?:y|ies)|qualifications?|key skills|what you(?:'ll| will)|essential)\b/i;

export type JdAnalysis = { skills: ExtractedSkill[]; minYears: number | null };

/**
 * Find known skills in a job description. A skill is "preferred" only when
 * every mention sits under a nice-to-have style heading.
 */
export function extractSkills(text: string): JdAnalysis {
  const counts = new Map<string, { count: number; required: number }>();
  let preferredSection = false;
  for (const rawLine of text.replace(/\r\n/g, "\n").split("\n")) {
    const line = rawLine.trim();
    if (!line) continue;
    const headingLike = line.length <= 70 || line.endsWith(":");
    if (headingLike && PREFERRED_HEADING.test(line)) preferredSection = true;
    else if (headingLike && REQUIRED_HEADING.test(line)) preferredSection = false;
    // A single line can also say "X is a plus".
    const inlinePreferred = /\b(is a plus|a plus|nice to have|good to have|preferred|advantage)\b/i.test(line);
    for (const { entry, re } of MATCHERS) {
      const matches = line.match(re);
      if (!matches) continue;
      const c = counts.get(entry.key) ?? { count: 0, required: 0 };
      c.count += matches.length;
      if (!preferredSection && !inlinePreferred) c.required += matches.length;
      counts.set(entry.key, c);
    }
  }
  const skills: ExtractedSkill[] = TAXONOMY.filter((e) => counts.has(e.key))
    .map((e) => {
      const c = counts.get(e.key)!;
      return { key: e.key, label: e.label, count: c.count, preferred: c.required === 0 };
    })
    .sort((a, b) => Number(a.preferred) - Number(b.preferred) || b.count - a.count);

  // Experience: take the largest stated minimum ("5+ years overall, 2+ in Kubernetes" → 5).
  let minYears: number | null = null;
  const yearsRe = /(\d{1,2})\s*(?:\+|plus)?\s*(?:(?:-|–|to)\s*\d{1,2}\s*\+?\s*)?(?:years?|yrs?)\b/gi;
  let m: RegExpExecArray | null;
  while ((m = yearsRe.exec(text))) {
    const n = Number(m[1]);
    if (n > 0 && n <= 30) minYears = minYears == null ? n : Math.max(minYears, n);
  }
  return { skills, minYears };
}

export function taxonomyEntry(key: string): TaxonomyEntry | undefined {
  return TAXONOMY.find((e) => e.key === key);
}
