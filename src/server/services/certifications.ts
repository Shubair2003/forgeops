import { and, asc, desc, eq } from "drizzle-orm";
import { getDb, type DB } from "@/db/client";
import { assessmentAttempts, certDomains, certDomainSkills, certifications, CERT_STATUSES, questions, skills, type CertStatus, type SkillStatus } from "@/db/schema";
import { AppError, notFound } from "@/lib/errors";
import { isHttpUrl } from "@/lib/utils";
import { logActivity } from "./activity";

export type Certification = typeof certifications.$inferSelect;

export type DomainView = {
  id: number;
  name: string;
  weightMin: number | null;
  weightMax: number | null;
  skills: { id: number; slug: string; name: string; status: SkillStatus }[];
  competent: number;
  inProgress: number;
  total: number;
};
export type CertView = Certification & {
  domains: DomainView[];
  /** Domain coverage weighted by exam weight: share of mapped skills that are competent. Null when no domains are defined. */
  coverage: number | null;
  skillsCompetent: number;
  skillsTotal: number;
  questionCount: number;
  lastPractice: { id: number; percent: number; passed: boolean | null; finishedAt: string } | null;
};

export function listCertifications(db: DB = getDb()): CertView[] {
  const certs = db.select().from(certifications).orderBy(asc(certifications.position), asc(certifications.id)).all();
  const domains = db.select().from(certDomains).orderBy(asc(certDomains.position), asc(certDomains.id)).all();
  const links = db
    .select({ domainId: certDomainSkills.domainId, id: skills.id, slug: skills.slug, name: skills.name, status: skills.status })
    .from(certDomainSkills)
    .innerJoin(skills, eq(skills.id, certDomainSkills.skillId))
    .all();
  const questionSkillIds = db.select({ skillId: questions.skillId }).from(questions).all();

  return certs.map((cert) => {
    const views = domains
      .filter((d) => d.certificationId === cert.id)
      .map((d): DomainView => {
        const list = links.filter((l) => l.domainId === d.id).map(({ domainId: _d, ...s }) => s);
        return {
          id: d.id,
          name: d.name,
          weightMin: d.weightMin,
          weightMax: d.weightMax,
          skills: list,
          total: list.length,
          competent: list.filter((s) => s.status === "competent").length,
          inProgress: list.filter((s) => !["not_started", "competent"].includes(s.status)).length,
        };
      });
    let weighted = 0;
    let weights = 0;
    for (const d of views) {
      if (!d.total) continue;
      const w = d.weightMin != null && d.weightMax != null ? (d.weightMin + d.weightMax) / 2 : 1;
      weighted += w * (d.competent / d.total);
      weights += w;
    }
    const skillIds = new Set(views.flatMap((d) => d.skills.map((s) => s.id)));
    const last = db
      .select()
      .from(assessmentAttempts)
      .where(and(eq(assessmentAttempts.certificationId, cert.id), eq(assessmentAttempts.mode, "cert_practice")))
      .orderBy(desc(assessmentAttempts.id))
      .all()
      .find((a) => a.finishedAt);
    return {
      ...cert,
      domains: views,
      coverage: weights ? Math.round((weighted / weights) * 100) : null,
      skillsTotal: skillIds.size,
      skillsCompetent: [...skillIds].filter((id) => links.find((l) => l.id === id)?.status === "competent").length,
      questionCount: questionSkillIds.filter((q) => q.skillId && skillIds.has(q.skillId)).length,
      lastPractice: last ? { id: last.id, percent: Math.round(((last.score ?? 0) / (last.maxScore || 1)) * 100), passed: last.passed, finishedAt: last.finishedAt! } : null,
    };
  });
}

export function getCertification(code: string, db: DB = getDb()): CertView | null {
  return listCertifications(db).find((c) => c.code.toLowerCase() === code.toLowerCase()) ?? null;
}

export type CertInput = { status: CertStatus; examDate: string | null; passedDate: string | null; expiresDate: string | null; score: number | null; credentialUrl: string; studyGuideUrl: string; notes: string };

