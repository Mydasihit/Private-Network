import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Form, TextArea, TextField } from "@/components/form";
import { Badge, Facts, Notice, PageHeading } from "@/components/ui";
import { UploadField } from "@/components/upload-field";
import { openDispute } from "@/features/finance/actions";
import { cancelPlacement, createProofUpload, markPosted, submitProof } from "@/features/placements/actions";
import { requireOnboarded, signedUrls, siteUrl } from "@/features/placements/data";
import { ShareSteps } from "@/features/placements/share";
import { placementStatus, type Agreed } from "@/features/placements/types";
import { formatDate, formatNaira, formatTime } from "@/lib/format";

export const metadata: Metadata = { title: "Your post" };
const HOUR = 3_600_000;

export default async function Page({ params }: PageProps<"/publisher/posts/[id]">) {
  const [{ supabase, publisher }, { id }, site] = await Promise.all([requireOnboarded(), params, siteUrl()]);
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [placement, visits, setting, dispute, clicked] = await Promise.all([
    supabase.from("placements").select("*, tracking_links(tracking_code), placement_status_history(*)").eq("id", id).eq("publisher_id", publisher.id).maybeSingle(),
    supabase.rpc("placement_visits", { p_placement_id: id }).maybeSingle(),
    supabase.from("platform_settings").select("value").eq("key", "evidence_minimum_hours_live").single(),
    supabase.from("disputes").select("dispute_status, resolution").eq("placement_id", id).eq("dispute_type", "publisher").maybeSingle(),
    supabase.rpc("placement_clicks", { p_placement_id: id }).maybeSingle(),
  ]);
  if (placement.error) throw new Error("Could not load the post", { cause: placement.error });
  const p = placement.data;
  if (!p) notFound();

  const agreed = p.creative_snapshot as unknown as Agreed;
  const link = `${site}/l/${p.tracking_links[0]?.tracking_code}`;
  // People must be able to tell it is a paid post (PRD section 15).
  const text = [agreed.caption, agreed.call_to_action, link, "#ad"].filter(Boolean).join("\n");
  const minimum = Number(setting.data?.value ?? 12) * HOUR;
  const now = new Date().getTime(); // this page is always rendered for the request
  const due = new Date(p.evidence_due_at!).getTime();
  const ready = p.published_at ? new Date(p.published_at).getTime() + minimum : 0;
  const toPost = p.placement_status === "ready_to_publish" && now <= due - minimum;
  const toProve = (p.placement_status === "awaiting_evidence" || p.can_resubmit) && now <= due;
  const files = agreed.files ?? [{ path: agreed.storage_path, type: agreed.asset_type }];
  const urls = await signedUrls(supabase, "creatives", files.map((f) => f.path));
  const share = files.map((f) => ({ url: urls.get(f.path), video: f.type === "video" }));
  const [label, tone] = placementStatus(p);
  // Nothing comes back when clicks were not part of the deal.
  const clicks = p.agreed_click_reward === null ? null : clicked.data;

  return (
    <div className="space-y-8">
      <div>
        <PageHeading title={agreed.name} back={{ href: "/publisher/posts", label: "posts" }}>{agreed.business_name}</PageHeading>
        <div className="flex items-center gap-3"><Badge label={label} tone={tone} /><strong className="tabular-nums">{formatNaira(p.agreed_reward)}{clicks && ` + ${formatNaira(clicks.pay)} a click`}</strong></div>
      </div>

      {toPost && (
        <>
          <Notice tone="wait">Post it by <strong>{formatTime(due - minimum)}</strong>, or your place goes to someone else.</Notice>
          {agreed.instructions && <Notice title="Rules from the business"><p className="whitespace-pre-line">{agreed.instructions}</p></Notice>}
          {share.every((f): f is { url: string; video: boolean } => Boolean(f.url)) ? <ShareSteps text={text} files={share} /> : <Notice tone="bad">The content did not load. Reload the page.</Notice>}
          <section className="border-t border-line pt-6">
            <h2>Is it on your Status?</h2>
            <p className="mt-1 mb-4 text-muted">Tap this only after you have posted. It starts the clock for your proof.</p>
            <Form action={markPosted.bind(null, p.id)} submit="I have posted it" />
          </section>
        </>
      )}
      {toProve && now < ready && (
        <Notice tone="wait" title="Leave it up for now">
          Come back after <strong>{formatTime(ready)}</strong> and send a screenshot by <strong>{formatTime(due)}</strong>.
        </Notice>
      )}
      {toProve && now >= ready && (
        <section className="space-y-4">
          {p.can_resubmit && <Notice tone="bad" title="We need another screenshot">{p.review_note}</Notice>}
          <div>
            <h2>Send your proof</h2>
            <p className="mt-1 text-muted">Open your Status, swipe up to show who has seen it, and take a screenshot that shows the post{agreed.files && " (the first of the carousel is enough)"}, how long it has been up and the number of views. Send it by {formatTime(due)}.</p>
          </div>
          <Form action={submitProof.bind(null, p.id)} submit="Send proof">
            <UploadField label="Screenshot" hint="JPG, PNG or WebP, up to 8 MB." accept="image/jpeg,image/png,image/webp" megabytes={8} start={createProofUpload} />
            <TextField name="views" label="How many views does it show?" inputMode="numeric" maxLength={7} />
          </Form>
        </section>
      )}
      {!toPost && !toProve && ["ready_to_publish", "awaiting_evidence", "expired"].includes(p.placement_status) && <Notice title="This post ran out of time">Its place went back to the campaign, so it will not be paid.</Notice>}
      {["submitted", "under_verification"].includes(p.placement_status) && <Notice tone="wait" title="We are checking your proof">You will see the result here.</Notice>}
      {p.placement_status === "completed" && <Notice tone="good" title={`${formatNaira(p.agreed_reward)} added to your earnings`}>Thank you for posting.</Notice>}
      {p.placement_status === "rejected" && !p.can_resubmit && <Notice tone="bad" title="This post was not approved">{p.review_note}</Notice>}
      {dispute.data && (dispute.data.dispute_status === "resolved"
        ? <Notice title="We looked at it again">{dispute.data.resolution}</Notice>
        : <Notice tone="wait" title="We are looking at it again">You will see the answer here.</Notice>)}
      {p.placement_status === "rejected" && !p.can_resubmit && !dispute.data && (
        <details className="border-t border-line pt-4">
          <summary className="min-h-11 cursor-pointer py-2 font-semibold text-plum">I think this is wrong</summary>
          <div className="mt-2"><Form action={openDispute.bind(null, p.id, "publisher", `/publisher/posts/${p.id}`)} submit="Ask for another look" kind="secondary">
            <TextArea name="description" label="What did we get wrong?" hint="You can ask once for each post." maxLength={1000} />
          </Form></div>
        </details>
      )}

      {clicks && clicks.state !== "void" && (
        <section>
          <h2 className="mb-2">Earned from clicks</h2>
          <div className="flex items-center justify-between gap-4 rounded-2xl bg-lilac p-4">
            <p><strong className="block text-2xl leading-tight text-plum tabular-nums">{formatNaira(clicks.amount)}</strong>
              <span className="text-sm">{clicks.counted.toLocaleString("en-NG")} of up to {clicks.most.toLocaleString("en-NG")} clicks, {formatNaira(clicks.pay)} each</span></p>
            <Badge label={clicks.state === "settled" ? "Final" : clicks.state === "review" ? "Checking" : "Waiting"} tone={clicks.state === "settled" ? "good" : "wait"} />
          </div>
          <p className="mt-2 text-sm text-muted">{clicks.state === "settled" ? "These clicks have been checked and settled."
            : clicks.state === "review" ? "Our team is checking these clicks before they are paid."
            : !clicks.ends_at ? "Clicks count from the moment you share your link until 24 hours after you post."
            : `Clicks count until ${formatTime(clicks.ends_at)}. We check them and pay them after ${formatTime(clicks.pays_at)}, once your post is approved.`}
            {clicks.budget_used_up && clicks.state === "open" && " The campaign's budget for clicks is used up, so new clicks do not earn. Your post is still paid."}</p>
        </section>
      )}
      <section>
        <h2 className="mb-2">Your link</h2>
        <Facts items={[
          ["Link", <span key="l" className="select-all">{link}</span>],
          ["Clicks", (visits.data?.clicks ?? 0).toLocaleString("en-NG")],
          ["Different visitors", (visits.data?.people ?? 0).toLocaleString("en-NG")],
        ]} />
        <p className="mt-2 text-sm text-muted">These count taps on the link, not how many people saw your post. {clicks ? "Repeat clicks, your own clicks and clicks we do not trust are in this number, but do not earn." : "They do not change what you earn."}</p>
      </section>
      <section>
        <h2 className="mb-2">History</h2>
        <ul className="panel divide-y divide-line">
          {p.placement_status_history.filter((h) => !["initiated", "under_verification", "reward_pending", "reward_credited"].includes(h.new_status))
            .toSorted((a, b) => a.changed_at.localeCompare(b.changed_at)).map((h) => (
              <li key={h.id} className="flex justify-between gap-4 py-2.5">
                <span>{{ ready_to_publish: "Accepted", awaiting_evidence: "Posted", submitted: "Proof sent" }[h.new_status as string] ?? placementStatus({ placement_status: h.new_status, can_resubmit: false })[0]}</span>
                <span className="shrink-0 text-sm text-muted">{formatDate(h.changed_at)}</span>
              </li>
            ))}
        </ul>
      </section>
      {["ready_to_publish", "awaiting_evidence"].includes(p.placement_status) && (
        <details className="border-t border-line pt-4">
          <summary className="min-h-11 cursor-pointer py-2 font-semibold text-bad">Give up this place</summary>
          <p className="mt-2 mb-4 text-muted">You will not be paid for it. You can accept again if there is still room.</p>
          <Form action={cancelPlacement.bind(null, p.id)} submit="Give up my place" kind="danger" />
        </details>
      )}
    </div>
  );
}
