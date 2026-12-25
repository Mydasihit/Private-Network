import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Form } from "@/components/form";
import { Facts, Notice, PageHeading } from "@/components/ui";
import { acceptCampaign, declineCampaign } from "@/features/placements/actions";
import { Creative, SaveButton } from "@/features/placements/card";
import { requireOnboarded, withPreviews } from "@/features/placements/data";
import { reasonText } from "@/features/placements/types";
import { formatDate, formatNaira } from "@/lib/format";

export const metadata: Metadata = { title: "Campaign" };

export default async function Page({ params }: PageProps<"/publisher/campaigns/[id]">) {
  const [{ supabase, publisher }, { id }] = await Promise.all([requireOnboarded(), params]);
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [{ data, error }, settings] = await Promise.all([
    supabase.rpc("publisher_opportunity", { p_opportunity_id: id }),
    supabase.from("platform_settings").select("key, value").in("key", ["evidence_deadline_hours", "evidence_minimum_hours_live"]),
  ]);
  if (error) throw new Error("Could not load the campaign", { cause: error });
  const [item] = await withPreviews(supabase, data);
  if (!item) notFound();
  if (item.placementId) redirect(`/publisher/posts/${item.placementId}`);
  const hours = (key: string) => String(settings.data?.find((s) => s.key === key)?.value ?? "");
  const verified = publisher.verification_status === "verified" && publisher.publisher_status === "active";

  return (
    <div className="space-y-6">
      <PageHeading title={item.name} back={{ href: "/publisher/feed", label: "campaigns" }}>{item.business}</PageHeading>
      <div className="mx-auto max-w-xl overflow-hidden rounded-lg"><Creative url={item.previewUrl} video={item.video} alt={`${item.name} by ${item.business}`} /></div>
      <p className="font-semibold text-indigo">{reasonText(item.reasons)}</p>
      <Facts items={[
        ["You earn", <strong key="r" className="tabular-nums">{formatNaira(item.reward)} when your post is approved</strong>],
        ["About the offer", item.description],
        ["Words to share", <span key="w" className="whitespace-pre-line">{item.caption}</span>],
        ["Your link opens", <a key="d" href={item.destination} target="_blank" rel="noopener noreferrer nofollow" className="text-indigo underline">{item.destination}</a>],
        ["Rules from the business", item.instructions || "None"],
        ["Where", "Your WhatsApp Status"],
        ["Places left", item.available ? `${item.placesLeft.toLocaleString("en-NG")}, until ${formatDate(item.ends)}` : "None"],
      ]} />
      <section>
        <h2 className="mb-2">What you agree to</h2>
        <ul className="list-disc space-y-1 pl-5">
          <li>Post it yourself and leave it up for at least {hours("evidence_minimum_hours_live")} hours.</li>
          <li>Send a screenshot of the post and its views within {hours("evidence_deadline_hours")} hours of accepting.</li>
          <li>Keep your own link and #ad in the caption, so people know it is a paid post.</li>
          <li>You are paid for the approved post, not for clicks.</li>
        </ul>
      </section>
      {!item.available ? <Notice>This campaign is no longer available.</Notice>
        : !verified ? <Notice tone="wait">You can accept this once we have verified you.</Notice>
        : <Form action={acceptCampaign.bind(null, item.id, item.reward)} submit={`Accept for ${formatNaira(item.reward)}`} />}
      <div className="flex flex-wrap items-start gap-3 border-t border-line pt-6">
        <SaveButton id={item.id} saved={item.saved} />
        <Form action={declineCampaign.bind(null, item.id)} submit="Not for me" kind="secondary" />
      </div>
    </div>
  );
}
