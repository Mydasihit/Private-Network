import type { Metadata } from "next";
import Link from "next/link";
import { buttonStyles, PageHeading, StatusBadge } from "@/components/ui";
import { requireStaff } from "@/lib/session";

export const metadata: Metadata = { title: "People" };

export default async function Page({ searchParams }: PageProps<"/admin/people">) {
  const [{ supabase }, params] = await Promise.all([requireStaff("publishers.read"), searchParams]);
  const business = params.show === "businesses";
  const search = typeof params.q === "string" ? params.q.trim().slice(0, 60) : "";
  const like = `%${search.replace(/[%_\\,()]/g, " ")}%`;
  // Everyone here has a review case, which is also where they can be suspended.
  const load = async () => {
    if (business) {
      const { data, error } = await supabase.from("organizations").select("id, name, city, verification_status, organization_status, verification_cases(id, created_at)")
        .ilike("name", like).order("created_at", { ascending: false }).limit(100);
      if (error) throw new Error("Could not load businesses", { cause: error });
      return data.map((o) => ({ id: o.id, name: o.name, place: o.city, status: o.organization_status === "active" ? o.verification_status : "suspended", cases: o.verification_cases }));
    }
    const { data, error } = await supabase.from("publishers")
      .select("id, verification_status, publisher_biodata(city), profiles!inner(full_name, account_status, verification_cases!verification_cases_user_id_fkey(id, created_at))")
      .ilike("profiles.full_name", like).order("created_at", { ascending: false }).limit(100);
    if (error) throw new Error("Could not load publishers", { cause: error });
    return data.map((p) => ({ id: p.id, name: p.profiles.full_name ?? "No name", place: p.publisher_biodata?.city, status: p.profiles.account_status === "active" ? p.verification_status : "suspended", cases: p.profiles.verification_cases }));
  };
  const rows = await load();
  const tab = (active: boolean) => `inline-flex min-h-11 items-center border-b-4 font-semibold ${active ? "border-orchid" : "border-transparent text-muted"}`;
  return (
    <>
      <PageHeading title="People" back={{ href: "/admin", label: "reviews" }} />
      <nav aria-label="Filter" className="flex gap-6 border-b border-line">
        <Link href="/admin/people" aria-current={business ? undefined : "page"} className={tab(!business)}>Publishers</Link>
        <Link href="/admin/people?show=businesses" aria-current={business ? "page" : undefined} className={tab(business)}>Businesses</Link>
      </nav>
      <form className="my-4 flex gap-3" role="search">
        {business && <input type="hidden" name="show" value="businesses" />}
        <input name="q" type="search" defaultValue={search} aria-label="Search by name" placeholder="Name" className="min-h-12 min-w-0 flex-1 rounded-2xl border border-muted/60 px-3" />
        <button className={buttonStyles.secondary}>Search</button>
      </form>
      {rows.length === 0 && <p className="py-6 text-muted">Nobody found.</p>}
      <ul className="panel divide-y divide-line">
        {rows.map((r) => {
          const latest = r.cases.toSorted((a, b) => b.created_at.localeCompare(a.created_at))[0];
          const line = (
            <>
              <span><span className="block font-bold">{r.name}</span><span className="text-muted">{r.place ?? "Profile not finished"}</span></span>
              <StatusBadge status={r.status} />
            </>
          );
          return (
            <li key={r.id}>
              {latest ? <Link href={`/admin/cases/${latest.id}`} className="flex min-h-16 items-center justify-between gap-4 py-3 hover:text-plum">{line}</Link>
                : <div className="flex min-h-16 items-center justify-between gap-4 py-3">{line}</div>}
            </li>
          );
        })}
      </ul>
      {rows.length === 100 && <p className="mt-4 text-muted">Showing the newest 100. Search to find others.</p>}
    </>
  );
}
