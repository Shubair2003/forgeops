import type { AnswerResult } from "@/db/schema";
import { addDays } from "./dates";

/**
 * Spaced repetition schedule.
 *
 *   wrong   → again tomorrow, streak resets
 *   partial → again in 2 days, streak resets
 *   correct → 7 days, then 14, then 30, then 60
 *
 * Three correct answers in a row count as mastered. Correct answers are still
 * re-asked, because recognising an answer once is not the same as retaining it.
 */
export const CORRECT_INTERVALS = [7, 14, 30, 60] as const;
export const PARTIAL_INTERVAL = 2;
export const WRONG_INTERVAL = 1;
export const MASTERED_STREAK = 3;

export type SrsState = { reps: number; lapses: number; streak: number; intervalDays: number };
export type SrsNext = SrsState & { dueAt: string };

export function nextSrs(prev: SrsState | null, result: Exclude<AnswerResult, "skipped">, on: string): SrsNext {
  const state = prev ?? { reps: 0, lapses: 0, streak: 0, intervalDays: 0 };
  const reps = state.reps + 1;
  if (result === "correct") {
    const streak = state.streak + 1;
    const intervalDays = CORRECT_INTERVALS[Math.min(streak, CORRECT_INTERVALS.length) - 1];
    return { reps, lapses: state.lapses, streak, intervalDays, dueAt: addDays(on, intervalDays) };
  }
  if (result === "partial") {
    return { reps, lapses: state.lapses, streak: 0, intervalDays: PARTIAL_INTERVAL, dueAt: addDays(on, PARTIAL_INTERVAL) };
  }
  return { reps, lapses: state.lapses + 1, streak: 0, intervalDays: WRONG_INTERVAL, dueAt: addDays(on, WRONG_INTERVAL) };
}

export function isMastered(streak: number): boolean {
  return streak >= MASTERED_STREAK;
}

/** Credit used for scores and accuracy: a partial answer is worth half. */
export function credit(result: AnswerResult): number {
  return result === "correct" ? 1 : result === "partial" ? 0.5 : 0;
}

/** Turn rubric coverage into a result. At least 75% of points is correct, at least 40% is partial. */
export function resultFromRubric(hits: number, total: number): Exclude<AnswerResult, "skipped"> {
  if (total <= 0) return "wrong";
  const ratio = hits / total;
  if (ratio >= 0.75) return "correct";
  if (ratio >= 0.4) return "partial";
  return "wrong";
}
