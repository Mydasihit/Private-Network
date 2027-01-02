import type { Metadata } from "next";
import Link from "next/link";
import { Form, TextField } from "@/components/form";
import { PublicShell } from "@/components/shell";
import { PageHeading } from "@/components/ui";
import { signIn } from "@/features/auth/actions";
import { HIDDEN } from "@/lib/site";

export const metadata: Metadata = { title: "Sign in", robots: HIDDEN };

export default function Page() {
  return (
    <PublicShell>
      <PageHeading title="Sign in" />
      <Form action={signIn} submit="Sign in">
        <TextField name="email" label="Email" type="email" inputMode="email" autoComplete="email" />
        <TextField name="password" label="Password" type="password" autoComplete="current-password" />
      </Form>
      <p className="mt-8"><Link href="/forgot" className="font-semibold text-plum underline">Forgot your password?</Link></p>
      <p className="mt-3">New here? <Link href="/sign-up" className="font-semibold text-plum underline">Create an account</Link></p>
    </PublicShell>
  );
}
