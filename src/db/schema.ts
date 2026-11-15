/**
 * ForgeOps unified schema (SQLite via Drizzle).
 *
 * Conventions
 * - Dates are ISO strings: `YYYY-MM-DD` for calendar dates, full ISO-8601 for timestamps.
 * - Seeded content rows carry a stable `slug` so the seed can upsert content
 *   without touching user state (status, notes, attempts, evidence).
 * - User state is never stored in two places: readiness, scores and weak areas
 *   are derived from attempts, checklists and evidence.
 */
import { index, integer, primaryKey, real, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

const id = () => integer("id").primaryKey({ autoIncrement: true });
const bool = (name: string) => integer(name, { mode: "boolean" });
const json = <T>(name: string) => text(name, { mode: "json" }).$type<T>();

/* ----------------------------------------------------------------------------
 * Enumerations (single source of truth for validation and UI)
 * ------------------------------------------------------------------------- */
export const SKILL_STATUSES = [
  "not_started",
  "learning",
  "practising",
  "assessment_pending",
  "competent",
  "needs_revision",
] as const;
export type SkillStatus = (typeof SKILL_STATUSES)[number];

export const SKILL_LEVELS = ["beginner", "intermediate", "advanced"] as const;
export type SkillLevel = (typeof SKILL_LEVELS)[number];

export const DIFFICULTIES = ["easy", "medium", "hard"] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];

export const QUESTION_TYPES = ["mcq", "scenario", "written", "behavioural"] as const;
export type QuestionType = (typeof QUESTION_TYPES)[number];

export const QUESTION_CATEGORIES = [
  "linux",
  "networking",
  "azure",
  "aws",
  "git",
  "cicd",
  "terraform",
  "docker",
  "kubernetes",
  "aks",
  "security",
  "troubleshooting",
  "system-design",
  "behavioural",
] as const;
export type QuestionCategory = (typeof QUESTION_CATEGORIES)[number];

export const ANSWER_RESULTS = ["correct", "partial", "wrong", "skipped"] as const;
export type AnswerResult = (typeof ANSWER_RESULTS)[number];

export const ASSESSMENT_MODES = ["practice", "review", "timed", "mock", "skill_quiz", "cert_practice"] as const;
export type AssessmentMode = (typeof ASSESSMENT_MODES)[number];

export const LAB_CATEGORIES = ["linux", "networking", "git", "docker", "terraform", "azure", "kubernetes", "cicd", "monitoring", "other"] as const;
export type LabCategory = (typeof LAB_CATEGORIES)[number];

export const LAB_ATTEMPT_STATUSES = ["in_progress", "completed", "abandoned"] as const;
export type LabAttemptStatus = (typeof LAB_ATTEMPT_STATUSES)[number];

export const PROJECT_STATUSES = ["planned", "active", "paused", "completed"] as const;
export type ProjectStatus = (typeof PROJECT_STATUSES)[number];

export const REQUIREMENT_SECTIONS = ["requirement", "testing", "security", "documentation", "rubric"] as const;
export type RequirementSection = (typeof REQUIREMENT_SECTIONS)[number];

export const WORK_STATUSES = ["todo", "in_progress", "done"] as const;
export type WorkStatus = (typeof WORK_STATUSES)[number];

export const APPLICATION_STATUSES = [
  "wishlist",
  "applied",
  "screening",
  "interview",
  "offer",
  "accepted",
  "rejected",
  "withdrawn",
  "no_response",
  "skipped",
] as const;
export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];

export const COMPANY_TYPES = ["product", "gcc", "service", "consulting", "startup", "other"] as const;
export type CompanyType = (typeof COMPANY_TYPES)[number];

export const CERT_STATUSES = ["planned", "preparing", "scheduled", "passed", "expired"] as const;
export type CertStatus = (typeof CERT_STATUSES)[number];

export const GOAL_STATUSES = ["active", "achieved", "dropped"] as const;
export type GoalStatus = (typeof GOAL_STATUSES)[number];

