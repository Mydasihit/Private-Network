import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Form, TextArea } from "@/components/form";
import { ButtonLink, PageHeading } from "@/components/ui";
import { decideCampaign, staffSetPaused } from "@/features/campaigns/actions";
import { loadCampaign } from "@/features/campaigns/data";
import { CampaignBadge, CampaignFacts, campaignStatus, CostTable, CreativePreview } from "@/features/campaigns/view";
import { formatDate, formatNaira } from "@/lib/format";
import { requireStaff } from "@/lib/session";

export const metadata: Metadata = { title: "Review campaign" };

export default async function Page({ params }: PageProps<"/admin/campaigns/[id]">) {
  const [{ supabase, permissions }, { id }] = await Promise.all([requireStaff("campaigns.review"), params]);
  const campaign = await loadCampaign(supabase, id);
  if (!campaign) notFound();
  const status = campaign.campaign_status;
  const history = campaign.campaign_status_history.toSorted((a, b) => a.changed_at.localeCompare(b.changed_at));
  return (
    <div className="space-y-8">
      <div>
        <PageHeading title={campaign.name} back={{ href: "/admin/campaigns", label: "campaigns" }}>{campaign.advertisers?.business_name}</PageHeading>
        <CampaignBadge status={status} />
      </div>
      <CreativePreview campaign={campaign} />
      <CampaignFacts campaign={campaign} />
      <CostTable summary={campaign.summary} />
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
