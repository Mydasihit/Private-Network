import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Form, TextArea } from "@/components/form";
import { Badge, Facts, Notice, PageHeading } from "@/components/ui";
import { reviewPlacement } from "@/features/placements/actions";
import { Creative } from "@/features/placements/card";
import { signedUrls } from "@/features/placements/data";
import { placementStatus, type Agreed } from "@/features/placements/types";
import { formatNaira, formatTime } from "@/lib/format";
import { requireStaff } from "@/lib/session";

export const metadata: Metadata = { title: "Check proof" };
type Meta = { reported_views?: number; seen_before?: boolean };

export default async function Page({ params }: PageProps<"/admin/placements/[id]">) {
  const [{ supabase }, { id }] = await Promise.all([requireStaff("placements.review"), params]);
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [{ data: p, error }, visits] = await Promise.all([
    supabase.from("placements")
      .select("*, publishers(profiles(full_name), audience_profiles(typical_status_views, effective_to)), placement_evidence(*), placement_status_history(*)")
      .eq("id", id).maybeSingle(),
    supabase.rpc("placement_visits", { p_placement_id: id }).maybeSingle(),
  ]);
  if (error) throw new Error("Could not load the post", { cause: error });
  if (!p) notFound();
  const agreed = p.creative_snapshot as unknown as Agreed;
  const evidence = p.placement_evidence.toSorted((a, b) => b.submitted_at.localeCompare(a.submitted_at));
  const [files, proof] = await Promise.all([
    signedUrls(supabase, "creatives", [agreed.storage_path]),
    signedUrls(supabase, "evidence", evidence.map((e) => e.evidence_storage_path!)),
  ]);
  const tries = p.placement_status_history.filter((h) => h.new_status === "submitted").length;
  const usual = p.publishers?.audience_profiles.find((a) => !a.effective_to)?.typical_status_views;
  const [label, tone] = placementStatus(p);
  return (
    <div className="space-y-8">
      <div>
        <PageHeading title={p.publishers?.profiles?.full_name ?? "No name"} back={{ href: "/admin/placements", label: "proof" }}>{agreed.name}, {agreed.business_name}</PageHeading>
        <Badge label={label} tone={tone} />
      </div>
      <div className="grid gap-6 sm:grid-cols-2">
        <section>
          <h2 className="mb-2">What was approved</h2>
          <Creative url={files.get(agreed.storage_path) ?? null} video={agreed.asset_type === "video"} alt="Approved content" />
          <p className="mt-2 whitespace-pre-line">{agreed.caption}</p>
          {agreed.instructions && <p className="mt-2 text-muted">Rules: {agreed.instructions}</p>}
        </section>
        <section className="space-y-4">
          <h2>Their screenshot</h2>
          {evidence.length === 0 && <p className="text-muted">None yet.</p>}
          {evidence.map((e) => {
            const meta = e.metadata as Meta;
            return (
              <figure key={e.id} className="space-y-2">
                {meta.seen_before && <Notice tone="bad" title="This exact file was sent before">Check it is not copied from another post.</Notice>}
                <a href={proof.get(e.evidence_storage_path!) ?? undefined} target="_blank" rel="noopener noreferrer">
                  <Creative url={proof.get(e.evidence_storage_path!) ?? null} video={false} alt="Screenshot sent as proof" />
                </a>
                <figcaption className="text-muted">Sent {formatTime(e.submitted_at)}. They say {meta.reported_views?.toLocaleString("en-NG")} views.</figcaption>
              </figure>
            );
          })}
        </section>
      </div>
      <Facts items={[
        ["Reward", formatNaira(p.agreed_reward)],
        ["Accepted", formatTime(p.initiated_at)],
        ["Says they posted", p.published_at && formatTime(p.published_at)],
        ["Usual views (their estimate)", usual?.toLocaleString("en-NG")],
        ["Clicks on their link", `${visits.data?.clicks ?? 0}, from ${visits.data?.people ?? 0} visitors`],
        ["Last note", p.review_note],
      ]} />
      {p.placement_status === "submitted" && (
        <section className="grid gap-8 sm:grid-cols-2">
          <div><h2 className="mb-1">Approve</h2><p className="mb-3 text-muted">Pays {formatNaira(p.agreed_reward)} to their wallet now.</p>
            <Form action={reviewPlacement.bind(null, id, "approved")} submit={`Approve and pay ${formatNaira(p.agreed_reward)}`} /></div>
          {tries < 2 && (
            <div><h2 className="mb-3">Ask for another screenshot</h2>
              <Form action={reviewPlacement.bind(null, id, "revision_requested")} submit="Ask again" kind="secondary"><TextArea name="note_revision_requested" label="What is wrong" hint="They will see this. They get one more try." maxLength={500} /></Form></div>
          )}
          <div><h2 className="mb-3">Reject</h2>
            <Form action={reviewPlacement.bind(null, id, "rejected")} submit="Reject for good" kind="danger"><TextArea name="note_rejected" label="Reason" hint="They will see this. The place goes back to the campaign." maxLength={500} /></Form></div>
        </section>
      )}
    </div>
  );
}
