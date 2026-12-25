import type { Metadata } from "next";
import Link from "next/link";
import { Form, TextField } from "@/components/form";
import { PublicShell } from "@/components/shell";
import { PageHeading } from "@/components/ui";
import { signUp } from "@/features/auth/actions";

export const metadata: Metadata = { title: "Create an account" };

export default function Page() {
  return (
    <PublicShell>
      <PageHeading title="Create an account">One account works for sharing and for running a business.</PageHeading>
      <Form action={signUp} submit="Create account">
        <TextField name="full_name" label="Full name" hint="As it appears on your bank account." autoComplete="name" />
        <TextField name="email" label="Email" type="email" inputMode="email" autoComplete="email" />
        <TextField name="password" label="Password" hint="At least 8 characters." type="password" autoComplete="new-password" />
      </Form>
      <p className="mt-8">Already have an account? <Link href="/sign-in" className="font-semibold text-indigo underline">Sign in</Link></p>
    </PublicShell>
  );
}
