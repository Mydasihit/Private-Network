import type { Metadata } from "next";
import { Form, TextField } from "@/components/form";
import { PublicShell } from "@/components/shell";
import { PageHeading } from "@/components/ui";
import { resetPassword } from "@/features/auth/actions";
import { HIDDEN } from "@/lib/site";

export const metadata: Metadata = { title: "Choose a new password", robots: HIDDEN };

export default function Page({ searchParams }: PageProps<"/reset">) {
  return <PublicShell><Reset searchParams={searchParams} /></PublicShell>;
}

async function Reset({ searchParams }: Pick<PageProps<"/reset">, "searchParams">) {
  const { email: raw } = await searchParams;
  const email = typeof raw === "string" ? raw : "";
  return (
    <>
      <PageHeading title="Choose a new password" back={{ href: "/forgot", label: "send a new code" }}>
        If {email || "that email"} has an account, a 6-digit code is on its way.
      </PageHeading>
      <Form action={resetPassword} submit="Save password">
        <input type="hidden" name="email" value={email} />
        <TextField name="code" label="Code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} />
        <TextField name="password" label="New password" hint="At least 8 characters." type="password" autoComplete="new-password" />
      </Form>
    </>
  );
}
