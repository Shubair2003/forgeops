import { daysBetween, relativeDay } from "./dates";

/**
 * Daily priority engine. Pure and deterministic: the same snapshot always
 * yields the same list, every suggestion carries the reason it was chosen,
 * and nothing is suggested that is not backed by a real open item.
 */
export type PriorityKind = "interview" | "followup" | "review" | "lab" | "assess" | "revision" | "weak" | "learn" | "project" | "cert" | "application" | "setup";

export type Priority = {
  /** Stable identity, used to avoid adding the same suggestion to a plan twice. */
  key: string;
  kind: PriorityKind;
  title: string;
  reason: string;
  href: string;
  score: number;
  minutes: number;
};

export type Snapshot = {
  today: string;
  dueQuestions: number;
  dueCategories: string[];
  upcomingInterviews: { applicationId: number; company: string; stage: string; date: string }[];
  followUps: { id: number; company: string; role: string; nextStep: string; nextActionDate: string }[];
  staleApplications: number;
  labsInProgress: { slug: string; title: string }[];
  recommendedLabs: { slug: string; title: string; estMinutes: number; forSkill: string }[];
  /** Skills whose completion criteria are all met but whose quiz is not yet passed. */
  readyForQuiz: { slug: string; name: string }[];
  /** Skills that satisfy the whole gate and only need to be marked competent. */
  gateReady: { slug: string; name: string }[];
  needsRevision: { slug: string; name: string }[];
  reviewDue: { slug: string; name: string; nextReviewAt: string }[];
  weak: { label: string; href: string; accuracy: number; reason: string }[];
  inProgressSkills: { slug: string; name: string; nextCriterion: string | null; criteriaDone: number; criteriaTotal: number }[];
  nextSkills: { slug: string; name: string; area: string }[];
  projectTasks: { projectSlug: string; projectTitle: string; taskTitle: string; dueDate: string | null; inProgress: boolean }[];
  activeProjects: number;
  certs: { code: string; examDate: string; weakestDomain: string | null }[];
  profileIncomplete: boolean;
};

