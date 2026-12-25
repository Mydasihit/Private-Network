import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ButtonLink, Notice, PageHeading } from "@/components/ui";
import { formatDate } from "@/lib/format";
import { requireStaff } from "@/lib/session";

export const metadata: Metadata = { title: "Reviews" };
const PAGE_SIZE = 25;

export default async function Page({ searchParams }: PageProps<"/admin">) {
  const [{ supabase, permissions }, params] = await Promise.all([requireStaff(), searchParams]);
  const decided = params.show === "decided";
  const page = Math.max(1, Number(params.page) || 1);
  const types = [
    permissions.includes("publishers.verify") && "publisher",
    permissions.includes("advertisers.verify") && "advertiser",
  ].filter((t): t is string => Boolean(t));

  if (types.length === 0) redirect(permissions.includes("finance.read") ? "/admin/money" : "/admin/team");

  // Oldest first while waiting, so nobody is left behind. Newest first once decided.
  const { data, error, count } = await supabase
    .from("verification_cases")
    .select("id, verification_type, decision, created_at, resolved_at, profiles!verification_cases_user_id_fkey(full_name), organizations(name)", { count: "exact" })
    .in("verification_type", types)
    .in("case_status", decided ? ["resolved", "closed"] : ["open", "under_review", "escalated"])
    .order(decided ? "resolved_at" : "created_at", { ascending: !decided })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  if (error) throw new Error("Could not load reviews", { cause: error });
  const query = (p: number) => `/admin?${decided ? "show=decided&" : ""}page=${p}`;
  const tab = (active: boolean) => `inline-flex min-h-11 items-center border-b-4 font-semibold ${active ? "border-marigold" : "border-transparent text-muted"}`;

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <PageHeading title="Reviews" />
        <div className="flex flex-wrap gap-3">
          {permissions.includes("placements.review") && <ButtonLink href="/admin/placements" kind="secondary">Proof</ButtonLink>}
          {permissions.includes("campaigns.review") && <ButtonLink href="/admin/campaigns" kind="secondary">Campaigns</ButtonLink>}
          {permissions.includes("disputes.manage") && <ButtonLink href="/admin/disputes" kind="secondary">Disputes</ButtonLink>}
          {permissions.includes("withdrawals.manage") && <ButtonLink href="/admin/withdrawals" kind="secondary">Withdrawals</ButtonLink>}
          {permissions.includes("finance.read") && <ButtonLink href="/admin/money" kind="secondary">Money</ButtonLink>}
          {permissions.includes("roles.manage") && <ButtonLink href="/admin/team" kind="secondary">Team</ButtonLink>}
        </div>
      </div>
      {(params.done === "approved" || params.done === "rejected") && (
        <div className="mb-6"><Notice tone="good">{params.done === "approved" ? "Approved." : "Rejected."} They have been told.</Notice></div>
      )}
      <nav aria-label="Filter" className="flex gap-6 border-b border-line">
        <Link href="/admin" aria-current={decided ? undefined : "page"} className={tab(!decided)}>Waiting</Link>
        <Link href="/admin?show=decided" aria-current={decided ? "page" : undefined} className={tab(decided)}>Decided</Link>
      </nav>
      {data.length === 0 && <p className="py-10 text-muted">{decided ? "No decisions yet." : "Nothing is waiting for review."}</p>}
      <ul className="divide-y divide-line">
        {data.map((item) => (
          <li key={item.id}>
            <Link href={`/admin/cases/${item.id}`} className="flex min-h-16 items-center justify-between gap-4 py-3 hover:bg-wash">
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
