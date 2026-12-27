import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ButtonLink, Notice, Numbers, PageHeading } from "@/components/ui";
import { formatDate, formatNaira } from "@/lib/format";
import { staffPage } from "@/lib/session";
import type { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Reviews" };
const PAGE_SIZE = 25;

export default async function Page({ searchParams }: PageProps<"/admin">) {
  const params = await searchParams;
  const decided = params.show === "decided";
  const page = Math.max(1, Number(params.page) || 1);
  // Oldest first while waiting, so nobody is left behind. Newest first once decided.
  const cases = (db: Awaited<ReturnType<typeof createClient>>, types: string[]) => db
    .from("verification_cases")
    .select("id, verification_type, decision, created_at, resolved_at, profiles!verification_cases_user_id_fkey(full_name), organizations(name)", { count: "exact" })
    .in("verification_type", types)
    .in("case_status", decided ? ["resolved", "closed"] : ["open", "under_review", "escalated"])
    .order(decided ? "resolved_at" : "created_at", { ascending: !decided })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  const [{ supabase, permissions }, [everything, { data: o }, pending]] = await staffPage(undefined, (db) => Promise.all([
    cases(db, ["publisher", "advertiser"]),
    db.rpc("staff_overview").maybeSingle(),
    db.from("funding_transactions").select("id", { count: "exact", head: true }).eq("transaction_status", "pending").not("sent_at", "is", null),
  ]));
  const types = [
    permissions.includes("publishers.verify") && "publisher",
    permissions.includes("advertisers.verify") && "advertiser",
  ].filter((t): t is string => Boolean(t));

  if (types.length === 0) redirect(permissions.includes("finance.read") ? "/admin/money" : "/admin/team");

  // Someone who reviews only one kind of account sees only that kind.
  const { data, error, count } = types.length === 2 ? everything : await cases(supabase, types);
  if (error) throw new Error("Could not load reviews", { cause: error });
  const payer = permissions.includes("withdrawals.manage");
  const topUps = payer ? pending : null;
  const query = (p: number) => `/admin?${decided ? "show=decided&" : ""}page=${p}`;
  const tab = (active: boolean) => `inline-flex min-h-11 items-center border-b-4 font-semibold ${active ? "border-orchid" : "border-transparent text-muted"}`;

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <PageHeading title="Reviews" />
        <div className="flex flex-wrap gap-3">
          {permissions.includes("placements.review") && <ButtonLink href="/admin/placements" kind="secondary">Proof</ButtonLink>}
          {permissions.includes("campaigns.review") && <ButtonLink href="/admin/campaigns" kind="secondary">Campaigns</ButtonLink>}
          {permissions.includes("disputes.manage") && <ButtonLink href="/admin/disputes" kind="secondary">Disputes</ButtonLink>}
          {payer && <ButtonLink href="/admin/topups" kind="secondary">Top-ups</ButtonLink>}
          {payer && <ButtonLink href="/admin/withdrawals" kind="secondary">Withdrawals</ButtonLink>}
          {permissions.includes("finance.read") && <ButtonLink href="/admin/money" kind="secondary">Money</ButtonLink>}
          {permissions.includes("publishers.read") && <ButtonLink href="/admin/people" kind="secondary">People</ButtonLink>}
          {permissions.includes("files.delete") && <ButtonLink href="/admin/files" kind="secondary">Old files</ButtonLink>}
          {permissions.includes("settings.manage") && <ButtonLink href="/admin/settings" kind="secondary">Settings</ButtonLink>}
          {permissions.includes("roles.manage") && <ButtonLink href="/admin/team" kind="secondary">Team</ButtonLink>}
        </div>
      </div>
      {(params.done === "approved" || params.done === "rejected") && (
        <div className="mb-6"><Notice tone="good">{params.done === "approved" ? "Approved." : "Rejected."} They have been told.</Notice></div>
      )}
      {o && (
        <div className="mt-6 mb-8"><Numbers items={[
          ["Proof waiting", o.waiting_proof], ["Campaigns waiting", o.waiting_campaigns], ["Accounts waiting", o.waiting_people],
          ["Disputes waiting", o.waiting_disputes], ["Withdrawals waiting", o.waiting_withdrawals], ...(topUps ? [["Top-ups waiting", topUps.count ?? 0]] as [string, number][] : []), ["Campaigns running", o.running_campaigns],
          ["Verified publishers", `${o.verified_publishers} of ${o.publishers}`], ["Active in 30 days", o.active_publishers], ["Businesses", o.businesses],
          ["Approved posts", o.approved_posts],
          ...(o.revenue === null ? [] : [["Spent by businesses", formatNaira(o.campaign_spend)], ["Rewards earned", formatNaira(o.rewards)], ["Our revenue", formatNaira(o.revenue)]] as [string, string][]),
        ]} /></div>
      )}
      <h2 className="mb-1">Accounts to review</h2>
      <nav aria-label="Filter" className="flex gap-6 border-b border-line">
        <Link href="/admin" aria-current={decided ? undefined : "page"} className={tab(!decided)}>Waiting</Link>
        <Link href="/admin?show=decided" aria-current={decided ? "page" : undefined} className={tab(decided)}>Decided</Link>
      </nav>
      {data.length === 0 && <p className="py-10 text-muted">{decided ? "No decisions yet." : "Nothing is waiting for review."}</p>}
      <ul className="panel divide-y divide-line">
        {data.map((item) => (
          <li key={item.id}>
            <Link href={`/admin/cases/${item.id}`} className="flex min-h-16 items-center justify-between gap-4 py-3 hover:text-plum">
              <span>
                <span className="block font-bold">{item.organizations?.name ?? item.profiles?.full_name ?? "No name"}</span>
                <span className="text-muted">{item.verification_type === "publisher" ? "Publisher" : "Business"}{item.decision && `, ${item.decision}`}</span>
              </span>
              <span className="shrink-0 text-sm text-muted">{formatDate(item.resolved_at ?? item.created_at)}</span>
            </Link>
          </li>
        ))}
      </ul>
      {(count ?? 0) > PAGE_SIZE && (
        <nav aria-label="Pages" className="mt-6 flex justify-between">
          {page > 1 ? <ButtonLink href={query(page - 1)} kind="secondary">Previous</ButtonLink> : <span />}
          {page * PAGE_SIZE < (count ?? 0) && <ButtonLink href={query(page + 1)} kind="secondary">Next</ButtonLink>}
        </nav>
      )}
    </>
  );
}
