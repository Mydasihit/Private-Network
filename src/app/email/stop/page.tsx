import type { Metadata } from "next";
import { Form } from "@/components/form";
import { PublicShell } from "@/components/shell";
import { ButtonLink, PageHeading } from "@/components/ui";
import { stopFromLink } from "@/features/email/actions";
import { stopLink } from "@/features/email/stop";
import { HIDDEN } from "@/lib/site";

export const metadata: Metadata = { title: "Stop emails", robots: HIDDEN, referrer: "no-referrer" };

export default function Page({ searchParams }: PageProps<"/email/stop">) {
  return <PublicShell><Stop searchParams={searchParams} /></PublicShell>;
}

async function Stop({ searchParams }: Pick<PageProps<"/email/stop">, "searchParams">) {
  const query = await searchParams;
  if (query.done) return <PageHeading title="Done">We will not send those emails again. To turn them back on, sign in and open Notifications.</PageHeading>;
  const link = stopLink.safeParse(query);
  if (!link.success) {
    return <><PageHeading title="This link does not work">Sign in and open Notifications to choose your emails.</PageHeading><ButtonLink href="/sign-in">Sign in</ButtonLink></>;
  }
  const what = link.data.kind === "opportunities" ? "new campaigns" : "your posts and campaigns";
  return (
    <>
      <PageHeading title={`Stop emails about ${what}?`}>You will still see them in the app. Emails about your money and your account keep coming.</PageHeading>
      <Form action={stopFromLink.bind(null, link.data.person, link.data.kind)} submit="Stop these emails" />
    </>
  );
}