/* ----------------------------------------------------------------------------
 * Profile and settings
 * ------------------------------------------------------------------------- */
export const profile = sqliteTable("profile", {
  id: integer("id").primaryKey(), // always 1
  name: text("name").notNull().default(""),
  currentRole: text("current_role").notNull().default(""),
  employer: text("employer").notNull().default(""),
  targetRole: text("target_role").notNull().default(""),
  location: text("location").notNull().default(""),
  primaryCloud: text("primary_cloud").notNull().default("Azure"),
  secondaryClouds: json<string[]>("secondary_clouds").notNull().default([]),
  careerStart: text("career_start"), // YYYY-MM-DD
  weeklyStudyHours: real("weekly_study_hours").notNull().default(8),
  noticePeriodDays: integer("notice_period_days"),
  longTermGoal: text("long_term_goal").notNull().default(""),
  focusCategoryId: integer("focus_category_id"),
  updatedAt: text("updated_at").notNull(),
});

export const aiSettings = sqliteTable("ai_settings", {
  id: integer("id").primaryKey(), // always 1
  enabled: bool("enabled").notNull().default(false),
  provider: text("provider").notNull().default("anthropic"),
  model: text("model").notNull().default(""),
  baseUrl: text("base_url").notNull().default(""),
  /** AES-256-GCM ciphertext (iv:tag:data, base64). Never exported, never sent to the browser. */
  apiKeyEnc: text("api_key_enc"),
  updatedAt: text("updated_at").notNull(),
});

/* ----------------------------------------------------------------------------
 * Learning engine
 * ------------------------------------------------------------------------- */
export const roadmaps = sqliteTable("roadmaps", {
  id: id(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  isDefault: bool("is_default").notNull().default(false),
  createdAt: text("created_at").notNull(),
});

export const categories = sqliteTable(
  "categories",
  {
    id: id(),
    roadmapId: integer("roadmap_id")
      .notNull()
      .references(() => roadmaps.id, { onDelete: "cascade" }),
    slug: text("slug").notNull().unique(),
    name: text("name").notNull(),
    description: text("description").notNull().default(""),
    position: integer("position").notNull().default(0),
  },
  (t) => [index("categories_roadmap_idx").on(t.roadmapId)],
);

export const skills = sqliteTable(
  "skills",
  {
    id: id(),
    categoryId: integer("category_id")
      .notNull()
      .references(() => categories.id, { onDelete: "cascade" }),
    slug: text("slug").notNull().unique(),
    name: text("name").notNull(),
    level: text("level").$type<SkillLevel>().notNull().default("beginner"),
    description: text("description").notNull().default(""),
    objectives: json<string[]>("objectives").notNull().default([]),
    position: integer("position").notNull().default(0),
    isCustom: bool("is_custom").notNull().default(false),
    // --- user state ---
    status: text("status").$type<SkillStatus>().notNull().default("not_started"),
    selfRating: integer("self_rating").notNull().default(0), // 0-5, self-assessed
    notes: text("notes").notNull().default(""),
    statusChangedAt: text("status_changed_at"),
    lastPractisedAt: text("last_practised_at"),
    lastReviewedAt: text("last_reviewed_at"),
    nextReviewAt: text("next_review_at"), // YYYY-MM-DD
    reviewIntervalDays: integer("review_interval_days").notNull().default(0),
    createdAt: text("created_at").notNull(),
  },
  (t) => [index("skills_category_idx").on(t.categoryId), index("skills_status_idx").on(t.status)],
);

export const skillPrerequisites = sqliteTable(
  "skill_prerequisites",
  {
    skillId: integer("skill_id")
      .notNull()
      .references(() => skills.id, { onDelete: "cascade" }),
    prerequisiteId: integer("prerequisite_id")
      .notNull()
      .references(() => skills.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.skillId, t.prerequisiteId] })],
);

