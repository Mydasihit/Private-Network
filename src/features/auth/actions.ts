"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { failure, fieldErrors, type FormState } from "@/lib/form";
import { goHome } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";

const email = z.string().trim().toLowerCase().pipe(z.email("Enter a valid email address."));
const newPassword = z.string().min(8, "Use at least 8 characters.").max(72, "Use 72 characters or fewer.");
const code = z.string().trim().regex(/^\d{6}$/, "Enter the 6 digits from the email.");
const signUpSchema = z.object({
  full_name: z.string().trim().min(2, "Enter your full name.").max(120, "That name is too long."),
  email,
  password: newPassword,
});

function authMessage(error: { code?: string; status?: number; message: string }) {
  switch (error.code) {
    case "invalid_credentials": return "That email and password do not match.";
    case "otp_expired": return "That code is wrong or has expired. Ask for a new one.";
    case "weak_password": return "That password is too easy to guess. Try a longer one.";
    case "user_already_exists": return "That email already has an account. Sign in instead.";
    case "same_password": return "Choose a password you have not used here before.";
    case "over_email_send_rate_limit":
    case "over_request_rate_limit": return "Too many tries. Wait a minute, then try again.";
  }
  console.error("Auth call failed", error.code, error.status);
  return "Something went wrong. Check your connection and try again.";
}

export async function signUp(previous: FormState, form: FormData): Promise<FormState> {
  const parsed = signUpSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return failure(previous, form, undefined, fieldErrors(parsed.error));
  const { full_name, ...credentials } = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({ ...credentials, options: { data: { full_name } } });
  if (error) return failure(previous, form, authMessage(error));
  // The private test copy sends no email, so its accounts are confirmed at once. Production never returns a session here.
  if (data.session) redirect("/start");
  // The same page follows whether or not the email already has an account, so accounts cannot be guessed.
  redirect(`/verify?email=${encodeURIComponent(credentials.email)}`);
}

export async function verifyEmail(previous: FormState, form: FormData): Promise<FormState> {
  const parsed = z.object({ email, code }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return failure(previous, form, undefined, fieldErrors(parsed.error));
  const supabase = await createClient();
  const { error } = await supabase.auth.verifyOtp({ email: parsed.data.email, token: parsed.data.code, type: "email" });
  if (error) return failure(previous, form, authMessage(error));
  redirect("/start");
}

export async function resendCode(previous: FormState, form: FormData): Promise<FormState> {
  const parsed = z.object({ email }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return failure(previous, form, "Go back to sign-up and enter your email again.");
  const supabase = await createClient();
  const { error } = await supabase.auth.resend({ type: "signup", email: parsed.data.email });
  if (error) return failure(previous, form, authMessage(error));
  redirect(`/verify?email=${encodeURIComponent(parsed.data.email)}&sent=1`);
}

export async function signIn(previous: FormState, form: FormData): Promise<FormState> {
  const parsed = z.object({ email, password: z.string().min(1, "Enter your password.") }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return failure(previous, form, undefined, fieldErrors(parsed.error));
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error?.code === "email_not_confirmed") redirect(`/verify?email=${encodeURIComponent(parsed.data.email)}`);
  if (error) return failure(previous, form, authMessage(error));
  return goHome();
}

export async function requestReset(previous: FormState, form: FormData): Promise<FormState> {
  const parsed = z.object({ email }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return failure(previous, form, undefined, fieldErrors(parsed.error));
  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(parsed.data.email);
  if (error) return failure(previous, form, authMessage(error));
  redirect(`/reset?email=${encodeURIComponent(parsed.data.email)}`);
}

export async function resetPassword(previous: FormState, form: FormData): Promise<FormState> {
  const parsed = z.object({ email, code, password: newPassword }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return failure(previous, form, undefined, fieldErrors(parsed.error));
  const supabase = await createClient();
  const check = await supabase.auth.verifyOtp({ email: parsed.data.email, token: parsed.data.code, type: "recovery" });
  if (check.error) return failure(previous, form, authMessage(check.error));
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) {
    // The code is spent and the session is open, so a new password can only be set with a new code.
    await supabase.auth.signOut();
    return failure(previous, form, `${authMessage(error)} Then ask for a new code.`);
  }
  // Anyone else signed in with the old password is signed out.
  await supabase.auth.signOut({ scope: "others" });
  return goHome();
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut({ scope: "local" });
  // Shared phones: drop every page kept in memory for this person.
  revalidatePath("/", "layout");
  redirect("/sign-in");
}
