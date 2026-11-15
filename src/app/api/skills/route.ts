import { json, route } from "@/server/api";
import { listRoadmap } from "@/server/services/learning";

export const GET = route(() =>
  json({
    areas: listRoadmap().map((a) => ({
      slug: a.slug,
      name: a.name,
      competent: a.competent,
      total: a.total,
      skills: a.skills.map((s) => ({ id: s.id, slug: s.slug, name: s.name, level: s.level, status: s.status, criteriaDone: s.criteriaDone, criteriaTotal: s.criteriaTotal, ready: s.ready })),
    })),
  }),
);
