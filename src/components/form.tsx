"use client";

import { createContext, use, useActionState, useEffect, useId, useRef, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { emptyForm, type FormState } from "@/lib/form";
import { buttonStyles, Notice } from "./ui";

type Action = (previous: FormState, form: FormData) => Promise<FormState>;
const FormContext = createContext<FormState>(emptyForm);

/** A form that works before scripts load, keeps answers after an error and moves focus to the problem. */
export function Form({ action, submit, kind = "primary", wide, id, children }: {
  action: Action; submit: string; kind?: keyof typeof buttonStyles; wide?: boolean; id?: string; children?: ReactNode;
}) {
  const [state, formAction] = useActionState(action, emptyForm);
  const ref = useRef<HTMLFormElement>(null);
  const hasErrors = Boolean(state.message || state.errors);

  useEffect(() => {
    if (!hasErrors) return;
    const first = ref.current?.querySelector<HTMLElement>("[aria-invalid=true], [data-form-message]");
    first?.focus();
  }, [state.attempt, hasErrors]);

  return (
    <FormContext value={state}>
      <form id={id} ref={ref} action={formAction} className="space-y-5" noValidate>
        {state.message && <div data-form-message tabIndex={-1}><Notice tone="bad">{state.message}</Notice></div>}
        {children && <div key={state.attempt} className="space-y-5">{children}</div>}
        <Submit kind={kind} wide={wide}>{submit}</Submit>
      </form>
    </FormContext>
  );
}

function Submit({ children, kind, wide }: { children: ReactNode; kind: keyof typeof buttonStyles; wide?: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className={`${buttonStyles[kind]} w-full ${wide ? "px-2! whitespace-nowrap max-[379px]:text-[0.9375rem]!" : "sm:w-auto"}`}>
      {pending ? "Please wait…" : children}
    </button>
  );
}

function useField(name: string, initial?: string | string[] | null) {
  const { errors, values } = use(FormContext);
  // Next keeps the previous page hidden in the document, so ids based on the name would clash.
  return { id: useId(), error: errors?.[name], value: values ? (values[name] ?? "") : (initial ?? "") };
}

/** What was wrong with a field when the form was last sent. */
export const useFieldError = (name: string) => use(FormContext).errors?.[name];

/** Everything the form held when it was last sent, or undefined before that. An unticked box is missing from it. */
export const useSentValues = () => use(FormContext).values;

/** What a hidden field held when the form was last sent. */
export function useSentValue(name: string) {
  const value = use(FormContext).values?.[name];
  return typeof value === "string" ? value : "";
}

function describe(id: string, hint?: string, error?: string) {
  const ids = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(" ");
  return ids || undefined;
}

function Shell({ id, label, hint, error, optional, children }: {
  id: string; label: string; hint?: string; error?: string; optional?: boolean; children: ReactNode;
}) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block font-semibold">
        {label}{optional && <span className="font-normal text-muted"> (optional)</span>}
      </label>
      {hint && <p id={`${id}-hint`} className="mb-1.5 text-sm text-muted">{hint}</p>}
      {children}
      {error && <p id={`${id}-error`} className="mt-1.5 font-semibold text-bad">{error}</p>}
    </div>
  );
}

const control = "block min-h-12 w-full rounded-xl border border-muted/50 bg-white px-3.5 text-base aria-invalid:border-2 aria-invalid:border-bad";

type FieldProps = { name: string; label: string; hint?: string; optional?: boolean; initial?: string | number | null };

export function TextField({ name, label, hint, optional, initial, ...rest }: FieldProps & {
  type?: string; autoComplete?: string; inputMode?: "text" | "numeric" | "tel" | "email" | "url"; maxLength?: number;
}) {
  const { id, error, value } = useField(name, initial == null ? "" : String(initial));
  return (
    <Shell {...{ id, label, hint, error, optional }}>
      <input id={id} name={name} defaultValue={value} required={!optional} className={control}
        aria-invalid={Boolean(error)} aria-describedby={describe(id, hint, error)} {...rest} />
    </Shell>
  );
}

/** An amount whose value lives in the page, so other text can follow it as it is typed. */
export function MoneyInput({ name, label, value, onChange }: { name: string; label: string; value: string; onChange: (value: string) => void }) {
  const id = useId();
  const error = useFieldError(name);
  return (
    <Shell {...{ id, label, error }}>
      <input id={id} name={name} value={value} onChange={(e) => onChange(e.target.value)} inputMode="decimal" autoComplete="off" className={control}
        aria-invalid={Boolean(error)} aria-describedby={describe(id, undefined, error)} />
    </Shell>
  );
}

export function TextArea({ name, label, hint, optional, initial, maxLength }: FieldProps & { maxLength?: number }) {
  const { id, error, value } = useField(name, initial == null ? "" : String(initial));
  return (
    <Shell {...{ id, label, hint, error, optional }}>
      <textarea id={id} name={name} defaultValue={value} rows={3} maxLength={maxLength} required={!optional}
        className={`${control} py-2.5`} aria-invalid={Boolean(error)} aria-describedby={describe(id, hint, error)} />
    </Shell>
  );
}

export function SelectField({ name, label, hint, optional, initial, options }: FieldProps & {
  options: { value: string; label: string }[];
}) {
  const { id, error, value } = useField(name, initial == null ? "" : String(initial));
  return (
    <Shell {...{ id, label, hint, error, optional }}>
      <select id={id} name={name} defaultValue={value} required={!optional} className={control}
        aria-invalid={Boolean(error)} aria-describedby={describe(id, hint, error)}>
        <option value="">Choose one</option>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </Shell>
  );
}

export function ChoiceField({ name, label, hint, optional, initial, options }: Omit<FieldProps, "initial"> & {
  initial?: string[]; options: string[];
}) {
  const { id, error, value } = useField(name, initial);
  const chosen = new Set(Array.isArray(value) ? value : value ? [value] : []);
  return (
    <fieldset aria-describedby={describe(id, hint, error)}>
      <legend className="mb-1.5 font-semibold">
        {label}{optional && <span className="font-normal text-muted"> (optional)</span>}
      </legend>
      {hint && <p id={`${id}-hint`} className="mb-2 text-sm text-muted">{hint}</p>}
      <div className="flex flex-wrap gap-2">
        {options.map((option, i) => (
          <label key={option} className="cursor-pointer">
            <input type="checkbox" name={name} value={option} defaultChecked={chosen.has(option)}
              aria-invalid={i === 0 && Boolean(error)} className="peer sr-only" />
            <span className="inline-flex min-h-11 items-center rounded-full border border-line bg-white px-4 peer-checked:border-plum peer-checked:bg-plum peer-checked:font-semibold peer-checked:text-white peer-focus-visible:outline-3 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-orchid">{option}</span>
          </label>
        ))}
      </div>
      {error && <p id={`${id}-error`} className="mt-1.5 font-semibold text-bad">{error}</p>}
    </fieldset>
  );
}

export function CheckField({ name, children }: { name: string; children: ReactNode }) {
  const { id, error, value } = useField(name);
  return (
    <div>
      <label className="flex min-h-11 items-start gap-3 py-1.5">
        <input type="checkbox" name={name} defaultChecked={value === "on"} aria-invalid={Boolean(error)}
          aria-describedby={describe(id, undefined, error)} className="mt-0.5 size-6 shrink-0 accent-plum" />
        <span>{children}</span>
      </label>
      {error && <p id={`${id}-error`} className="font-semibold text-bad">{error}</p>}
    </div>
  );
}
