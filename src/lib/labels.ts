import type { Tone } from "@/components/ui/primitives";
import type { ApplicationStatus, CertStatus, Difficulty, ProjectStatus, QuestionCategory, SkillStatus, WorkStatus } from "@/db/schema";

export const SKILL_STATUS_LABEL: Record<SkillStatus, string> = {
  not_started: "Not started",
  learning: "Learning",
  practising: "Practising",
  assessment_pending: "Assessment pending",
  competent: "Competent",
  needs_revision: "Needs revision",
};

export const SKILL_STATUS_TONE: Record<SkillStatus, Tone> = {
  not_started: "neutral",
  learning: "info",
  practising: "accent",
  assessment_pending: "warn",
  competent: "ok",
  needs_revision: "danger",
};

export const DIFFICULTY_TONE: Record<Difficulty, Tone> = { easy: "ok", medium: "warn", hard: "danger" };

export const WORK_STATUS_LABEL: Record<WorkStatus, string> = { todo: "To do", in_progress: "In progress", done: "Done" };
export const WORK_STATUS_TONE: Record<WorkStatus, Tone> = { todo: "neutral", in_progress: "accent", done: "ok" };

export const PROJECT_STATUS_LABEL: Record<ProjectStatus, string> = { planned: "Planned", active: "Active", paused: "Paused", completed: "Completed" };
export const PROJECT_STATUS_TONE: Record<ProjectStatus, Tone> = { planned: "neutral", active: "accent", paused: "warn", completed: "ok" };

export const CERT_STATUS_LABEL: Record<CertStatus, string> = { planned: "Planned", preparing: "Preparing", scheduled: "Exam booked", passed: "Passed", expired: "Expired" };
export const CERT_STATUS_TONE: Record<CertStatus, Tone> = { planned: "neutral", preparing: "accent", scheduled: "warn", passed: "ok", expired: "danger" };

export const APPLICATION_STATUS_LABEL: Record<ApplicationStatus, string> = {
  wishlist: "Wishlist",
  applied: "Applied",
  screening: "Screening",
  interview: "Interview",
  offer: "Offer",
  accepted: "Accepted",
  rejected: "Rejected",
  withdrawn: "Withdrawn",
  no_response: "No response",
  skipped: "Skipped",
};
export const APPLICATION_STATUS_TONE: Record<ApplicationStatus, Tone> = {
  wishlist: "neutral",
  applied: "info",
  screening: "accent",
  interview: "warn",
  offer: "ok",
  accepted: "ok",
  rejected: "danger",
  withdrawn: "neutral",
  no_response: "neutral",
  skipped: "neutral",
};

export const QUESTION_CATEGORY_LABEL: Record<QuestionCategory, string> = {
  linux: "Linux",
  networking: "Networking",
  azure: "Azure",
  aws: "AWS",
  git: "Git",
  cicd: "CI/CD",
  terraform: "Terraform",
  docker: "Docker",
  kubernetes: "Kubernetes",
  aks: "AKS",
  security: "Security",
  troubleshooting: "Troubleshooting",
  "system-design": "System design",
  behavioural: "Behavioural",
};

export const LAB_CATEGORY_LABEL: Record<string, string> = {
  linux: "Linux",
  networking: "Networking",
  git: "Git",
  docker: "Docker",
  terraform: "Terraform",
  azure: "Azure",
  kubernetes: "Kubernetes",
  cicd: "CI/CD",
  monitoring: "Monitoring",
  other: "Other",
};