/** Measurable completion criteria. A skill cannot be marked competent until all are met. */
export const skillCriteria = sqliteTable(
  "skill_criteria",
  {
    id: id(),
    skillId: integer("skill_id")
      .notNull()
      .references(() => skills.id, { onDelete: "cascade" }),
    text: text("text").notNull(),
    position: integer("position").notNull().default(0),
    done: bool("done").notNull().default(false),
    doneAt: text("done_at"),
    evidenceNote: text("evidence_note").notNull().default(""),
  },
  (t) => [index("criteria_skill_idx").on(t.skillId)],
);

export const resources = sqliteTable(
  "resources",
  {
    id: id(),
    skillId: integer("skill_id")
      .notNull()
      .references(() => skills.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    url: text("url").notNull().default(""),
    kind: text("kind").notNull().default("docs"), // docs | course | video | book | article | practice
    completed: bool("completed").notNull().default(false),
    completedAt: text("completed_at"),
    notes: text("notes").notNull().default(""),
  },
  (t) => [index("resources_skill_idx").on(t.skillId)],
);

/** Learning milestones and assignments attached to a skill. */
export const learningMilestones = sqliteTable(
  "learning_milestones",
  {
    id: id(),
    skillId: integer("skill_id")
      .notNull()
      .references(() => skills.id, { onDelete: "cascade" }),
    kind: text("kind").$type<"assignment" | "milestone">().notNull().default("assignment"),
    title: text("title").notNull(),
    description: text("description").notNull().default(""),
    status: text("status").$type<WorkStatus>().notNull().default("todo"),
    dueDate: text("due_date"),
    completedAt: text("completed_at"),
    submission: text("submission").notNull().default(""), // link or notes proving the work
  },
  (t) => [index("lm_skill_idx").on(t.skillId)],
);

export const certifications = sqliteTable("certifications", {
  id: id(),
  code: text("code").notNull().unique(),
  name: text("name").notNull(),
  provider: text("provider").notNull().default("Microsoft"),
  status: text("status").$type<CertStatus>().notNull().default("planned"),
  examDate: text("exam_date"),
  passedDate: text("passed_date"),
  expiresDate: text("expires_date"),
  score: integer("score"),
  credentialUrl: text("credential_url").notNull().default(""),
  studyGuideUrl: text("study_guide_url").notNull().default(""),
  notes: text("notes").notNull().default(""),
  position: integer("position").notNull().default(0),
});

export const certDomains = sqliteTable(
  "cert_domains",
  {
    id: id(),
    certificationId: integer("certification_id")
      .notNull()
      .references(() => certifications.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    weightMin: integer("weight_min"),
    weightMax: integer("weight_max"),
    position: integer("position").notNull().default(0),
  },
  (t) => [index("cert_domains_cert_idx").on(t.certificationId)],
);

export const certDomainSkills = sqliteTable(
  "cert_domain_skills",
  {
    domainId: integer("domain_id")
      .notNull()
      .references(() => certDomains.id, { onDelete: "cascade" }),
    skillId: integer("skill_id")
      .notNull()
      .references(() => skills.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.domainId, t.skillId] })],
);

/* ----------------------------------------------------------------------------
 * Lab engine
 * ------------------------------------------------------------------------- */
export type LabStep = { title: string; body: string; commands?: string[] };
export type LabCheck = { id: string; text: string; command?: string };
export type LabTrouble = { problem: string; fix: string };

