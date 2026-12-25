import { redirect } from "next/navigation";
import { isValidDate } from "@/lib/dates";

/** The planner moved into the Home page's “Today’s plan” tab. Old links still work. */
export default async function PlanPage({ searchParams }: { searchParams: Promise<{ date?: string }> }) {
  const date = (await searchParams).date;
  redirect(isValidDate(date) ? `/?tab=today&date=${date}` : "/?tab=today");
}
