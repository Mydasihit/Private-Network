import type { Metadata } from "next";
import Link from "next/link";
import { ButtonLink, Facts, Notice, Numbers, PageHeading, StatusBadge } from "@/components/ui";
import { VerificationNotice } from "@/components/verification-notice";
import { CampaignBadge, campaignDates } from "@/features/campaigns/view";
import { formatNaira } from "@/lib/format";
import { requireAdvertiser } from "@/lib/session";

export const metadata: Metadata = { title: "Your business" };

export default async function Page() {
  const { supabase, advertiser, organization, publisher } = await requireAdvertiser();
  const [{ data: campaigns, error }, overview] = await Promise.all([supabase.from("campaigns")
    .select("id, name, campaign_status, start_date, end_date").eq("advertiser_id", advertiser.id)
    .order("created_at", { ascending: false }).limit(100),
    supabase.rpc("advertiser_overview", { p_advertiser_id: advertiser.id }).single()]);
  const o = overview.data;
  if (error) throw new Error("Could not load campaigns", { cause: error });
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <PageHeading title={advertiser.business_name} />
        <StatusBadge status={organization.organization_status === "active" ? advertiser.verification_status : "suspended"} />
      </div>
      {organization.organization_status !== "active"
        ? <Notice tone="bad" title="This business is suspended">Contact support if you think this is a mistake.</Notice>
        : <VerificationNotice supabase={supabase} status={advertiser.verification_status} type="advertiser"
            verified="You can send campaigns for review." />}
      {o && campaigns.length > 0 && (
        <Numbers items={[
          ["Running", o.running.toLocaleString("en-NG")], ["Finished", o.finished.toLocaleString("en-NG")], ["Approved posts", o.approved.toLocaleString("en-NG")],
          ["Clicks", o.clicks.toLocaleString("en-NG")], ["Spent", formatNaira(o.spent)], ["Left in campaigns", formatNaira(o.remaining)],
        ]} />
      )}
      {organization.organization_status === "active" && (
        <section>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <h2>Campaigns</h2>
            <ButtonLink href="/advertiser/campaigns/new">New campaign</ButtonLink>
          </div>
          {campaigns.length === 0 && <p className="text-muted">Create your first campaign. You only pay when you send it for review.</p>}
          <ul className="divide-y divide-line">
            {campaigns.map((c) => (
              <li key={c.id}>
                <Link href={`/advertiser/campaigns/${c.id}`} className="flex min-h-16 items-center justify-between gap-4 py-3 hover:bg-wash">
                  <span><span className="block font-bold">{c.name}</span><span className="text-sm text-muted">{campaignDates(c) || "No dates yet"}</span></span>
                  <CampaignBadge status={c.campaign_status} />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      <h2>Business details</h2>
      <Facts items={[
        ["Industry", advertiser.industry],
        ["Location", [organization.city, organization.state].filter(Boolean).join(", ")],
        ["Website", advertiser.website_url],
        ["Registration number", organization.registration_number],
      ]} />
      <div className="flex flex-wrap gap-3">
        <ButtonLink href="/advertiser/wallet" kind="secondary">Wallet</ButtonLink>
        {organization.organization_status === "active" && <ButtonLink href="/advertiser/business" kind="secondary">Edit business details</ButtonLink>}
      </div>
      {!publisher && <p>Want to earn by sharing too? <Link href="/start" className="font-semibold text-indigo underline">Become a publisher</Link></p>}
    </div>
  );
}
