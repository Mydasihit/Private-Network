import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Form, TextArea } from "@/components/form";
import { Badge, Facts, Notice, PageHeading } from "@/components/ui";
import { resolveDispute, reversePlacement } from "@/features/finance/actions";
import { reviewPlacement } from "@/features/placements/actions";
import { Creative } from "@/features/placements/card";
import { signedUrls } from "@/features/placements/data";
import { placementStatus, type Agreed } from "@/features/placements/types";
import { formatNaira, formatTime } from "@/lib/format";
import { requireStaff } from "@/lib/session";

export const metadata: Metadata = { title: "Check proof" };
const FLAGS: Record<string, string> = {
  reused_screenshot: "This exact screenshot was sent for another post.",
  views_above_audience: "The views are higher than the audience they told us about.",
  repeated_clicks: "Most clicks on their link come from the same few phones.",
  past_rejections: "They have had two or more posts rejected.",
  shared_bank_account: "Another publisher uses the same bank account.",
};
type Meta = { reported_views?: number; seen_before?: boolean };

export default async function Page({ params }: PageProps<"/admin/placements/[id]">) {
  const [{ supabase, permissions }, { id }] = await Promise.all([requireStaff("placements.review"), params]);
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [{ data: p, error }, visits, flags] = await Promise.all([
    supabase.from("placements")
      .select("*, publishers(profiles(full_name), audience_profiles(typical_status_views, effective_to)), placement_evidence(*), placement_status_history(*), disputes(*), reward_obligations(obligation_status, recovered_amount)")
      .eq("id", id).maybeSingle(),
    supabase.rpc("placement_visits", { p_placement_id: id }).maybeSingle(),
    supabase.rpc("placement_flags", { p_placement_id: id }),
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
  const reward = [p.reward_obligations].flat()[0];
  const [label, tone] = placementStatus(p);
  return (
    <div className="space-y-8">
      <div>
        <PageHeading title={p.publishers?.profiles?.full_name ?? "No name"} back={{ href: "/admin/placements", label: "proof" }}>{agreed.name}, {agreed.business_name}</PageHeading>
        <Badge label={label} tone={tone} />
      </div>
      {(flags.data?.length ?? 0) > 0 && (
        <Notice tone="bad" title="Look closely"><ul className="list-disc pl-5">{flags.data!.map((f) => <li key={f}>{FLAGS[f] ?? f}</li>)}</ul></Notice>
      )}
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
                {e.file_deleted_at ? <p className="rounded-2xl bg-wash p-4 text-muted">Deleted {formatTime(e.file_deleted_at)}, past its keeping time.</p> : <a href={proof.get(e.evidence_storage_path!) ?? undefined} target="_blank" rel="noopener noreferrer">
                  <Creative url={proof.get(e.evidence_storage_path!) ?? null} video={false} alt="Screenshot sent as proof" />
                </a>}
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
      {p.disputes.map((d) => (
        <section key={d.id} className="space-y-4 border-t border-line pt-6">
          <h2>{d.dispute_type === "publisher" ? "They say the rejection was wrong" : "The business reported this post"}</h2>
          <p className="whitespace-pre-line">{d.description}</p>
          {d.dispute_status === "resolved" ? <Notice title={`Settled ${formatTime(d.resolved_at!)}`}>{d.resolution}</Notice> : permissions.includes("disputes.manage") && (
            <div className="grid gap-8 sm:grid-cols-2">
              <Form action={resolveDispute.bind(null, d.id, true)} submit={d.dispute_type === "publisher" ? `Agree and pay ${formatNaira(p.agreed_reward)}` : "Agree and take the reward back"} kind={d.dispute_type === "publisher" ? "primary" : "danger"}>
                <TextArea name="agree_note" label="Explain" hint="They will see this." maxLength={1000} />
              </Form>
              <Form action={resolveDispute.bind(null, d.id, false)} submit="Keep the decision" kind="secondary">
                <TextArea name="disagree_note" label="Explain" hint="They will see this." maxLength={1000} />
              </Form>
            </div>
          )}
        </section>
      ))}
      {reward?.obligation_status === "reversed" && <Notice tone="bad" title="This reward was taken back">{formatNaira(reward.recovered_amount ?? 0)} of {formatNaira(p.agreed_reward)} was recovered.</Notice>}
      {p.placement_status === "completed" && permissions.includes("disputes.manage") && (
        <details className="border-t border-line pt-4">
          <summary className="min-h-11 cursor-pointer py-2 font-semibold text-bad">Take the reward back</summary>
          <div className="mt-2 space-y-4">
            <p className="text-muted">For fraud found after payment. We take what they have not withdrawn yet, never more, and return it with our fee to the campaign.</p>
            <Form action={reversePlacement.bind(null, id)} submit="Take it back" kind="danger"><TextArea name="reverse_reason" label="Reason" hint="They will see this." maxLength={500} /></Form>
          </div>
        </details>
      )}
      {p.placement_status === "submitted" && (
        <section className="grid gap-8 sm:grid-cols-2">
          <div><h2 className="mb-1">Approve</h2><p className="mb-3 text-muted">Adds {formatNaira(p.agreed_reward)} to their earnings now.</p>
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
