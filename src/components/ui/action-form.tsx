"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition, type ComponentProps, type FormEvent, type ReactNode } from "react";
import type { FormAction } from "@/lib/action";
import { buttonClass } from "./primitives";
import { useToast } from "./toast";

/**
 * Form wired to a server action. Shows the action's real result: a toast on
 * success, and the error both inline and as a toast on failure. Field values
 * are kept when the action fails so nothing has to be retyped.
 *
 * The result is handled where the action is awaited, not in an effect, so the
 * message still appears when success removes this form from the page (for
 * example completing a lab, or deleting the row the button sits in).
 */
export function ActionForm({
  action,
  children,
  className,
  resetOnSuccess = false,
  successMessage,
  confirm,
  ...rest
}: {
  action: FormAction;
  children: ReactNode;
  className?: string;
  resetOnSuccess?: boolean;
  successMessage?: string;
  /** Ask before submitting (used for destructive actions). */
  confirm?: string;
} & Omit<ComponentProps<"form">, "action" | "onSubmit">) {
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const ref = useRef<HTMLFormElement>(null);
  const toast = useToast();
  const router = useRouter();

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pending) return;
    if (confirm && !window.confirm(confirm)) return;
    const data = new FormData(e.currentTarget);
    // Include the clicked submit button's name/value, as a native submit would.
    const submitter = (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    if (submitter?.name) data.set(submitter.name, submitter.value);
    startTransition(async () => {
      let result;
      try {
        result = await action(null, data);
      } catch {
        result = { ok: false as const, error: "The request did not reach the server. Check that ForgeOps is still running and try again." };
      }
      if (result.ok) {
        setError(null);
        const message = result.message ?? successMessage;
        if (message) toast.success(message);
        if (resetOnSuccess) ref.current?.reset();
        if (result.redirectTo) router.push(result.redirectTo);
      } else {
        setError(result.error);
        toast.error(result.error);
      }
    });
  }

  return (
    <form ref={ref} onSubmit={onSubmit} className={className} data-pending={pending || undefined} aria-busy={pending} {...rest}>
      {children}
      {error ? (
        <p role="alert" className="mt-2 text-[12px] text-danger">
          {error}
        </p>
      ) : null}
    </form>
  );
}

/** A single button that runs a server action. Use `fields` for hidden inputs. */
export function ActionButton({
  action,
  fields,
  children,
  variant = "secondary",
  size = "sm",
  className,
  confirm,
  successMessage,
  title,
  ariaLabel,
}: {
  action: FormAction;
  fields?: Record<string, string | number>;
  children: ReactNode;
  variant?: "primary" | "secondary" | "ghost" | "danger";
  size?: "sm" | "md";
  className?: string;
  confirm?: string;
  successMessage?: string;
  title?: string;
  ariaLabel?: string;
}) {
  return (
    <ActionForm action={action} confirm={confirm} successMessage={successMessage} className="inline-flex">
      {Object.entries(fields ?? {}).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={String(v)} />
      ))}
      <button type="submit" className={buttonClass(variant, size, className)} title={title} aria-label={ariaLabel}>
        {children}
      </button>
    </ActionForm>
  );
}

/** Checkbox that submits its form the moment it is toggled. */
export function AutoSubmitCheckbox({ name = "done", defaultChecked, label, className }: { name?: string; defaultChecked: boolean; label: string; className?: string }) {
  return (
    <input
      type="checkbox"
      name={name}
      defaultChecked={defaultChecked}
      aria-label={label}
      className={className ?? "mt-0.5 h-4 w-4 shrink-0 cursor-pointer accent-[var(--accent)]"}
      onChange={(e) => e.currentTarget.form?.requestSubmit()}
    />
  );
}

/** Select that submits its form on change. */
export function AutoSubmitSelect({ children, ...rest }: ComponentProps<"select">) {
  return (
    <select {...rest} className={rest.className ?? "field h-7 w-auto py-0 pr-7 text-[12px]"} onChange={(e) => e.currentTarget.form?.requestSubmit()}>
      {children}
    </select>
  );
}
