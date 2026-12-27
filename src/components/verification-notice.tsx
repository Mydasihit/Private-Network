import { Notice } from "@/components/ui";
import type { requireSession } from "@/lib/session";

type Supabase = Awaited<ReturnType<typeof requireSession>>["supabase"];

/** Where a verification stands, and why it was turned down if it was. */
export async function VerificationNotice({ supabase, status, type, verified }: {
  supabase: Supabase; status: string; type: "publisher" | "advertiser"; verified: string;
}) {
  if (status === "pending") {
    return <Notice tone="wait" title="We are reviewing your details">You will see the result here.</Notice>;
  }
  if (status === "verified") return <Notice tone="good" title="You are verified">{verified}</Notice>;
  if (status !== "rejected") return null;
  const { data } = await supabase
    .from("verification_cases").select("decision_reason")
    .eq("verification_type", type).eq("decision", "rejected")
    .order("resolved_at", { ascending: false }).limit(1).maybeSingle();
  return (
    <Notice tone="bad" title="We could not verify you yet">
      {data?.decision_reason && <p>{data.decision_reason}</p>}
      <p>Fix this below, then send your details again.</p>
    </Notice>
  );
}
