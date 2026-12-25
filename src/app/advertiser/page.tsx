import type { Metadata } from "next";
import Link from "next/link";
import { ButtonLink, Facts, Notice, PageHeading, StatusBadge } from "@/components/ui";
import { VerificationNotice } from "@/components/verification-notice";
import { requireAdvertiser } from "@/lib/session";

export const metadata: Metadata = { title: "Your business" };

export default async function Page() {
  const { supabase, advertiser, organization, publisher } = await requireAdvertiser();
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <PageHeading title={advertiser.business_name} />
        <StatusBadge status={organization.organization_status === "active" ? advertiser.verification_status : "suspended"} />
      </div>
      {organization.organization_status !== "active"
        ? <Notice tone="bad" title="This business is suspended">Contact support if you think this is a mistake.</Notice>
        : <VerificationNotice supabase={supabase} status={advertiser.verification_status} type="advertiser"
            verified="Campaigns are not open yet. You will create them here when they are." />}
      <Facts items={[
        ["Industry", advertiser.industry],
        ["Location", [organization.city, organization.state].filter(Boolean).join(", ")],
        ["Website", advertiser.website_url],
        ["Registration number", organization.registration_number],
      ]} />
      <div className="flex flex-wrap gap-3">
        <ButtonLink href="/advertiser/wallet">Wallet</ButtonLink>
        {organization.organization_status === "active" && <ButtonLink href="/advertiser/business" kind="secondary">Edit business details</ButtonLink>}
      </div>
      {!publisher && <p>Want to earn by sharing too? <Link href="/start" className="font-semibold text-indigo underline">Become a publisher</Link></p>}
    </div>
  );
}
