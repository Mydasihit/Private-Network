import { z } from "zod";

export type FormState = {
  /** Changes on every submission, so fields remount with the values that were sent. */
  attempt: number;
  message?: string;
  errors?: Record<string, string>;
  values?: Record<string, string | string[]>;
};

export const emptyForm: FormState = { attempt: 0 };

const SECRET = /password|code/i;

/** Everything typed, minus secrets, so a failed form keeps its answers. */
export function formValues(form: FormData) {
  const values: Record<string, string | string[]> = {};
  for (const key of new Set(form.keys())) {
    if (key.startsWith("$") || SECRET.test(key)) continue;
    const all = form.getAll(key).filter((v): v is string => typeof v === "string");
    values[key] = all.length > 1 ? all : (all[0] ?? "");
  }
  return values;
}

export const failure = (
  previous: FormState,
  form: FormData,
  message: string | undefined,
  errors?: Record<string, string>,
): FormState => ({ attempt: previous.attempt + 1, message, errors, values: formValues(form) });

export function fieldErrors(error: z.ZodError) {
  const errors: Record<string, string> = {};
  for (const issue of error.issues) errors[String(issue.path[0])] ??= issue.message;
  return errors;
}

/**
 * Messages our database functions raise (code P0001) are written for people.
 * Anything else is a fault: log it, and do not show internals.
 */
export function databaseMessage(error: { code?: string; message: string }) {
  if (error.code === "P0001") return error.message;
  console.error("Database call failed", error.code, error.message);
  return "Something went wrong and nothing was saved. Try again.";
}
