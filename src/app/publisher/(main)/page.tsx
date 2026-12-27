import type { Metadata } from "next";
import Link from "next/link";
import { Form } from "@/components/form";
import { Notice, StatusBadge, StatusRing } from "@/components/ui";
import { Activity } from "@/features/placements/activity";
import { VerificationNotice } from "@/components/verification-notice";
import { submitForReview } from "@/features/publisher/actions";
import { PhotoField } from "@/features/publisher/photo-field";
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
  const [{ supabase, publisher, profile, advertiser, email }, { saved }] = await Promise.all([requirePublisher(), searchParams]);
  const { data, error } = await supabase.rpc("publisher_progress");
  if (error) throw new Error("Could not load progress", { cause: error });
  const { percent, missing } = data as { percent: number; missing: string[] };
  const status = publisher.verification_status;
  const browsing = publisher.onboarding_completed;
  const canSubmit = status === "unverified" || status === "rejected";

  return (
    <div className="space-y-8">
      {browsing ? <Activity supabase={supabase} publisherId={publisher.id} /> : (
      <section className="flex items-center gap-5 hero rounded-2xl p-5">
          <StatusRing percent={percent} />
        <div>
          <h1 className="text-2xl">{profile.full_name?.split(" ")[0] ?? "Welcome"}</h1>
          <p className="mt-1 mb-3 text-white/85">
            {missing.length ? `${missing.length} left before review` : percent < 100 ? "Ready. A few extras help you match." : "Profile complete"}
          </p>
          <StatusBadge status={status} />
        </div>
      </section>
      )}

      {saved && <Notice tone="good">Saved.</Notice>}
      {!(browsing && status === "verified") && <VerificationNotice supabase={supabase} status={status} type="publisher"
        verified="You can accept campaigns." />}

      {browsing && <div className="flex items-center justify-between gap-4"><h2>Your profile</h2><StatusBadge status={status} /></div>}
      <PhotoField name={profile.full_name ?? email} photo={profile.avatar_path} />
      <ul className="panel divide-y divide-line">
        {sections.map((section) => {
          const left = section.items.filter((i) => missing.includes(i)).map((i) => MISSING_LABELS[i]);
          return (
            <li key={section.href}>
              <Link href={section.href} className="flex min-h-16 items-center justify-between gap-4 py-4 hover:text-plum">
                <span>
                  <span className="block font-bold">{section.title}</span>
                  <span className="text-muted">{left.length ? `Add ${left.join(", ")}` : section.body}</span>
                </span>
                <span className={`shrink-0 font-semibold ${left.length ? "text-plum" : "text-good"}`}>{left.length ? "Add" : "Done"}</span>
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
      {!advertiser && <p>Have a business too? <Link href="/start" className="font-semibold text-plum underline">Add it</Link></p>}
    </div>
  );
}
