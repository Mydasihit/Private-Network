import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Consent } from "@/components/consent";
import { Form } from "@/components/form";
import { ButtonLink, PageHeading } from "@/components/ui";
import { startPublisher } from "@/features/publisher/actions";
import { requireSession } from "@/lib/session";

export const metadata: Metadata = { title: "Get started" };

export default async function Page() {
  const session = await requireSession();
  const { publisher, advertiser } = session;
  if (publisher && advertiser) redirect("/");
  return (
    <>
      {publisher || advertiser
        ? <PageHeading title="Add to your account" back={{ href: "/", label: "home" }} />
        : <PageHeading title="What would you like to do first?">You can add the other later.</PageHeading>}
      <div className="grid gap-6 sm:grid-cols-2">
        {!publisher && <section className="rounded-2xl border border-line bg-white p-5 shadow-card">
          <h2>Earn by sharing</h2>
          <p className="mt-1 mb-4 text-muted">Share offers with people you know. You must be 18 or older.</p>
          <Form action={startPublisher} submit="Become a publisher"><Consent supabase={session.supabase} /></Form>
        </section>}
        {!advertiser && <section className="rounded-2xl border border-line bg-white p-5 shadow-card">
          <h2>Promote a business</h2>
          <p className="mt-1 mb-4 text-muted">Reach people through someone they trust.</p>
          <ButtonLink href="/advertiser/business" kind="secondary">Add your business</ButtonLink>
        </section>}
      </div>
    </>
  );
}