export function buildPriorities(s: Snapshot): Priority[] {
  const out: Priority[] = [];

  for (const i of s.upcomingInterviews) {
    const days = daysBetween(s.today, i.date.slice(0, 10));
    if (days < 0 || days > 7) continue;
    out.push({
      key: `interview:${i.applicationId}:${i.date}`,
      kind: "interview",
      title: `Prepare for ${i.stage} at ${i.company}`,
      reason: `Interview ${relativeDay(i.date.slice(0, 10), s.today)}. Review the job description gaps and run a mock interview.`,
      href: `/career/applications/${i.applicationId}`,
      // 86 to 100: an interview this week always outranks routine follow-ups.
      score: 100 - days * 2,
      minutes: 60,
    });
  }

  for (const c of s.certs) {
    const days = daysBetween(s.today, c.examDate);
    if (days < 0 || days > 30) continue;
    out.push({
      key: `cert:${c.code}`,
      kind: "cert",
      title: `${c.code} exam ${relativeDay(c.examDate, s.today)}`,
      reason: c.weakestDomain ? `Lowest coverage: “${c.weakestDomain}”. Work on that domain first.` : "Run a practice assessment to find gaps.",
      href: `/certifications/${c.code.toLowerCase()}`,
      score: 92 - days,
      minutes: 60,
    });
  }

  for (const f of s.followUps) {
    const overdue = daysBetween(f.nextActionDate, s.today);
    out.push({
      key: `followup:${f.id}:${f.nextActionDate}`,
      kind: "followup",
      title: `${f.company}: ${f.nextStep || "follow up"}`,
      reason: overdue > 0 ? `Was due ${overdue} ${overdue === 1 ? "day" : "days"} ago (${f.role}).` : `Due today (${f.role}).`,
      href: `/career/applications/${f.id}`,
      score: 80 + Math.min(overdue, 5),
      minutes: 15,
    });
  }

  if (s.dueQuestions > 0) {
    out.push({
      key: `review:${s.today}`,
      kind: "review",
      title: `Review ${s.dueQuestions} due ${s.dueQuestions === 1 ? "question" : "questions"}`,
      reason: `Spaced repetition is due${s.dueCategories.length ? ` in ${s.dueCategories.slice(0, 3).join(", ")}` : ""}. Skipping reviews is how answers fade before interviews.`,
      href: "/interview/start?mode=review",
      score: 80 + Math.min(s.dueQuestions, 10),
      minutes: Math.min(45, Math.max(5, s.dueQuestions * 2)),
    });
  }

  for (const l of s.labsInProgress) {
    out.push({ key: `lab:${l.slug}`, kind: "lab", title: `Finish lab: ${l.title}`, reason: "You started this lab and have not completed it.", href: `/labs/${l.slug}`, score: 76, minutes: 45 });
  }

  for (const g of s.gateReady) {
    out.push({ key: `gate:${g.slug}`, kind: "assess", title: `Mark “${g.name}” competent`, reason: "Criteria, quiz and lab requirements are all met.", href: `/learning/${g.slug}`, score: 74, minutes: 2 });
  }

  for (const q of s.readyForQuiz) {
    out.push({ key: `quiz:${q.slug}`, kind: "assess", title: `Take the skill quiz: ${q.name}`, reason: "Every completion criterion is ticked. The quiz is what stands between you and competent.", href: `/learning/${q.slug}`, score: 72, minutes: 20 });
  }

  for (const r of s.needsRevision) {
    out.push({ key: `revise:${r.slug}`, kind: "revision", title: `Revise: ${r.name}`, reason: "Marked as needs revision. Re-read your notes, redo a lab step, then retake the quiz.", href: `/learning/${r.slug}`, score: 70, minutes: 30 });
  }

  for (const w of s.weak.slice(0, 3)) {
    out.push({ key: `weak:${w.label}`, kind: "weak", title: `Strengthen weak area: ${w.label}`, reason: `${w.reason}.`, href: w.href, score: 68 - Math.round(w.accuracy * 10), minutes: 25 });
  }

  for (const r of s.reviewDue) {
    const overdue = daysBetween(r.nextReviewAt, s.today);
    out.push({ key: `skillreview:${r.slug}`, kind: "revision", title: `Scheduled revision: ${r.name}`, reason: overdue > 0 ? `Revision was due ${overdue} ${overdue === 1 ? "day" : "days"} ago.` : "Revision is due today.", href: `/learning/${r.slug}`, score: 64 + Math.min(overdue, 4), minutes: 20 });
  }

  for (const sk of s.inProgressSkills.slice(0, 3)) {
    out.push({
      key: `skill:${sk.slug}`,
      kind: "learn",
      title: `Continue: ${sk.name}`,
      reason: sk.nextCriterion ? `Next on its checklist (${sk.criteriaDone} of ${sk.criteriaTotal} done): ${sk.nextCriterion}` : "Every checklist item is ticked. Finish it on the skill page.",
      href: `/learning/${sk.slug}`,
      score: 60,
      minutes: 45,
    });
  }

  for (const t of s.projectTasks.slice(0, 3)) {
    const days = t.dueDate ? daysBetween(s.today, t.dueDate) : null;
    const urgency = days == null ? 0 : days < 0 ? 20 : days <= 7 ? 10 : 0;
    out.push({
      key: `task:${t.projectSlug}:${t.taskTitle}`,
      kind: "project",
      title: `${t.projectTitle}: ${t.taskTitle}`,
      reason: `${t.inProgress ? "In progress" : "Next unblocked task"}${days == null ? "" : days < 0 ? `, overdue by ${-days} ${days === -1 ? "day" : "days"}` : `, due ${relativeDay(t.dueDate!, s.today)}`}.`,
      href: `/projects/${t.projectSlug}?tab=plan`,
      score: (t.inProgress ? 58 : 55) + urgency,
      minutes: 60,
    });
  }

  for (const l of s.recommendedLabs.slice(0, 2)) {
    out.push({ key: `startlab:${l.slug}`, kind: "lab", title: `Do lab: ${l.title}`, reason: `Hands-on practice for “${l.forSkill}”, which has no completed lab yet.`, href: `/labs/${l.slug}`, score: 54, minutes: l.estMinutes });
  }

  // Only suggest starting something new when little is already in flight.
  if (s.inProgressSkills.length < 3) {
    for (const n of s.nextSkills.slice(0, 3 - s.inProgressSkills.length)) {
      out.push({ key: `start:${n.slug}`, kind: "learn", title: `Start: ${n.name}`, reason: `Next on the roadmap in ${n.area}. Its prerequisites are in place.`, href: `/learning/${n.slug}`, score: 46, minutes: 45 });
    }
  }

  if (s.activeProjects === 0) {
    out.push({ key: "setup:project", kind: "project", title: "Start a flagship portfolio project", reason: "No project is active. Interviewers ask for work they can inspect.", href: "/projects", score: 44, minutes: 30 });
  }

  if (s.staleApplications > 0) {
    out.push({
      key: `stale:${s.today}`,
      kind: "application",
      title: `Chase or close ${s.staleApplications} quiet ${s.staleApplications === 1 ? "application" : "applications"}`,
      reason: "Applied two or more weeks ago with no response and no next action set.",
      href: "/career/applications?status=applied",
      score: 40,
      minutes: 15,
    });
  }

  if (s.profileIncomplete) {
    out.push({ key: "setup:profile", kind: "setup", title: "Complete your profile", reason: "Name, location or weekly study hours are missing. Study hours set your weekly target.", href: "/settings", score: 30, minutes: 5 });
  }

  return out.sort((a, b) => b.score - a.score || a.title.localeCompare(b.title));
}
