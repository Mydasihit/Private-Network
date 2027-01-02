import type { Metadata } from "next";
import { Form, TextField } from "@/components/form";
import { PublicShell } from "@/components/shell";
import { Notice, PageHeading } from "@/components/ui";
import { resendCode, verifyEmail } from "@/features/auth/actions";
import { HIDDEN } from "@/lib/site";

export const metadata: Metadata = { title: "Check your email", robots: HIDDEN };

export default function Page({ searchParams }: PageProps<"/verify">) {
  return <PublicShell><Verify searchParams={searchParams} /></PublicShell>;
}

async function Verify({ searchParams }: Pick<PageProps<"/verify">, "searchParams">) {
  const params = await searchParams;
  const email = typeof params.email === "string" ? params.email : "";
  return (
    <>
      <PageHeading title="Check your email">
        We sent a 6-digit code to {email || "your email"}. If you already have an account, sign in instead.
      </PageHeading>
      {params.sent && <div className="mb-5"><Notice tone="good">We sent a new code.</Notice></div>}
      <Form action={verifyEmail} submit="Confirm email">
        <input type="hidden" name="email" value={email} />
        <TextField name="code" label="Code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} />
      </Form>
      <div className="mt-8 border-t border-line pt-6">
        <p className="mb-3">No email? Check your spam folder first.</p>
        <Form action={resendCode} submit="Send a new code" kind="secondary">
          <input type="hidden" name="email" value={email} />
        </Form>
      </div>
    </>
  );
}