export const labs = sqliteTable("labs", {
  id: id(),
  slug: text("slug").notNull().unique(),
  title: text("title").notNull(),
  category: text("category").$type<LabCategory>().notNull(),
  difficulty: text("difficulty").$type<Difficulty>().notNull().default("easy"),
  estMinutes: integer("est_minutes").notNull().default(60),
  summary: text("summary").notNull().default(""),
  prerequisites: json<string[]>("prerequisites").notNull().default([]),
  objectives: json<string[]>("objectives").notNull().default([]),
  tools: json<string[]>("tools").notNull().default([]),
  steps: json<LabStep[]>("steps").notNull().default([]),
  expectedResults: json<string[]>("expected_results").notNull().default([]),
  validation: json<LabCheck[]>("validation").notNull().default([]),
  troubleshooting: json<LabTrouble[]>("troubleshooting").notNull().default([]),
  /** Empty when the lab is free and local. Otherwise states what costs money and how to clean up. */
  costNote: text("cost_note").notNull().default(""),
  runsLocally: bool("runs_locally").notNull().default(true),
  isCustom: bool("is_custom").notNull().default(false),
  position: integer("position").notNull().default(0),
  createdAt: text("created_at").notNull(),
});

export const labSkills = sqliteTable(
  "lab_skills",
  {
    labId: integer("lab_id")
      .notNull()
      .references(() => labs.id, { onDelete: "cascade" }),
    skillId: integer("skill_id")
      .notNull()
      .references(() => skills.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.labId, t.skillId] })],
);

export const labPrerequisites = sqliteTable(
  "lab_prerequisites",
  {
    labId: integer("lab_id")
      .notNull()
      .references(() => labs.id, { onDelete: "cascade" }),
    requiredLabId: integer("required_lab_id")
      .notNull()
      .references(() => labs.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.labId, t.requiredLabId] })],
);

export const labAttempts = sqliteTable(
  "lab_attempts",
  {
    id: id(),
    labId: integer("lab_id")
      .notNull()
      .references(() => labs.id, { onDelete: "cascade" }),
    status: text("status").$type<LabAttemptStatus>().notNull().default("in_progress"),
    startedAt: text("started_at").notNull(),
    completedAt: text("completed_at"),
    durationMinutes: integer("duration_minutes"),
    stepsDone: json<number[]>("steps_done").notNull().default([]),
    checklist: json<Record<string, boolean>>("checklist").notNull().default({}),
    reflection: text("reflection").notNull().default(""),
    selfRating: integer("self_rating"), // 1-5: how well could I repeat this unaided?
    notes: text("notes").notNull().default(""),
  },
  (t) => [index("lab_attempts_lab_idx").on(t.labId)],
);

/* ----------------------------------------------------------------------------
 * Portfolio project factory
 * ------------------------------------------------------------------------- */
export const projects = sqliteTable("projects", {
  id: id(),
  slug: text("slug").notNull().unique(),
  title: text("title").notNull(),
  summary: text("summary").notNull().default(""),
  kind: text("kind").$type<"flagship" | "suggested" | "custom">().notNull().default("custom"),
  status: text("status").$type<ProjectStatus>().notNull().default("planned"),
  repoUrl: text("repo_url").notNull().default(""),
  liveUrl: text("live_url").notNull().default(""),
  architecture: text("architecture").notNull().default(""), // markdown
  implementation: text("implementation").notNull().default(""), // markdown
  stack: json<string[]>("stack").notNull().default([]),
  whyItMatters: text("why_it_matters").notNull().default(""),
  targetDate: text("target_date"),
  startedAt: text("started_at"),
  completedAt: text("completed_at"),
  position: integer("position").notNull().default(0),
  createdAt: text("created_at").notNull(),
});

