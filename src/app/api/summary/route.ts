import { json, route } from "@/server/api";
import { careerProgress, getPriorities, weekSummary } from "@/server/services/dashboard";

export const GET = route(() => json({ progress: careerProgress(), week: weekSummary(), priorities: getPriorities().slice(0, 10) }));
