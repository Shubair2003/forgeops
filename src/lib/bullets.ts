import { TAXONOMY } from "./jd";

/** A resume bullet that is backed by a verified project requirement. */
export type BulletSource = { requirementId: number; text: string; tags: string[]; projectTitle: string; projectSlug: string; requirementText: string };
export type BulletSuggestion = BulletSource & {
  /** True while the bullet still contains a [placeholder] for a number the user must measure. */
  needsNumbers: boolean;
  /** Job-description skill keys this bullet speaks to. */
  matched: string[];
};

const PLACEHOLDER = /\[[^\]]+\]/;

/**
 * Order bullets for a job. Bullets come only from requirements that are
 * verified (done, with evidence where required), so nothing here describes
 * work that has not been done. Numbers are never invented: bullets with
 * placeholders are flagged until the user replaces them with measurements.
 */
export function rankBullets(sources: BulletSource[], jdKeys: string[] = []): BulletSuggestion[] {
  const wanted = new Set(jdKeys);
  return sources
    .filter((s) => s.text.trim())
    .map((s) => {
      const keys = TAXONOMY.filter((e) => (e.tags ?? [e.key]).some((t) => s.tags.includes(t)) || s.tags.includes(e.key)).map((e) => e.key);
      return { ...s, needsNumbers: PLACEHOLDER.test(s.text), matched: keys.filter((k) => wanted.has(k)) };
    })
    .sort((a, b) => b.matched.length - a.matched.length || Number(a.needsNumbers) - Number(b.needsNumbers));
}
