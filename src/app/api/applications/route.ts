import { revalidatePath } from "next/cache";
import { json, route } from "@/server/api";
import { applicationStats, createApplication, listApplications } from "@/server/services/career";

export const GET = route((request) => {
  const q = new URL(request.url).searchParams;
  const applications = listApplications({ status: q.get("status") ?? undefined, q: q.get("q") ?? undefined, source: q.get("source") ?? undefined });
  const s = applicationStats();
  return json({ applications, stats: { total: s.total, sent: s.sent, responded: s.responded, interviews: s.interviews, offers: s.offers } });
});

export const POST = route(async (request) => {
  const application = createApplication(await request.json());
  revalidatePath("/", "layout");
  return json({ application }, 201);
});
