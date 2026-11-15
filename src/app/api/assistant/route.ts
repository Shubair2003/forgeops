import { z } from "zod";
import { TASKS } from "@/server/ai/tasks";
import { buildContext, getAiStatus, runAssistant } from "@/server/ai/service";
import { taskById } from "@/server/ai/tasks";
import { json, route } from "@/server/api";

/** Status, the task list and, with ?task=, a preview of the data that task would send. */
export const GET = route((request) => {
  const id = new URL(request.url).searchParams.get("task");
  const task = id ? taskById(id) : undefined;
  const s = getAiStatus();
  return json({
    status: { enabled: s.enabled, ready: s.ready, provider: s.providerLabel, model: s.model || s.defaultModel, problem: s.problem },
    tasks: TASKS.map(({ id: tid, label, description }) => ({ id: tid, label, description })),
    context: task ? buildContext(task.context) : null,
  });
});

export const POST = route(async (request) => {
  const body = z.object({ task: z.string().max(40), input: z.string().max(60_000).default("") }).parse(await request.json());
  return json(await runAssistant(body.task, body.input));
});
