import { json, route } from "@/server/api";
import { searchEverything } from "@/server/services/search";

export const GET = route((request) => {
  const q = new URL(request.url).searchParams.get("q") ?? "";
  return json({ results: searchEverything(q) });
});
