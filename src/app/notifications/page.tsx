import type { Metadata } from "next";
import Link from "next/link";
import { Form } from "@/components/form";
import { PageHeading } from "@/components/ui";
import { formatTime } from "@/lib/format";
import { requireSession } from "@/lib/session";
import { markRead } from "./actions";

export const metadata: Metadata = { title: "Notifications" };

export default async function Page() {
  const { supabase, profile, unread } = await requireSession();
  const { data, error } = await supabase.from("notifications").select("*").eq("user_id", profile.id).order("created_at", { ascending: false }).limit(50);
  if (error) throw new Error("Could not load notifications", { cause: error });
  return (
    <div className="space-y-6">
      <PageHeading title="Notifications" />
      {unread > 0 && <Form action={markRead} submit="Mark all as read" kind="secondary" />}
      {data.length === 0 && <p className="text-muted">Nothing yet.</p>}
      <ul className="panel divide-y divide-line">
        {data.map((n) => (
          <li key={n.id}>
            <Link href={n.link_path ?? "/"} className="flex gap-3 py-4 hover:text-plum">
              <span className={`mt-2 size-2.5 shrink-0 rounded-full ${n.read_at ? "bg-line" : "bg-orchid"}`}>{!n.read_at && <span className="sr-only">Unread.</span>}</span>
              <span className="min-w-0"><span className="block font-bold">{n.title}</span>{n.body && <span className="block">{n.body}</span>}<span className="text-sm text-muted">{formatTime(n.created_at)}</span></span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
