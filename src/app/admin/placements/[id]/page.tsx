import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Form, TextArea } from "@/components/form";
import { Badge, Facts, Notice, PageHeading } from "@/components/ui";
import { resolveDispute, reversePlacement } from "@/features/finance/actions";
import { reviewClicks, reviewPlacement } from "@/features/placements/actions";
import { CarouselFiles, Creative } from "@/features/placements/card";
import { signedUrls } from "@/features/placements/data";
import { placementStatus, type Agreed } from "@/features/placements/types";
import { formatNaira, formatTime } from "@/lib/format";
import { staffPage } from "@/lib/session";

export const metadata: Metadata = { title: "Check proof" };
const FLAGS: Record<string, string> = {
  reused_screenshot: "This exact screenshot was sent for another post.",
  views_above_audience: "The views are higher than the audience they told us about.",
  repeated_clicks: "Most clicks on their link come from the same few phones.",
  clicks_above_views: "There are more clicks than their views can explain.",
  click_burst: "Many clicks came within a few minutes.",
  click_networks: "Many clicks came from the same few internet connections.",
  past_rejections: "They have had two or more posts rejected.",
  shared_bank_account: "Another publisher uses the same bank account.",
};
type Meta = { reported_views?: number; seen_before?: boolean };

export default async function Page({ params }: PageProps<"/admin/placements/[id]">) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [{ supabase, permissions }, [{ data: p, error }, visits, flags, clicked]] = await staffPage("placements.review", (db) => Promise.all([
    db.from("placements")
      .select("*, publishers(profiles(full_name), audience_profiles(typical_status_views, effective_to)), placement_evidence(*), placement_status_history(*), disputes(*), reward_obligations(reward_type, obligation_status, recovered_amount, reward_amount)")
      .eq("id", id).maybeSingle(),
    db.rpc("placement_visits", { p_placement_id: id }).maybeSingle(),
    db.rpc("placement_flags", { p_placement_id: id }),
    db.rpc("placement_clicks", { p_placement_id: id }).maybeSingle(),
  ]));
  if (error) throw new Error("Could not load the post", { cause: error });
  if (!p) notFound();
  const agreed = p.creative_snapshot as unknown as Agreed;
  const evidence = p.placement_evidence.toSorted((a, b) => b.submitted_at.localeCompare(a.submitted_at));
  const [files, proof] = await Promise.all([
    signedUrls(supabase, "creatives", agreed.files?.map((f) => f.path) ?? [agreed.storage_path]),
    signedUrls(supabase, "evidence", evidence.map((e) => e.evidence_storage_path!)),
  ]);
  const tries = p.placement_status_history.filter((h) => h.new_status === "submitted").length;
  const usual = p.publishers?.audience_profiles.find((a) => !a.effective_to)?.typical_status_views;
  const reversed = p.reward_obligations.filter((r) => r.obligation_status === "reversed");
  const sum = (pick: (r: (typeof reversed)[number]) => number) => reversed.reduce((total, r) => total + Math.round(pick(r) * 100), 0) / 100;
  const clicks = clicked.data;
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
          {agreed.files ? <><p className="text-muted">A carousel. They post all of these, in order.</p>
            <CarouselFiles files={agreed.files.map((f) => ({ id: f.id, video: f.type === "video", url: files.get(f.path) ?? null }))} name={agreed.name} /></>
            : <Creative url={files.get(agreed.storage_path) ?? null} video={agreed.asset_type === "video"} alt="Approved content" />}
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
        ["Pay for the post", formatNaira(p.agreed_reward)],
        ...(clicks ? [["Pay for clicks", `${formatNaira(clicks.pay)} each, up to ${clicks.most}`]] as [string, string][] : []),
        ["Accepted", formatTime(p.initiated_at)],
        ["Says they posted", p.published_at && formatTime(p.published_at)],
        ["Usual views (their estimate)", usual?.toLocaleString("en-NG")],
        ["Clicks on their link", `${visits.data?.clicks ?? 0}, from ${visits.data?.people ?? 0} visitors`],
        ["Last note", p.review_note],
      ]} />
      {clicks && clicks.state !== "void" && (
        <section className="space-y-3">
          <h2>Clicks they earn from</h2>
          <p><strong className="tabular-nums">{formatNaira(clicks.amount)}</strong> for {clicks.counted.toLocaleString("en-NG")} {clicks.counted === 1 ? "click" : "clicks"}. Repeat visits, their own clicks and clicks over the limits are already left out.</p>
          {clicks.state === "settled" ? <p className="text-muted">Settled.</p>
            : clicks.state === "open" ? <p className="text-muted">{clicks.pays_at ? `Paid by itself after ${formatTime(clicks.pays_at)} if the post is approved and nothing looks wrong.` : "They have not posted yet."}</p>
            : (
              <>
                <Notice tone="wait" title="These clicks need a decision">Something looked odd, so they were not paid by themselves. The reasons are at the top.</Notice>
                <div className="grid gap-8 sm:grid-cols-2">
                  <div><p className="mb-3 text-muted">Adds {formatNaira(clicks.amount)} to their earnings now.</p><Form action={reviewClicks.bind(null, id, true)} submit={`Pay ${formatNaira(clicks.amount)} for clicks`} /></div>
                  <Form action={reviewClicks.bind(null, id, false)} submit="Refuse the clicks" kind="danger"><TextArea name="clicks_note" label="Reason" hint="They will see this. The post stays paid, and this money goes back to the campaign." maxLength={500} /></Form>
                </div>
              </>
            )}
        </section>
      )}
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
      {reversed.length > 0 && <Notice tone="bad" title="This reward was taken back">{formatNaira(sum((r) => r.recovered_amount ?? 0))} of {formatNaira(sum((r) => r.reward_amount))} was recovered.</Notice>}
      {p.placement_status === "completed" && permissions.includes("disputes.manage") && (
        <details className="border-t border-line pt-4">
          <summary className="min-h-11 cursor-pointer py-2 font-semibold text-bad">Take the reward back</summary>
          <div className="mt-2 space-y-4">
            <p className="text-muted">For fraud found after payment. This covers the post and its clicks. We take what they have not withdrawn yet, never more, and return it with our fee to the campaign.</p>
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