export const projectRequirements = sqliteTable(
  "project_requirements",
  {
    id: id(),
    projectId: integer("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    key: text("key"), // stable key for seeded rows (unique per project)
    section: text("section").$type<RequirementSection>().notNull().default("requirement"),
    text: text("text").notNull(),
    weight: integer("weight").notNull().default(1),
    requiresEvidence: bool("requires_evidence").notNull().default(false),
    /** "repo_url" | "all_milestones": verified from project data, not from a checkbox. */
    autoKey: text("auto_key"),
    /** Resume phrasing of this requirement. Only offered once the row is verified. */
    bullet: text("bullet").notNull().default(""),
    tags: json<string[]>("tags").notNull().default([]),
    done: bool("done").notNull().default(false),
    doneAt: text("done_at"),
    position: integer("position").notNull().default(0),
  },
  (t) => [index("req_project_idx").on(t.projectId)],
);

export const projectMilestones = sqliteTable(
  "project_milestones",
  {
    id: id(),
    projectId: integer("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    key: text("key"),
    title: text("title").notNull(),
    description: text("description").notNull().default(""),
    status: text("status").$type<WorkStatus>().notNull().default("todo"),
    dueDate: text("due_date"),
    completedAt: text("completed_at"),
    position: integer("position").notNull().default(0),
  },
  (t) => [index("pm_project_idx").on(t.projectId)],
);

/** Which labs build toward which project milestone. Completing the lab adds evidence to the milestone. */
export const milestoneLabs = sqliteTable(
  "milestone_labs",
  {
    milestoneId: integer("milestone_id")
      .notNull()
      .references(() => projectMilestones.id, { onDelete: "cascade" }),
    labId: integer("lab_id")
      .notNull()
      .references(() => labs.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.milestoneId, t.labId] })],
);

export const tasks = sqliteTable(
  "tasks",
  {
    id: id(),
    projectId: integer("project_id").references(() => projects.id, { onDelete: "cascade" }),
    milestoneId: integer("milestone_id").references(() => projectMilestones.id, { onDelete: "set null" }),
    skillId: integer("skill_id").references(() => skills.id, { onDelete: "set null" }),
    key: text("key"),
    title: text("title").notNull(),
    details: text("details").notNull().default(""), // implementation instructions (markdown)
    status: text("status").$type<WorkStatus>().notNull().default("todo"),
    priority: integer("priority").notNull().default(2), // 1 high, 2 normal, 3 low
    dueDate: text("due_date"),
    completedAt: text("completed_at"),
    position: integer("position").notNull().default(0),
    createdAt: text("created_at").notNull(),
  },
  (t) => [index("tasks_project_idx").on(t.projectId), index("tasks_status_idx").on(t.status)],
);

export const taskDependencies = sqliteTable(
  "task_dependencies",
  {
    taskId: integer("task_id")
      .notNull()
      .references(() => tasks.id, { onDelete: "cascade" }),
    dependsOnTaskId: integer("depends_on_task_id")
      .notNull()
      .references(() => tasks.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.taskId, t.dependsOnTaskId] })],
);

/**
 * Evidence is the proof behind any claim: a link, an uploaded file or a note.
 * It can be attached to a lab attempt, a project, a milestone, a requirement,
 * a skill or a completion criterion (any combination).
 */
export const evidence = sqliteTable(
  "evidence",
  {
    id: id(),
    kind: text("kind").$type<"link" | "file" | "note">().notNull().default("link"),
    title: text("title").notNull(),
    url: text("url").notNull().default(""),
    fileName: text("file_name"), // stored name inside data/uploads
    mime: text("mime"),
    note: text("note").notNull().default(""),
    /** "user" or "lab": evidence generated because a linked lab was completed. */
    source: text("source").notNull().default("user"),
    labAttemptId: integer("lab_attempt_id").references(() => labAttempts.id, { onDelete: "cascade" }),
    projectId: integer("project_id").references(() => projects.id, { onDelete: "cascade" }),
    milestoneId: integer("milestone_id").references(() => projectMilestones.id, { onDelete: "cascade" }),
    requirementId: integer("requirement_id").references(() => projectRequirements.id, { onDelete: "cascade" }),
    skillId: integer("skill_id").references(() => skills.id, { onDelete: "cascade" }),
    createdAt: text("created_at").notNull(),
  },
  (t) => [
    index("evidence_attempt_idx").on(t.labAttemptId),
    index("evidence_project_idx").on(t.projectId),
    index("evidence_req_idx").on(t.requirementId),
  ],
);

/* ----------------------------------------------------------------------------
 * Interview engine
 * ------------------------------------------------------------------------- */
