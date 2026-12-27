import type { Metadata } from "next";
import Link from "next/link";
import { Icon } from "@/components/icons";
import { BalanceCard, ButtonLink, Chips, Notice } from "@/components/ui";
import { loadFeed, onboardedPage, PAGE } from "@/features/placements/data";
import { Feed } from "@/features/placements/feed";
import { formatNaira } from "@/lib/format";

export const metadata: Metadata = { title: "Discover" };

function greeting() {
  const hour = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hourCycle: "h23", timeZone: "Africa/Lagos" }).format(new Date()));
  return hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
}

export default async function Page({ searchParams }: PageProps<"/publisher/feed">) {
  const params = await searchParams;
  const text = (value: unknown) => (typeof value === "string" && value.trim() ? value.trim().slice(0, 60) : undefined);
  const filter = { search: text(params.q), category: text(params.category) };
  const [{ publisher, profile }, [items, categories, earnings]] = await onboardedPage((supabase) => Promise.all([
    loadFeed(supabase, 0, filter), supabase.rpc("publisher_categories"), supabase.rpc("publisher_earnings").single(),
  ]));
  const failed = categories.error ?? earnings.error;
  if (failed) throw new Error("Could not load campaigns", { cause: failed });
  const href = (category?: string) => {
    const query = new URLSearchParams({ ...(filter.search && { q: filter.search }), ...(category && { category }) }).toString();
    return `/publisher/feed${query && `?${query}`}`;
  };
  const filtered = Boolean(filter.search || filter.category);
  return (
    <div className="mx-auto max-w-xl space-y-3.5">
      <header>
        <h1>{greeting()}, {profile.full_name?.split(" ")[0] ?? "there"} <span aria-hidden>👋</span></h1>
        <p className="mt-0.5">Discover opportunities to share and earn.</p>
      </header>
      <BalanceCard label="Available earnings" amount={formatNaira(earnings.data!.available)}>
        <Link href="/publisher/earnings" className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium underline-offset-4 hover:underline">View earnings<Icon name="arrow-right" className="size-4" /></Link>
      </BalanceCard>
      <form role="search" className="relative">
        {filter.category && <input type="hidden" name="category" value={filter.category} />}
        <Icon name="search" className="pointer-events-none absolute top-3 left-4 size-5.5" />
        <input key={filter.search} type="search" name="q" defaultValue={filter.search} maxLength={60} aria-label="Find opportunities" placeholder="Find opportunities..." enterKeyHint="search"
          className="block min-h-12 w-full rounded-full bg-lilac/60 pr-4 pl-12 placeholder:text-muted" />
      </form>
      {categories.data!.length > 0 && (
        <Chips label="Categories" items={[{ href: href(), label: "All", active: !filter.category },
          ...categories.data!.map((c) => ({ href: href(c), label: c, active: filter.category === c }))]} />
      )}
      {publisher.verification_status !== "verified" && (
        <Notice tone="wait" title="Look around while we review you">You can accept a campaign once you are verified.</Notice>
      )}
      {items.some((item) => item.match === null) && (
        <Notice tone="wait" title="Tell us about your audience">We can only work out your match once we know who sees your posts. <Link href="/publisher/audience" className="underline">Add your audience</Link></Notice>
      )}
      {items.length ? <Feed key={`${href(filter.category)} ${items[0].id}`} first={items} page={PAGE} filter={filter} /> : filtered ? (
        <div className="space-y-4 py-6"><p>Nothing here matches your search.</p><ButtonLink href="/publisher/feed" kind="secondary">Show everything</ButtonLink></div>
      ) : (
        <div className="space-y-4 py-6">
          <p>No campaigns are running right now. New ones show up here as they start, best match first.</p>
        </div>
      )}
    </div>
  );
}
