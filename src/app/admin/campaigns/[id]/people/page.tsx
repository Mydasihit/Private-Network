import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Form } from "@/components/form";
import { Badge, buttonStyles, PageHeading, type Tone } from "@/components/ui";
import { setMatch } from "@/features/placements/actions";
import { staffPage } from "@/lib/session";

export const metadata: Metadata = { title: "People" };

export default async function Page({ params, searchParams }: PageProps<"/admin/campaigns/[id]/people">) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const search = typeof query.q === "string" ? query.q : "";
  const [, [campaign, people]] = await staffPage("matching.manage", (supabase) => Promise.all([
    supabase.from("campaigns").select("name, distribution_opportunities(id)").eq("id", id).maybeSingle(),
    supabase.rpc("campaign_candidates", { p_campaign_id: id, p_search: search }),
  ]));
  if (campaign.error) throw new Error("Could not load the campaign", { cause: campaign.error });
  if (!campaign.data) notFound();
  if (people.error) throw new Error("Could not load people", { cause: people.error });
  const started = campaign.data.distribution_opportunities !== null && [campaign.data.distribution_opportunities].flat().length > 0;
  return (
    <>
      <PageHeading title="People" back={{ href: `/admin/campaigns/${id}`, label: "campaign" }}>
        {campaign.data.name}. Everyone can see it, and people whose contacts match can accept it. Add someone the rules left out, or remove someone.
      </PageHeading>
      <form className="mb-4 flex gap-3" role="search">
        <input name="q" type="search" defaultValue={search} aria-label="Search by name or city" placeholder="Name or city" className="min-h-12 min-w-0 flex-1 rounded-2xl border border-muted/60 px-3" />
        <button className={buttonStyles.secondary}>Search</button>
      </form>
      {!started && <p className="mb-4 text-muted">You can change this list once the campaign has started.</p>}
      {people.data.length === 0 && <p className="py-6 text-muted">Nobody found.</p>}
      <ul className="panel divide-y divide-line">
        {people.data.map((p) => {
          const removed = p.response === "withdrawn";
          const included = (p.fits || p.added_by_team) && !removed;
          const [label, tone]: [string, Tone] = p.placed ? ["Accepted", "good"] : removed ? ["Removed", "bad"] : p.added_by_team ? ["Added by us", "good"] : p.fits ? ["Matches", "good"] : ["No match", "plain"];
          return (
            <li key={p.publisher_id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div>
                <p className="font-bold">{p.full_name}</p>
                <p className="text-sm text-muted">{[p.city, p.state].filter(Boolean).join(", ")}{!p.verified && ". Not verified yet"}</p>
                {p.reasons.length > 0 && <p className="text-sm text-muted">Matches on {p.reasons.join(", ")}</p>}
              </div>
              <div className="flex items-center gap-3">
                <Badge label={label} tone={tone} />
                {started && !p.placed && <Form action={setMatch.bind(null, id, p.publisher_id, !included)} submit={included ? "Remove" : "Add"} kind="secondary" />}
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
}