export const questions = sqliteTable(
  "questions",
  {
    id: id(),
    slug: text("slug").unique(),
    category: text("category").$type<QuestionCategory>().notNull(),
    skillId: integer("skill_id").references(() => skills.id, { onDelete: "set null" }),
    difficulty: text("difficulty").$type<Difficulty>().notNull().default("medium"),
    type: text("type").$type<QuestionType>().notNull().default("written"),
    prompt: text("prompt").notNull(),
    options: json<string[]>("options"),
    correctIndex: integer("correct_index"),
    modelAnswer: text("model_answer").notNull().default(""),
    /** Key points an interviewer listens for. Written answers are self-marked against these. */
    rubric: json<string[]>("rubric").notNull().default([]),
    tags: json<string[]>("tags").notNull().default([]),
    isCustom: bool("is_custom").notNull().default(false),
    createdAt: text("created_at").notNull(),
  },
  (t) => [index("questions_category_idx").on(t.category), index("questions_skill_idx").on(t.skillId)],
);

/** Spaced-repetition state, one row per question once it has been answered. */
export const questionProgress = sqliteTable("question_progress", {
  questionId: integer("question_id")
    .primaryKey()
    .references(() => questions.id, { onDelete: "cascade" }),
  reps: integer("reps").notNull().default(0),
  lapses: integer("lapses").notNull().default(0),
  streak: integer("streak").notNull().default(0),
  intervalDays: integer("interval_days").notNull().default(0),
  dueAt: text("due_at").notNull(), // YYYY-MM-DD
  lastResult: text("last_result").$type<AnswerResult>().notNull(),
  lastAnsweredAt: text("last_answered_at").notNull(),
});

export const assessmentAttempts = sqliteTable(
  "assessment_attempts",
  {
    id: id(),
    mode: text("mode").$type<AssessmentMode>().notNull(),
    title: text("title").notNull(),
    category: text("category"),
    skillId: integer("skill_id").references(() => skills.id, { onDelete: "set null" }),
    certificationId: integer("certification_id").references(() => certifications.id, { onDelete: "set null" }),
    questionIds: json<number[]>("question_ids").notNull().default([]),
    timeLimitSec: integer("time_limit_sec"),
    startedAt: text("started_at").notNull(),
    finishedAt: text("finished_at"),
    durationSec: integer("duration_sec"),
    score: real("score"),
    maxScore: real("max_score"),
    passed: bool("passed"),
  },
  (t) => [index("attempts_skill_idx").on(t.skillId)],
);

export const assessmentAnswers = sqliteTable(
  "assessment_answers",
  {
    id: id(),
    attemptId: integer("attempt_id")
      .notNull()
      .references(() => assessmentAttempts.id, { onDelete: "cascade" }),
    questionId: integer("question_id")
      .notNull()
      .references(() => questions.id, { onDelete: "cascade" }),
    selectedIndex: integer("selected_index"),
    answerText: text("answer_text").notNull().default(""),
    result: text("result").$type<AnswerResult>().notNull(),
    rubricHits: json<number[]>("rubric_hits").notNull().default([]),
    timeSec: integer("time_sec"),
    createdAt: text("created_at").notNull(),
  },
  (t) => [uniqueIndex("answers_attempt_question_idx").on(t.attemptId, t.questionId), index("answers_question_idx").on(t.questionId)],
);

/**
 * Weak areas are recomputed from answers and lab ratings after every attempt.
 * They are a materialised summary so the dashboard and assistant can read them cheaply.
 */
