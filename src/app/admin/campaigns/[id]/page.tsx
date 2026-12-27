import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Form, TextArea } from "@/components/form";
import { ButtonLink, PageHeading } from "@/components/ui";
import { decideCampaign, decideEdit, staffSetPaused } from "@/features/campaigns/actions";
import { loadCampaign } from "@/features/campaigns/data";
import { CampaignBadge, CampaignFacts, campaignStatus, ChangeList, CostTable, CreativePreview } from "@/features/campaigns/view";
import { formatDate, formatNaira } from "@/lib/format";
import { staffPage } from "@/lib/session";

export const metadata: Metadata = { title: "Review campaign" };

export default async function Page({ params }: PageProps<"/admin/campaigns/[id]">) {
  const { id } = await params;
  const [{ permissions }, campaign] = await staffPage("campaigns.review", (supabase) => loadCampaign(supabase, id));
  if (!campaign) notFound();
  const status = campaign.campaign_status;
  const history = campaign.campaign_status_history.toSorted((a, b) => a.changed_at.localeCompare(b.changed_at));
  return (
    <div className="space-y-8">
      <div>
        <PageHeading title={campaign.name} back={{ href: "/admin/campaigns", label: "campaigns" }}>{campaign.advertisers?.business_name}</PageHeading>
        <CampaignBadge status={status} />
      </div>
      {campaign.edit && (
        <section className="space-y-5">
          <div><h2>Changes to review</h2><p className="text-muted">The approved version below keeps running until you decide. People who already accepted keep the version they agreed to.</p></div>
          <ChangeList campaign={campaign} changes={campaign.edit.changes} />
          {campaign.edit.changes.destination_url && <p><a href={campaign.edit.changes.destination_url} target="_blank" rel="noopener noreferrer nofollow" className="font-semibold text-plum underline">Open the new web page</a></p>}
          {("creative_asset_ids" in campaign.edit.changes || "caption" in campaign.edit.changes) && <CreativePreview campaign={campaign.edit.campaign} known={campaign.files.map((f) => f.id)} />}
          <div className="grid gap-8 sm:grid-cols-2">
            <Form action={decideEdit.bind(null, campaign.edit.id, campaign.edit.version, true)} submit="Approve changes" />
            <Form action={decideEdit.bind(null, campaign.edit.id, campaign.edit.version, false)} submit="Reject changes" kind="danger"><TextArea name="edit_reason" label="Why not" hint="They will see this." maxLength={500} /></Form>
          </div>
          <h2 className="border-t border-line pt-6">Approved version</h2>
        </section>
      )}
      <CreativePreview campaign={campaign} />
      <CampaignFacts campaign={campaign} />
      <CostTable summary={campaign.summary} total={campaign.live ? campaign.campaign_budgets?.allocated_amount : undefined} />
      <p>Set aside now: <strong className="tabular-nums">{formatNaira(campaign.summary.set_aside)}</strong></p>
      {permissions.includes("matching.manage") && <ButtonLink href={`/admin/campaigns/${id}/people`} kind="secondary">See who it reaches</ButtonLink>}
      {status === "pending_review" && (
        <section className="grid gap-8 sm:grid-cols-2">
          <div><h2 className="mb-3">Approve</h2><Form action={decideCampaign.bind(null, id, true)} submit="Approve" /></div>
          <div>
            <h2 className="mb-3">Reject</h2>
            <Form action={decideCampaign.bind(null, id, false)} submit="Reject" kind="danger"><TextArea name="reason" label="Reason" hint="They will see this." maxLength={500} /></Form>
          </div>
        </section>
      )}
      {(status === "active" || status === "paused") && (
        <section>
          <h2 className="mb-3">{status === "active" ? "Pause" : "Restart"}</h2>
          <Form action={staffSetPaused.bind(null, id, status === "active")} submit={status === "active" ? "Pause campaign" : "Restart campaign"} kind="secondary">
            <TextArea name="pause_reason" label="Reason" hint="They will see this." maxLength={500} />
          </Form>
        </section>
      )}
      <section>
        <h2 className="mb-2">History</h2>
        <ul className="panel divide-y divide-line">
          {history.map((h) => (
            <li key={h.id} className="flex justify-between gap-4 py-2.5">
              <span>{campaignStatus(h.new_status)[0]}{h.reason && <span className="block text-muted">{h.reason}</span>}</span>
              <span className="shrink-0 text-sm text-muted">{formatDate(h.changed_at)}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
