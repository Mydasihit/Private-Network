import Link from "next/link";
import { Badge } from "@/components/ui";
import { formatDate, formatNaira } from "@/lib/format";
import { Cover } from "./preview";
import { placementStatus, type Agreed } from "./types";

type Placement = { id: string; placement_status: string; can_resubmit: boolean; agreed_reward: number; agreed_click_reward: number | null; published_at: string | null; initiated_at: string };

export function PlacementRow({ placement: p, agreed, url }: { placement: Placement; agreed: Agreed; url?: string | null }) {
  const [label, tone] = placementStatus(p);
  return (
    <li>
      <Link href={`/publisher/posts/${p.id}`} className="flex items-center gap-3 py-2.5">
        <Cover url={url ?? null} video={agreed.asset_type === "video"} className="size-17 shrink-0 rounded-xl" />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold">{agreed.business_name}</span>
          <span className="block truncate text-sm">{agreed.name}</span>
          <span className="block text-sm"><strong className="font-semibold tabular-nums">{formatNaira(p.agreed_reward)}{p.agreed_click_reward !== null && " + clicks"}</strong><span className="text-muted"> • {formatDate(p.published_at ?? p.initiated_at)}</span></span>
        </span>
        <Badge label={tone === "good" ? "Approved" : label} tone={tone} />
      </Link>
    </li>
  );
}