export const weakAreas = sqliteTable(
  "weak_areas",
  {
    id: id(),
    scope: text("scope").$type<"category" | "skill">().notNull(),
    category: text("category").notNull().default(""),
    skillId: integer("skill_id").references(() => skills.id, { onDelete: "cascade" }),
    accuracy: real("accuracy").notNull(), // 0..1 over the most recent answers
    sampleSize: integer("sample_size").notNull(),
    reason: text("reason").notNull().default(""),
    status: text("status").$type<"open" | "resolved">().notNull().default("open"),
    detectedAt: text("detected_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (t) => [uniqueIndex("weak_scope_idx").on(t.scope, t.category, t.skillId)],
);

/* ----------------------------------------------------------------------------
 * Career tracker
 * ------------------------------------------------------------------------- */
export const companies = sqliteTable("companies", {
  id: id(),
  name: text("name").notNull().unique(),
  type: text("type").$type<CompanyType>().notNull().default("other"),
  website: text("website").notNull().default(""),
  location: text("location").notNull().default(""),
  notes: text("notes").notNull().default(""),
  createdAt: text("created_at").notNull(),
});

export const resumeVersions = sqliteTable("resume_versions", {
  id: id(),
  label: text("label").notNull(),
  targetRole: text("target_role").notNull().default(""),
  fileUrl: text("file_url").notNull().default(""), // path or link to the PDF
  notes: text("notes").notNull().default(""),
  isCurrent: bool("is_current").notNull().default(false),
  createdAt: text("created_at").notNull(),
});

export const applications = sqliteTable(
  "applications",
  {
    id: id(),
    companyId: integer("company_id")
      .notNull()
      .references(() => companies.id, { onDelete: "cascade" }),
    role: text("role").notNull(),
    status: text("status").$type<ApplicationStatus>().notNull().default("wishlist"),
    location: text("location").notNull().default(""),
    workMode: text("work_mode").notNull().default(""), // onsite | hybrid | remote
    source: text("source").notNull().default(""),
    url: text("url").notNull().default(""),
    salaryListed: text("salary_listed").notNull().default(""),
    expectedCtcLpa: real("expected_ctc_lpa"),
    offeredFixedLpa: real("offered_fixed_lpa"),
    offeredVariableLpa: real("offered_variable_lpa"),
    fit: integer("fit"), // 1-5
    tier: text("tier").notNull().default(""),
    dateAdded: text("date_added").notNull(),
    dateApplied: text("date_applied"),
    nextStep: text("next_step").notNull().default(""),
    nextActionDate: text("next_action_date"),
    notes: text("notes").notNull().default(""),
    resumeVersionId: integer("resume_version_id").references(() => resumeVersions.id, { onDelete: "set null" }),
    updatedAt: text("updated_at").notNull(),
  },
  (t) => [index("applications_status_idx").on(t.status), index("applications_company_idx").on(t.companyId), index("applications_url_idx").on(t.url)],
);

export type ExtractedSkill = { key: string; label: string; count: number; preferred: boolean };

export const jobDescriptions = sqliteTable("job_descriptions", {
  id: id(),
  applicationId: integer("application_id")
    .unique()
    .references(() => applications.id, { onDelete: "cascade" }),
  title: text("title").notNull().default(""),
  rawText: text("raw_text").notNull(),
  extractedSkills: json<ExtractedSkill[]>("extracted_skills").notNull().default([]),
  minYears: integer("min_years"),
  createdAt: text("created_at").notNull(),
});

export const interviewStages = sqliteTable(
  "interview_stages",
  {
    id: id(),
    applicationId: integer("application_id")
      .notNull()
      .references(() => applications.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    scheduledAt: text("scheduled_at"), // YYYY-MM-DD or ISO datetime
    status: text("status").$type<"scheduled" | "completed" | "cancelled">().notNull().default("scheduled"),
    outcome: text("outcome").$type<"pending" | "passed" | "failed">().notNull().default("pending"),
    notes: text("notes").notNull().default(""),
    questionsAsked: text("questions_asked").notNull().default(""),
  },
  (t) => [index("stages_application_idx").on(t.applicationId)],
);

/** Bullets the user has accepted into their bank. Suggestions are generated from verified work only. */
export const resumeBullets = sqliteTable("resume_bullets", {
  id: id(),
  text: text("text").notNull(),
  sourceType: text("source_type").$type<"project" | "lab" | "work" | "manual">().notNull().default("manual"),
  sourceId: integer("source_id"),
  tags: json<string[]>("tags").notNull().default([]),
  createdAt: text("created_at").notNull(),
});

export const careerGoals = sqliteTable("career_goals", {
  id: id(),
  kind: text("kind").$type<"goal" | "milestone">().notNull().default("goal"),
  area: text("area").notNull().default("career"), // compensation | role | certification | skill | career
  title: text("title").notNull(),
  notes: text("notes").notNull().default(""),
  targetDate: text("target_date"),
  achievedDate: text("achieved_date"),
  status: text("status").$type<GoalStatus>().notNull().default("active"),
  position: integer("position").notNull().default(0),
  createdAt: text("created_at").notNull(),
});

/** Current, target and expected pay over time. Offers live on the application row. */
export const compensationRecords = sqliteTable("compensation_records", {
  id: id(),
  kind: text("kind").$type<"current" | "target" | "expectation">().notNull(),
  effectiveDate: text("effective_date").notNull(),
  label: text("label").notNull().default(""),
  fixedLpa: real("fixed_lpa").notNull(),
  variableLpa: real("variable_lpa").notNull().default(0),
  notes: text("notes").notNull().default(""),
  createdAt: text("created_at").notNull(),
});

/* ----------------------------------------------------------------------------
 * Planning and history
 * ------------------------------------------------------------------------- */
export const planItems = sqliteTable(
  "plan_items",
  {
    id: id(),
    date: text("date").notNull(), // YYYY-MM-DD
    title: text("title").notNull(),
    kind: text("kind").notNull().default("custom"),
    reason: text("reason").notNull().default(""),
    href: text("href").notNull().default(""),
    refKey: text("ref_key").notNull().default(""), // identifies the generated priority, prevents duplicates
    minutes: integer("minutes"),
    source: text("source").$type<"generated" | "manual">().notNull().default("manual"),
    done: bool("done").notNull().default(false),
    doneAt: text("done_at"),
    position: integer("position").notNull().default(0),
  },
  (t) => [index("plan_date_idx").on(t.date)],
);

export const weeklyObjectives = sqliteTable(
  "weekly_objectives",
  {
    id: id(),
    weekStart: text("week_start").notNull(), // Monday, YYYY-MM-DD
    title: text("title").notNull(),
    done: bool("done").notNull().default(false),
    doneAt: text("done_at"),
    position: integer("position").notNull().default(0),
  },
  (t) => [index("weekly_week_idx").on(t.weekStart)],
);

/** Append-only history of real activity. Practice history per skill is read from here. */
export const activityLog = sqliteTable(
  "activity_log",
  {
    id: id(),
    at: text("at").notNull(),
    type: text("type").notNull(), // lab_completed | assessment | skill_status | criterion | project_task | application | study
    summary: text("summary").notNull(),
    skillId: integer("skill_id").references(() => skills.id, { onDelete: "cascade" }),
    category: text("category").notNull().default(""),
    refType: text("ref_type").notNull().default(""),
    refId: integer("ref_id"),
    minutes: integer("minutes"),
  },
  (t) => [index("activity_at_idx").on(t.at), index("activity_skill_idx").on(t.skillId)],
);

/**
 * One row per day on which the app was opened, recording the measured progress
 * figures at that time. This is what the "progress over time" chart is drawn from.
 */
export const progressSnapshots = sqliteTable("progress_snapshots", {
  date: text("date").primaryKey(), // YYYY-MM-DD
  overall: integer("overall").notNull(),
  skills: integer("skills").notNull(),
  labs: integer("labs").notNull(),
  projects: integer("projects").notNull(),
  interview: integer("interview").notNull(),
});

/** Bookkeeping: applied seed version and similar. */
export const meta = sqliteTable("meta", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
});
