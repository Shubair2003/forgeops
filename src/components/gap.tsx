import Link from "next/link";
import { Badge, type Tone } from "@/components/ui/primitives";

export type GapRowView = {
  key: string;
  label: string;
  preferred: boolean;
  mentions: number;
  level: "demonstrated" | "practised" | "learning" | "gap" | "untracked";
  proof: string[];
  next: { slug: string; name: string }[];
};
export type GapView = { rows: GapRowView[]; counts: Record<GapRowView["level"], number>; matchPercent: number; minYears: number | null };

const LEVEL: Record<GapRowView["level"], { label: string; tone: Tone }> = {
  demonstrated: { label: "Demonstrated", tone: "ok" },
  practised: { label: "Practised", tone: "accent" },
  learning: { label: "Learning", tone: "info" },
  gap: { label: "Gap", tone: "danger" },
  untracked: { label: "Not on your roadmap", tone: "neutral" },
};

/** Job requirements against evidence. Works in both server and client components. */
export function GapTable({ gap }: { gap: GapView }) {
  if (!gap.rows.length) return <p className="text-[13px] text-fg-muted">No known skills were recognised in this text. Check that the full description was pasted.</p>;
  return (
    <div data-testid="gap-analysis">
      <div className="mb-3 flex flex-wrap items-center gap-2 text-[12.5px] text-fg-muted">
        <Badge tone="ok">{gap.counts.demonstrated} demonstrated</Badge>
        <Badge tone="accent">{gap.counts.practised} practised</Badge>
        <Badge tone="info">{gap.counts.learning} learning</Badge>
        <Badge tone="danger">{gap.counts.gap} gaps</Badge>
        <Badge>{gap.counts.untracked} not tracked</Badge>
        <span title="Demonstrated counts 1, practised 0.6, learning 0.25, gaps 0. Preferred skills count half.">
          Evidence-backed match <span className="num font-semibold text-fg">{gap.matchPercent}%</span>
        </span>
        {gap.minYears != null ? <span>· asks for {gap.minYears}+ years</span> : null}
      </div>
      <div className="overflow-x-auto">
        <table className="tbl">
          <thead>
            <tr>
              <th>Skill in the job description</th>
              <th>Your evidence</th>
              <th>Based on</th>
              <th>Work on next</th>
            </tr>
          </thead>
          <tbody>
            {gap.rows.map((r) => (
              <tr key={r.key} data-level={r.level} data-skill={r.key}>
                <td className="whitespace-nowrap">
                  <span className="font-medium text-fg">{r.label}</span>
                  <span className="ml-2 text-[11.5px] text-fg-faint">
                    {r.mentions}× {r.preferred ? "· preferred" : ""}
                  </span>
                </td>
                <td>
                  <Badge tone={LEVEL[r.level].tone}>{LEVEL[r.level].label}</Badge>
                </td>
                <td className="text-[12.5px] text-fg-muted">{r.proof.length ? r.proof.join(" · ") : r.level === "untracked" ? "Add a skill for this if it keeps appearing in adverts." : "Nothing completed yet."}</td>
                <td className="text-[12.5px]">
                  {r.next.map((n, i) => (
                    <span key={n.slug}>
                      {i ? ", " : ""}
                      <Link href={`/learning/${n.slug}`} className="link">
                        {n.name}
                      </Link>
                    </span>
                  ))}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-[12px] text-fg-faint">Evidence means competent skills, completed labs and verified project requirements. What you have listed on your profile or resume is not counted.</p>
    </div>
  );
}

export type BulletView = { requirementId: number; text: string; tags: string[]; projectTitle: string; projectSlug: string; requirementText: string; needsNumbers: boolean; matched: string[] };
