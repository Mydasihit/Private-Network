import type { Metadata } from "next";
import Link from "next/link";
import { Badge, PageHeading } from "@/components/ui";
import type { Agreed } from "@/features/placements/types";
import { formatTime } from "@/lib/format";
import { requireStaff } from "@/lib/session";

export const metadata: Metadata = { title: "Disputes" };

export default async function Page() {
  const { supabase } = await requireStaff("disputes.manage");
  const { data, error } = await supabase.from("disputes").select("*, placements(creative_snapshot)").order("created_at", { ascending: false }).limit(100);
  if (error) throw new Error("Could not load disputes", { cause: error });
  const waiting = data.filter((d) => d.dispute_status !== "resolved").toReversed();
  const list = (rows: typeof data) => (
    <ul className="panel divide-y divide-line">
      {rows.map((d) => (
        <li key={d.id}>
          <Link href={`/admin/placements/${d.placement_id}`} className="flex min-h-16 items-center justify-between gap-4 py-3 hover:text-plum">
            <span className="min-w-0"><span className="block font-bold">{(d.placements?.creative_snapshot as unknown as Agreed)?.name}</span><span className="line-clamp-2 text-muted">{d.description}</span><span className="text-sm text-muted">{formatTime(d.created_at)}</span></span>
            <Badge label={d.dispute_type === "publisher" ? "Publisher" : "Business"} tone={d.dispute_status === "resolved" ? "plain" : "wait"} />
          </Link>
        </li>
      ))}
    </ul>
  );
  return (
    <div className="space-y-8">
      <PageHeading title="Disputes" back={{ href: "/admin", label: "reviews" }} />
      <section><h2 className="mb-2">Waiting</h2>{waiting.length ? list(waiting) : <p className="text-muted">No disputes are waiting.</p>}</section>
      <section><h2 className="mb-2">Settled</h2>{list(data.filter((d) => d.dispute_status === "resolved"))}</section>
    </div>
  );
}
