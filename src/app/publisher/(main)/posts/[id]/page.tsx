import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Form, TextArea, TextField } from "@/components/form";
import { Badge, Facts, Notice, PageHeading } from "@/components/ui";
import { UploadField } from "@/components/upload-field";
import { openDispute } from "@/features/finance/actions";
import { cancelPlacement, createProofUpload, markPosted, submitProof } from "@/features/placements/actions";
import { requireOnboarded, signedUrls, siteUrl } from "@/features/placements/data";
import { ShareSteps } from "@/features/placements/share";
import { placementStatus, screenshotWindow, type Agreed } from "@/features/placements/types";
import { formatDate, formatNaira, formatTime } from "@/lib/format";

export const metadata: Metadata = { title: "Your post" };
const HOUR = 3_600_000;

export default async function Page({ params }: PageProps<"/publisher/posts/[id]">) {
  const [{ supabase, publisher }, { id }, site] = await Promise.all([requireOnboarded(), params, siteUrl()]);
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [placement, visits, setting, dispute] = await Promise.all([
    supabase.from("placements").select("*, tracking_links(tracking_code), placement_status_history(*)").eq("id", id).eq("publisher_id", publisher.id).maybeSingle(),
    supabase.rpc("placement_visits", { p_placement_id: id }).maybeSingle(),
    supabase.from("platform_settings").select("value").eq("key", "evidence_minimum_hours_live").single(),
    supabase.from("disputes").select("dispute_status, resolution").eq("placement_id", id).eq("dispute_type", "publisher").maybeSingle(),
  ]);
  if (placement.error) throw new Error("Could not load the post", { cause: placement.error });
  const p = placement.data;
  if (!p) notFound();

  const agreed = p.creative_snapshot as unknown as Agreed;
  const link = `${site}/l/${p.tracking_links[0]?.tracking_code}`;
  // People must be able to tell it is a paid post (PRD section 15).
  const text = [agreed.caption, agreed.call_to_action, link, "#ad"].filter(Boolean).join("\n");
  const minimumHours = Number(setting.data?.value ?? 12);
  const minimum = minimumHours * HOUR;
  const takeIt = screenshotWindow(minimumHours);
  const now = new Date().getTime(); // this page is always rendered for the request
  const due = new Date(p.evidence_due_at!).getTime();
  const ready = p.published_at ? new Date(p.published_at).getTime() + minimum : 0;
  const toPost = p.placement_status === "ready_to_publish" && now <= due - minimum;
  const toProve = (p.placement_status === "awaiting_evidence" || p.can_resubmit) && now <= due;
  const url = (await signedUrls(supabase, "creatives", [agreed.storage_path])).get(agreed.storage_path);
  const [label, tone] = placementStatus(p);
  const video = agreed.asset_type === "video";

  return (
    <div className="space-y-8">
      <div>
        <PageHeading title={agreed.name} back={{ href: "/publisher/posts", label: "posts" }}>{agreed.business_name}</PageHeading>
        <div className="flex items-center gap-3"><Badge label={label} tone={tone} /><strong className="tabular-nums">{formatNaira(p.agreed_reward)}</strong></div>
      </div>

      {toPost && (
        <>
          <Notice tone="wait">Post it by <strong>{formatTime(due - minimum)}</strong>, or your place goes to someone else.</Notice>
          {agreed.instructions && <Notice title="Rules from the business"><p className="whitespace-pre-line">{agreed.instructions}</p></Notice>}
          {url ? <ShareSteps text={text} fileUrl={url} video={video} /> : <Notice tone="bad">The content did not load. Reload the page.</Notice>}
          <section className="border-t border-line pt-6">
            <h2>Is it on your Status?</h2>
            <p className="mt-1 mb-4 text-muted">Tap this only after you have posted. It starts the clock for your proof. <strong>{takeIt}</strong></p>
            <Form action={markPosted.bind(null, p.id)} submit="I have posted it" />
          </section>
        </>
      )}
      {toProve && now < ready && (
        <Notice tone="wait" title="Leave it up for now">
          <strong>{takeIt}</strong> Come back after <strong>{formatTime(ready)}</strong> and send it by <strong>{formatTime(due)}</strong>.
        </Notice>
      )}
      {toProve && now >= ready && (
        <section className="space-y-4">
          {p.can_resubmit && <Notice tone="bad" title="We need another screenshot">{p.review_note}</Notice>}
          <div>
            <h2>Send your proof</h2>
            <p className="mt-1 font-semibold">{takeIt}</p>
            <p className="mt-1 text-muted">Open your Status, swipe up to show who has seen it, and take a screenshot that shows the post, how long it has been up and the number of views. Send it by {formatTime(due)}.</p>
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

      <section>
        <h2 className="mb-2">Your link</h2>
        <Facts items={[
          ["Link", <span key="l" className="select-all">{link}</span>],
          ["Clicks", (visits.data?.clicks ?? 0).toLocaleString("en-NG")],
          ["Different visitors", (visits.data?.people ?? 0).toLocaleString("en-NG")],
        ]} />
        <p className="mt-2 text-sm text-muted">These count taps on the link, not how many people saw your post. They do not change what you earn.</p>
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
