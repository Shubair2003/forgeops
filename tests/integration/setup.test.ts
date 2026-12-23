import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { DB } from "@/db/client";
import * as s from "@/db/schema";
import { SETUP_KEY } from "@/lib/setup";
import { seedDatabase } from "@/seed/run";
import { listRoadmap, nextUp, skillAfter, skillStep } from "@/server/services/learning";
import { completeSetup, isSetupDone, skipSetup } from "@/server/services/setup";
import { freshDatabase } from "../helpers";

let db: DB;
let cleanup: () => void;
beforeAll(() => ({ db, cleanup } = freshDatabase()));
afterAll(() => cleanup());

const cert = (code: string) => db.select().from(s.certifications).where(eq(s.certifications.code, code)).get()!;

describe("a fresh install assumes nothing about its user", () => {
  it("has no certification passed, no goals, no salary and no role", () => {
    expect(db.select().from(s.certifications).all().filter((c) => c.status !== "planned")).toEqual([]);
    expect(db.select().from(s.careerGoals).all()).toEqual([]);
    expect(db.select().from(s.compensationRecords).all()).toEqual([]);
    const p = db.select().from(s.profile).get()!;
    expect([p.currentRole, p.targetRole, p.longTermGoal]).toEqual(["", "", ""]);
    expect(isSetupDone(db)).toBe(false);
  });

  it("opening an existing database marks it as already set up", () => {
    seedDatabase(db, { onlyIfEmpty: true }); // what opening the app does
    expect(db.select().from(s.meta).where(eq(s.meta.key, SETUP_KEY)).get()?.value).toBe("existing");
    db.delete(s.meta).where(eq(s.meta.key, SETUP_KEY)).run();
    seedDatabase(db); // a full re-seed too
    expect(db.select().from(s.meta).where(eq(s.meta.key, SETUP_KEY)).get()?.value).toBe("existing");
    db.delete(s.meta).where(eq(s.meta.key, SETUP_KEY)).run();
  });
});

describe("the welcome step", () => {
  const base = { name: "Asha", currentRole: "Support engineer", targetRole: "DevOps Engineer", weeklyStudyHours: 6, targetLpa: null, targetDate: null };

  it("will not record a certification as passed without a date", () => {
    const az900 = cert("AZ-900");
    expect(() => completeSetup({ ...base, certs: [{ id: az900.id, status: "passed", passedDate: null }] }, db)).toThrow(/date you passed AZ-900/);
    expect(() => completeSetup({ ...base, certs: [{ id: az900.id, status: "passed", passedDate: "2999-01-01" }] }, db)).toThrow(/future/);
    expect(cert("AZ-900").status).toBe("planned");
    expect(isSetupDone(db)).toBe(false);
  });

  it("saves the profile, certifications and an optional goal", () => {
    const az900 = cert("AZ-900");
    const az104 = cert("AZ-104");
    completeSetup({ ...base, targetLpa: 8, targetDate: "2030-01-31", certs: [{ id: az900.id, status: "passed", passedDate: "2026-03-10" }, { id: az104.id, status: "preparing", passedDate: null }] }, db);
    expect(cert("AZ-900")).toMatchObject({ status: "passed", passedDate: "2026-03-10" });
    expect(cert("AZ-104").status).toBe("preparing");
    expect(db.select().from(s.profile).get()).toMatchObject({ name: "Asha", targetRole: "DevOps Engineer", weeklyStudyHours: 6 });
    expect(db.select().from(s.careerGoals).all().map((g) => g.title)).toEqual(["DevOps Engineer offer at ₹8+ LPA"]);
    expect(db.select().from(s.compensationRecords).all().map((c) => [c.kind, c.fixedLpa])).toEqual([["target", 8]]);
    expect(isSetupDone(db)).toBe(true);
  });

  it("running it again does not duplicate the goal", () => {
    completeSetup({ ...base, targetLpa: 8, targetDate: null, certs: [] }, db);
    expect(db.select().from(s.careerGoals).all()).toHaveLength(1);
  });

  it("skipping marks it done without changing anything", () => {
    db.delete(s.meta).where(eq(s.meta.key, SETUP_KEY)).run();
    skipSetup(db);
    expect(db.select().from(s.meta).where(eq(s.meta.key, SETUP_KEY)).get()?.value).toBe("skipped");
  });
});

describe("what to learn next", () => {
  it("starts with the first skill that has no prerequisites, then continues the one under way", () => {
    let areas = listRoadmap(undefined, db);
    expect(nextUp(areas)).toMatchObject({ kind: "start", skill: { slug: "linux-filesystem-permissions" } });
    const net = areas.flatMap((a) => a.skills).find((x) => x.slug === "net-tcpip-osi")!;
    db.update(s.skills).set({ status: "practising" }).where(eq(s.skills.id, net.id)).run();
    areas = listRoadmap(undefined, db);
    expect(nextUp(areas)).toMatchObject({ kind: "continue", skill: { slug: "net-tcpip-osi" } });
    expect(skillAfter(areas, areas[0].skills[0].id)?.slug).toBe(areas[0].skills[1].slug);
  });

  it("maps every status to one of the three steps", () => {
    expect(["not_started", "learning", "practising", "assessment_pending", "needs_revision", "competent"].map((x) => skillStep(x as never))).toEqual(["learn", "learn", "practise", "prove", "prove", "done"]);
  });
});
