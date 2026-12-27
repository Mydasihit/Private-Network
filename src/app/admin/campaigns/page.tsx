import type { Metadata } from "next";
import Link from "next/link";
import { Badge, Notice, PageHeading } from "@/components/ui";
import { CampaignBadge } from "@/features/campaigns/view";
import { formatDate } from "@/lib/format";
import { staffPage } from "@/lib/session";

export const metadata: Metadata = { title: "Campaigns" };

export default async function Page({ searchParams }: PageProps<"/admin/campaigns">) {
  const params = await searchParams;
  const all = params.show === "all";
  const [, [{ data, error }, edits]] = await staffPage("campaigns.review", (supabase) => {
    const query = supabase.from("campaigns").select("id, name, campaign_status, submitted_at, advertisers(business_name)").not("submitted_at", "is", null);
    return Promise.all([
      all ? query.order("submitted_at", { ascending: false }).limit(100) : query.eq("campaign_status", "pending_review").order("submitted_at").limit(100),
      supabase.from("campaign_edits").select("id, campaign_id, created_at, campaigns(name, advertisers(business_name))").eq("edit_status", "pending").order("created_at").limit(100),
    ]);
  });
  const failed = error ?? edits.error;
  if (failed || !data || !edits.data) throw new Error("Could not load campaigns", { cause: failed });
  const changed = all ? [] : edits.data;
  const tab = (active: boolean) => `inline-flex min-h-11 items-center border-b-4 font-semibold ${active ? "border-orchid" : "border-transparent text-muted"}`;
  return (
    <>
      <PageHeading title="Campaigns" back={{ href: "/admin", label: "dashboard" }} />
      {(params.done === "approved" || params.done === "rejected") && (
        <div className="mb-6"><Notice tone="good">{params.done === "approved" ? "Approved." : "Rejected, and the money is back in their balance."} They have been told.</Notice></div>
      )}
      {(params.done === "edit_approved" || params.done === "edit_rejected") && (
        <div className="mb-6"><Notice tone="good">{params.done === "edit_approved" ? "The changes are live." : "Changes rejected. The approved version keeps running."} They have been told.</Notice></div>
      )}
      <nav aria-label="Filter" className="flex gap-6 border-b border-line">
        <Link href="/admin/campaigns" aria-current={all ? undefined : "page"} className={tab(!all)}>Waiting</Link>
        <Link href="/admin/campaigns?show=all" aria-current={all ? "page" : undefined} className={tab(all)}>Latest 100</Link>
      </nav>
      {data.length + changed.length === 0 && <p className="py-10 text-muted">{all ? "No campaigns yet." : "Nothing is waiting for review."}</p>}
      <ul className="panel divide-y divide-line">
        {changed.map((e) => (
          <li key={e.id}>
            <Link href={`/admin/campaigns/${e.campaign_id}`} className="flex min-h-16 items-center justify-between gap-4 py-3 hover:text-plum">
              <span><span className="block font-bold">{e.campaigns?.name}</span><span className="text-muted">{e.campaigns?.advertisers?.business_name}, {formatDate(e.created_at)}</span></span>
              <Badge label="Changes" tone="wait" />
            </Link>
          </li>
        ))}
        {data.map((c) => (
          <li key={c.id}>
            <Link href={`/admin/campaigns/${c.id}`} className="flex min-h-16 items-center justify-between gap-4 py-3 hover:text-plum">
              <span><span className="block font-bold">{c.name}</span><span className="text-muted">{c.advertisers?.business_name}, {formatDate(c.submitted_at!)}</span></span>
              <CampaignBadge status={c.campaign_status} />
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
