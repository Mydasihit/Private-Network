import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { Icon } from "@/components/icons";
import { Chips, Numbers, PageHeading } from "@/components/ui";
import { Ring, TrendChart, type Series } from "@/features/dashboard/charts";
import { formatNaira, formatTime } from "@/lib/format";
import { staffPage } from "@/lib/session";
import type { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Dashboard" };

const RANGES = { "7d": "Last 7 days", "30d": "Last 30 days", "12m": "Last 12 months" };
// Checked for colour blindness and contrast on white.
const [VIOLET, PINK, AMBER, TEAL] = ["#6d28d9", "#d9468f", "#c98500", "#1b9a8a"];

const day = new Intl.DateTimeFormat("en-NG", { day: "numeric", month: "short", timeZone: "UTC" });
const month = new Intl.DateTimeFormat("en-NG", { month: "short", year: "2-digit", timeZone: "UTC" });
const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);

export default async function Page({ searchParams }: PageProps<"/admin">) {
  const { range: asked } = await searchParams;
  const range = (typeof asked === "string" && asked in RANGES ? asked : "30d") as keyof typeof RANGES;
  const [{ permissions }, [overview, activity, states, topUps, news]] = await staffPage(undefined, (db) => Promise.all([
    db.rpc("staff_overview").maybeSingle(),
    db.rpc("staff_activity", { p_range: range }),
    db.rpc("staff_campaign_states"),
    db.from("funding_transactions").select("id", { count: "exact", head: true }).eq("transaction_status", "pending").not("sent_at", "is", null),
    latestNews(db),
  ]));
  // The numbers are for people who look after campaigns or money. Others go straight to their work.
  if (!permissions.includes("finance.read") && !permissions.includes("campaigns.review")) redirect("/admin/reviews");
  const failed = overview.error ?? activity.error ?? states.error;
  const o = overview.data;
  if (failed || !o || !activity.data || !states.data) throw new Error("Could not load the dashboard", { cause: failed });

  const rows = activity.data;
  const money = permissions.includes("finance.read");
  const labels = rows.map((r) => (range === "12m" ? month : day).format(new Date(r.starts)));
  const series = (name: string, color: string, pick: (r: (typeof rows)[number]) => number): Series => ({ name, color, values: rows.map(pick) });
  const signups = series("Sign-ups", VIOLET, (r) => r.signups);
  const accepted = series("Accepted", VIOLET, (r) => r.accepted);
  const approved = series("Approved", PINK, (r) => r.approved);
  const clicks = series("Clicks", VIOLET, (r) => r.clicks);
  const revenue = series("Our revenue", TEAL, (r) => r.revenue ?? 0);
  const spend = series("Spent", VIOLET, (r) => r.spend ?? 0);
  const main = money ? spend : clicks;

  const inState = (...names: string[]) => sum(states.data.filter((s) => names.includes(s.campaign_status)).map((s) => s.campaigns));
  const waiting = ([
    ["Accounts to review", o.waiting_people, "/admin/reviews", permissions.includes("publishers.verify") || permissions.includes("advertisers.verify")],
    ["Campaigns to review", o.waiting_campaigns, "/admin/campaigns", permissions.includes("campaigns.review")],
    ["Proof to check", o.waiting_proof, "/admin/placements", permissions.includes("placements.review")],
    ["Disputes", o.waiting_disputes, "/admin/disputes", permissions.includes("disputes.manage")],
    ["Withdrawals to pay", o.waiting_withdrawals, "/admin/withdrawals", permissions.includes("withdrawals.manage")],
    ["Top-ups to confirm", topUps.count ?? 0, "/admin/topups", permissions.includes("withdrawals.manage")],
  ] as [string, number, string, boolean][]).filter(([, , , mine]) => mine);

  return (
    <div data-wide className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-x-6">
        <PageHeading title="Dashboard" />
        <div className="mb-5"><Chips label="Dates" items={Object.entries(RANGES).map(([key, label]) => ({ href: `/admin?range=${key}`, label, active: key === range }))} /></div>
      </div>

      <div className={`grid gap-5 sm:grid-cols-2 ${money ? "xl:grid-cols-4" : "xl:grid-cols-3"}`}>
        <Tile label="New sign-ups" value={sum(signups.values).toLocaleString("en-NG")}><TrendChart title="New sign-ups" labels={labels} series={[signups]} kind="bars" /></Tile>
        <Tile label="Posts accepted" value={sum(accepted.values).toLocaleString("en-NG")} keys={[accepted, approved]}><TrendChart title="Posts" labels={labels} series={[accepted, approved]} kind="line" /></Tile>
        <Tile label="Clicks on shared links" value={sum(clicks.values).toLocaleString("en-NG")}><TrendChart title="Clicks on shared links" labels={labels} series={[clicks]} kind="area" /></Tile>
        {money && <Tile label="Our revenue" value={formatNaira(sum(revenue.values))}><TrendChart title="Our revenue" labels={labels} series={[revenue]} kind="area" money /></Tile>}
      </div>

      <div className="grid gap-5 lg:grid-cols-[2fr_1fr]">
        <section className="panel flex min-w-0 flex-col pt-4">
          <h2>{money ? "Spent by businesses" : "Clicks on shared links"}</h2>
          <p className="mb-4 text-sm text-muted">{RANGES[range]}{money && ", on approved posts"}</p>
          <TrendChart title={money ? "Spent by businesses" : "Clicks on shared links"} labels={labels} series={[main]} kind="line" money={money} full />
          <details className="mt-2 mb-3 text-sm">
            <summary className="inline-flex min-h-11 items-center font-semibold text-plum">See the numbers</summary>
            <div className="max-h-80 overflow-auto">
              <table className="w-full text-right whitespace-nowrap tabular-nums [&_td]:px-2 [&_td]:py-2 [&_th]:px-2 [&_th]:py-2">
                <thead className="text-muted"><tr><th className="text-left">{range === "12m" ? "Month" : "Day"}</th><th>Sign-ups</th><th>Accepted</th><th>Approved</th><th>Clicks</th>{money && <><th>Spent</th><th>Revenue</th></>}</tr></thead>
                <tbody className="divide-y divide-line">
                  {rows.map((r, i) => <tr key={r.starts}><th className="text-left font-medium">{labels[i]}</th><td>{r.signups}</td><td>{r.accepted}</td><td>{r.approved}</td><td>{r.clicks}</td>{money && <><td>{formatNaira(r.spend ?? 0)}</td><td>{formatNaira(r.revenue ?? 0)}</td></>}</tr>)}
                </tbody>
              </table>
            </div>
          </details>
          <dl className="-mx-4 mt-auto grid grid-cols-2 divide-x divide-line border-t border-line text-center">
            {(money ? [["Spent in this time", formatNaira(sum(spend.values))], ["Spent since launch", formatNaira(o.campaign_spend)]]
              : [["Clicks in this time", sum(clicks.values).toLocaleString("en-NG")], ["Approved posts since launch", o.approved_posts.toLocaleString("en-NG")]]).map(([label, value]) => (
              <div key={label} className="flex flex-col-reverse justify-end px-3 py-4"><dt className="text-sm text-muted">{label}</dt><dd className="text-xl font-bold break-words">{value}</dd></div>
            ))}
          </dl>
        </section>
        <section className="panel flex min-w-0 flex-col overflow-hidden pt-4">
          <h2>Campaigns now</h2>
          <Ring title="Campaigns now" unit="campaigns" parts={[
            { name: "Running", color: VIOLET, value: inState("active") },
            { name: "Waiting for review", color: PINK, value: inState("pending_review") },
            { name: "Paused or not started", color: AMBER, value: inState("paused", "approved", "scheduled") },
            { name: "Finished or stopped", color: TEAL, value: inState("completed", "cancelled", "rejected") },
          ]} />
        </section>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <section className="panel min-w-0 pt-4 pb-2">
          <h2>Waiting for you</h2>
          <ul className="divide-y divide-line">
            {waiting.map(([label, count, href]) => (
              <li key={href}><Link href={href} className="flex min-h-12 items-center justify-between gap-3 hover:text-plum">
                {label}<span className={`grid min-w-8 place-items-center rounded-full px-2 text-sm leading-7 font-bold ${count ? "bg-wait-wash text-wait" : "bg-wash text-muted"}`}>{count.toLocaleString("en-NG")}</span>
              </Link></li>
            ))}
          </ul>
        </section>
        <section className="panel min-w-0 pt-4 pb-2">
          <div className="flex items-center justify-between gap-3"><h2>Latest notifications</h2><Link href="/notifications" className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-plum">See all<Icon name="arrow-right" className="size-4" /></Link></div>
          {news.length === 0 && <p className="py-4 text-muted">Nothing yet.</p>}
          <ul className="divide-y divide-line">
            {news.map((n) => (
              <li key={n.id}><Link href={n.link_path ?? "/notifications"} className="block py-2.5 hover:text-plum"><span className="block truncate font-semibold">{n.title}</span><span className="text-sm text-muted">{formatTime(n.created_at)}</span></Link></li>
            ))}
          </ul>
        </section>
      </div>

      <section>
        <h2 className="mb-3">Since launch</h2>
        <Numbers items={[
          ["Verified publishers", `${o.verified_publishers} of ${o.publishers}`], ["Publishers active in 30 days", o.active_publishers], ["Businesses", o.businesses], ["Approved posts", o.approved_posts],
          ...(money ? [["Rewards earned", formatNaira(o.rewards)], ["Our revenue", formatNaira(o.revenue)]] as [string, string][] : []),
        ]} />
      </section>
    </div>
  );
}

/** The signed-in person's own newest notifications. */
async function latestNews(db: Awaited<ReturnType<typeof createClient>>) {
  const { data: signedIn } = await db.auth.getClaims();
  if (!signedIn) return [];
  const { data } = await db.from("notifications").select("id, title, link_path, created_at").eq("user_id", signedIn.claims.sub).order("created_at", { ascending: false }).limit(5);
  return data ?? [];
}

function Tile({ label, value, keys, children }: { label: string; value: string; keys?: Series[]; children: ReactNode }) {
  return (
    <section className="panel flex min-w-0 flex-col py-4">
      <p className="text-2xl font-bold break-words">{value}</p>
      <div className="mb-4 flex flex-wrap justify-between gap-x-3 text-sm text-muted">
        <h2 className="text-sm font-normal tracking-normal">{label}</h2>
        {keys && <span className="flex gap-3">{keys.map((k) => <span key={k.name} className="inline-flex items-center gap-1.5"><span className="h-0.5 w-3 rounded-full" style={{ background: k.color }} />{k.name}</span>)}</span>}
      </div>
      <div className="mt-auto">{children}</div>
    </section>
  );
}
