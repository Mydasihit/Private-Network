import type { Metadata } from "next";
import { Form, TextField } from "@/components/form";
import { PublicShell } from "@/components/shell";
import { PageHeading } from "@/components/ui";
import { requestReset } from "@/features/auth/actions";

export const metadata: Metadata = { title: "Reset your password" };

export default function Page() {
  return (
    <PublicShell>
      <PageHeading title="Reset your password" back={{ href: "/sign-in", label: "sign in" }}>We will email you a code.</PageHeading>
      <Form action={requestReset} submit="Send code">
        <TextField name="email" label="Email" type="email" inputMode="email" autoComplete="email" />
      </Form>
    </PublicShell>
  );
}