export function updateCertification(id: number, input: CertInput, db: DB = getDb()): void {
  const cert = db.select().from(certifications).where(eq(certifications.id, id)).get();
  if (!cert) throw notFound("Certification");
  if (!CERT_STATUSES.includes(input.status)) throw new AppError("Unknown certification status.");
  // A certification is only "passed" with a date: it is a fact, not an intention.
  if (input.status === "passed" && !input.passedDate) throw new AppError("Enter the date you passed. A certification cannot be marked passed without one.");
  if (input.status === "scheduled" && !input.examDate) throw new AppError("Enter the exam date to mark the exam as booked.");
  if (input.score != null && (input.score < 0 || input.score > 1000)) throw new AppError("Score must be between 0 and 1000.");
  if (input.credentialUrl && !isHttpUrl(input.credentialUrl)) throw new AppError("Credential link must be a full http(s) URL.");
  if (input.studyGuideUrl && !isHttpUrl(input.studyGuideUrl)) throw new AppError("Study guide link must be a full http(s) URL.");
  db.transaction((tx) => {
    tx.update(certifications)
      .set({ ...input, passedDate: input.status === "passed" ? input.passedDate : null, notes: input.notes.trim() })
      .where(eq(certifications.id, id))
      .run();
    if (cert.status !== input.status) logActivity(tx, { type: "certification", summary: `${cert.code}: ${cert.status} → ${input.status}`, refType: "certification", refId: id });
  });
}

export function addCertification(input: { code: string; name: string; provider: string }, db: DB = getDb()): Certification {
  const code = input.code.trim().toUpperCase();
  if (!/^[A-Z0-9][A-Z0-9-]{1,19}$/.test(code)) throw new AppError("Use a short exam code such as AZ-104 or CKA.");
  if (input.name.trim().length < 3) throw new AppError("Certification name is required.");
  if (db.select().from(certifications).where(eq(certifications.code, code)).get()) throw new AppError(`${code} is already being tracked.`);
  const position = db.select({ id: certifications.id }).from(certifications).all().length;
  return db.insert(certifications).values({ code, name: input.name.trim(), provider: input.provider.trim() || "Other", position }).returning().get();
}

export function addDomain(certificationId: number, input: { name: string; weightMin: number | null; weightMax: number | null }, db: DB = getDb()) {
  if (!db.select().from(certifications).where(eq(certifications.id, certificationId)).get()) throw notFound("Certification");
  const name = input.name.trim();
  if (name.length < 3) throw new AppError("Domain name must be at least 3 characters.");
  const { weightMin, weightMax } = input;
  if ((weightMin == null) !== (weightMax == null)) throw new AppError("Enter both weights or neither.");
  if (weightMin != null && weightMax != null && (weightMin < 0 || weightMax > 100 || weightMin > weightMax)) throw new AppError("Weights must be percentages with the minimum no larger than the maximum.");
  const position = db.select({ id: certDomains.id }).from(certDomains).where(eq(certDomains.certificationId, certificationId)).all().length;
  return db.insert(certDomains).values({ certificationId, name, weightMin, weightMax, position }).returning().get();
}

export function deleteDomain(domainId: number, db: DB = getDb()): void {
  db.delete(certDomains).where(eq(certDomains.id, domainId)).run();
}

export function linkDomainSkill(domainId: number, skillId: number, db: DB = getDb()): void {
  if (!db.select().from(certDomains).where(eq(certDomains.id, domainId)).get()) throw notFound("Domain");
  if (!db.select().from(skills).where(eq(skills.id, skillId)).get()) throw notFound("Skill");
  db.insert(certDomainSkills).values({ domainId, skillId }).onConflictDoNothing().run();
}

export function unlinkDomainSkill(domainId: number, skillId: number, db: DB = getDb()): void {
  db.delete(certDomainSkills)
    .where(and(eq(certDomainSkills.domainId, domainId), eq(certDomainSkills.skillId, skillId)))
    .run();
}
