import type { Metadata } from "next";
import Link from "next/link";
import { Form } from "@/components/form";
import { ButtonLink, Notice, StatusBadge, StatusRing } from "@/components/ui";
import { VerificationNotice } from "@/components/verification-notice";
import { submitForReview } from "@/features/publisher/actions";
import { MISSING_LABELS } from "@/lib/options";
import { requirePublisher } from "@/lib/session";

export const metadata: Metadata = { title: "Your profile" };

const sections = [
  { href: "/publisher/details", title: "About you", body: "Name, age, where you live and what you do.",
    items: ["name", "phone", "date_of_birth", "location", "occupation", "interests"] },
  { href: "/publisher/audience", title: "Your audience", body: "Who sees your posts, and how many.",
    items: ["audience_size", "audience_segments"] },
  { href: "/publisher/social", title: "Social accounts", body: "Where you share.", items: ["social_account"] },
];

export default async function Page({ searchParams }: PageProps<"/publisher">) {
  const [{ supabase, publisher, profile, advertiser }, { saved }] = await Promise.all([requirePublisher(), searchParams]);
  const { data, error } = await supabase.rpc("publisher_progress");
  if (error) throw new Error("Could not load progress", { cause: error });
  const { percent, missing } = data as { percent: number; missing: string[] };
  const status = publisher.verification_status;
  const browsing = publisher.onboarding_completed;
  const canSubmit = status === "unverified" || status === "rejected";

  return (
    <div className="space-y-8">
      <section className="flex items-center gap-5 rounded-lg bg-indigo-deep p-5 text-white">
        <StatusRing percent={percent} />
        <div>
          <h1 className="text-2xl">{profile.full_name?.split(" ")[0] ?? "Welcome"}</h1>
          <p className="mt-1 mb-3 text-white/85">
            {missing.length ? `${missing.length} left before review` : percent < 100 ? "Ready. A few extras help you match." : "Profile complete"}
          </p>
          <StatusBadge status={status} />
        </div>
      </section>

      {saved && <Notice tone="good">Saved.</Notice>}
      <VerificationNotice supabase={supabase} status={status} type="publisher"
        verified="You can accept campaigns." />

      {browsing && <ButtonLink href="/publisher/feed">See campaigns</ButtonLink>}

      <ul className="divide-y divide-line border-y border-line">
        {sections.map((section) => {
          const left = section.items.filter((i) => missing.includes(i)).map((i) => MISSING_LABELS[i]);
          return (
            <li key={section.href}>
              <Link href={section.href} className="flex min-h-16 items-center justify-between gap-4 py-4 hover:bg-wash">
                <span>
                  <span className="block font-bold">{section.title}</span>
                  <span className="text-muted">{left.length ? `Add ${left.join(", ")}` : section.body}</span>
                </span>
                <span className={`shrink-0 font-semibold ${left.length ? "text-indigo" : "text-good"}`}>{left.length ? "Add" : "Done"}</span>
              </Link>
            </li>
          );
        })}
      </ul>

      {canSubmit && (missing.length === 0 ? (
        <section>
          <h2>Send for review</h2>
          <p className="mt-1 mb-4 text-muted">We check your details once. You need this before you can accept a campaign.</p>
          <Form action={submitForReview} submit="Send for review" />
        </section>
      ) : <p className="text-muted">Finish the sections above to send your profile for review.</p>)}
      {!advertiser && <p>Have a business too? <Link href="/start" className="font-semibold text-indigo underline">Add it</Link></p>}
    </div>
  );
}
