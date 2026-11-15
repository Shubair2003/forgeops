"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect, useRef, useTransition, type ComponentProps, type FormEvent, type ReactNode } from "react";
import type { ActionResult, FormAction } from "@/lib/action";
import { buttonClass } from "./primitives";
import { useToast } from "./toast";

/**
 * Form wired to a server action. Shows the action's real result: a toast on
 * success, and the error both inline and as a toast on failure. Field values
 * are kept when the action fails so nothing has to be retyped.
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
  const [state, dispatch] = useActionState<ActionResult | null, FormData>(action, null);
  const [pending, startTransition] = useTransition();
  const ref = useRef<HTMLFormElement>(null);
  const toast = useToast();
  const router = useRouter();
  const handled = useRef<ActionResult | null>(null);

  useEffect(() => {
    if (!state || handled.current === state) return;
    handled.current = state;
    if (state.ok) {
      const message = state.message ?? successMessage;
      if (message) toast.success(message);
      if (resetOnSuccess) ref.current?.reset();
      if (state.redirectTo) router.push(state.redirectTo);
    } else {
      toast.error(state.error);
    }
  }, [state, toast, router, resetOnSuccess, successMessage]);

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (confirm && !window.confirm(confirm)) return;
    const data = new FormData(e.currentTarget);
    // Include the clicked submit button's name/value, as a native submit would.
    const submitter = (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    if (submitter?.name) data.set(submitter.name, submitter.value);
    startTransition(() => dispatch(data));
  }

  return (
    <form ref={ref} onSubmit={onSubmit} className={className} data-pending={pending || undefined} aria-busy={pending} {...rest}>
      <fieldset disabled={pending} className="contents">
        {children}
      </fieldset>
      {state && !state.ok ? (
        <p role="alert" className="mt-2 text-[12px] text-danger">
          {state.error}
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
