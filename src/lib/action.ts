/** Result shape shared by every server action, so the UI can show honest success and error feedback. */
export type ActionResult =
  | { ok: true; message?: string; redirectTo?: string; data?: Record<string, unknown> }
  | { ok: false; error: string };

export type FormAction = (prev: ActionResult | null, formData: FormData) => Promise<ActionResult>;
