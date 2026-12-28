import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Form } from "@/components/form";
import { Icon, type IconName } from "@/components/icons";
import { Avatar, Facts, Notice } from "@/components/ui";
import { acceptCampaign, declineCampaign } from "@/features/placements/actions";
import { BusinessLine, Creative, FileChoice, SaveButton } from "@/features/placements/card";
import { Gallery } from "@/features/placements/preview";
import { onboardedPage, withPreviews } from "@/features/placements/data";
import { blockText, missingText, reasonText, screenshotWindow } from "@/features/placements/types";
import { formatDate, formatNaira } from "@/lib/format";

export const metadata: Metadata = { title: "Campaign" };

export default async function Page({ params }: PageProps<"/publisher/campaigns/[id]">) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [{ supabase, publisher }, [{ data, error }, settings]] = await onboardedPage((db) => Promise.all([
    db.rpc("publisher_opportunity", { p_opportunity_id: id }),
    db.from("platform_settings").select("key, value").in("key", ["evidence_deadline_hours", "evidence_minimum_hours_live"]),
  ]));
  if (error) throw new Error("Could not load the campaign", { cause: error });
  const [item] = await withPreviews(supabase, data);
  if (!item) notFound();
  if (item.placementId) redirect(`/publisher/posts/${item.placementId}`);
  const hours = (key: string) => String(settings.data?.find((s) => s.key === key)?.value ?? "");
  const verified = publisher.verification_status === "verified" && publisher.publisher_status === "active";
  const blocked = blockText(item);
  const canAccept = item.available && verified && !blocked;
  const several = item.files.length > 1;
  const acceptForm = `accept-${item.id}`;
  const rules = [
    several ? "Choose one image or video below and share it on your WhatsApp Status yourself" : "Share the content below on your WhatsApp Status yourself",
    `Leave it up for at least ${hours("evidence_minimum_hours_live")} hours`,
    screenshotWindow(Number(hours("evidence_minimum_hours_live") || 12)),
    `Send that screenshot, showing the post and its views, within ${hours("evidence_deadline_hours")} hours of accepting, or 36 hours of posting if that is later`,
    "Keep your own link and #ad in the caption, so people know it is a paid post",
  ];
  const tile = (icon: IconName, label: string, value: string) => (
    <div className="flex items-center gap-3 rounded-2xl bg-lilac/70 p-3.5">
      <Icon name={icon} filled={icon === "users"} className="size-6 text-plum" /><p className="min-w-0 text-sm"><span className="block font-semibold">{label}</span>{value}</p>
    </div>
  );

  return (
    <div className="mx-auto max-w-xl pb-28">
      <div className="relative">
        {/* While it plays, the space below keeps the video's controls clear of the page, which overlaps it. */}
        <Gallery files={item.files} name={item.name} className="aspect-[4/3] w-full" playingClassName="pb-9" />
        <div className="absolute inset-x-3 top-3 flex justify-between">
          <Link href="/publisher/feed" aria-label="Back to campaigns" className="grid size-11 place-items-center rounded-full bg-ink/45 text-white"><Icon name="arrow-left" /></Link>
          <SaveButton id={item.id} saved={item.saved} look="overlay" />
        </div>
      </div>
      <main className="relative -mt-4 space-y-5 rounded-t-2xl bg-page px-4 pt-4 max-[379px]:[&_h1]:text-lg">
        <header className="flex gap-3">
          <Avatar name={item.business} className="-mt-8 size-22 border-6 border-page text-3xl" />
          <div className="min-w-0 flex-1"><h1 className="text-xl">{item.name}</h1><BusinessLine item={item} className="mt-0.5" /></div>
        </header>
        <div className="flex items-center gap-4 rounded-2xl bg-lilac p-4">
          <Icon name="users" filled className="size-7 text-violet" />
          <p className="text-sm"><strong className="block text-base text-plum">{item.match === null ? "Your match is not known yet" : `${item.match}% match with your audience`}</strong>
            {item.match === null ? "Tell us who sees your posts, and we will work it out." : <>{item.reasons.length > 0 && reasonText(item.reasons)} {item.missing.length > 0 && missingText(item.missing)}</>}{" "}
            {item.match === null && <Link href="/publisher/audience" className="text-plum underline">Add your audience</Link>}</p>
        </div>
        {item.description && <section><h2 className="mb-1.5">Campaign brief</h2><p className="whitespace-pre-line">{item.description}</p></section>}
        <div className="flex items-center rounded-2xl bg-lilac p-4 text-sm">
          <Icon name="gift" className="mr-3.5 size-8 text-plum" />
          <p className="flex-1"><strong className="block text-xl leading-tight text-plum tabular-nums">{formatNaira(item.reward)}</strong>per approved post</p>
          <p className="flex-1 border-l border-plum/40 pl-4"><strong className="block text-xl leading-tight text-plum tabular-nums">{item.available ? item.placesLeft.toLocaleString("en-NG") : 0}</strong>{item.placesLeft === 1 ? "place" : "places"} left</p>
        </div>
        <section>
          <h2 className="mb-2">Requirements</h2>
          <ul className="space-y-2">
            {rules.map((rule) => <li key={rule} className="flex gap-3"><span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-plum text-white"><Icon name="check" className="size-3.5" /></span>{rule}</li>)}
          </ul>
          <p className="mt-2.5 text-sm text-muted">You are paid for the approved post, not for views or clicks.</p>
        </section>
        <div className="grid grid-cols-2 gap-3">
          {tile("users", "Target audience", item.audience.join(", ") || "Everyone")}
          {tile("calendar-days", "Duration", `Until ${formatDate(item.ends)}`)}
        </div>
        <section>
          <h2 className="mb-2">What you will share</h2>
          <div className="overflow-hidden rounded-2xl border border-line bg-white">
            {several ? <FileChoice files={item.files} name={item.name} form={canAccept ? acceptForm : undefined} />
              : <Creative url={item.files[0]?.url ?? null} video={Boolean(item.files[0]?.video)} alt={`${item.name} by ${item.business}`} />}
            <p className="p-4 whitespace-pre-line">{item.caption}</p>
          </div>
        </section>
        <Facts items={[
          ["Rules from the business", item.instructions || "None"],
          ["Your link opens", <a key="d" href={item.destination} target="_blank" rel="noopener noreferrer nofollow" className="text-plum underline">{item.destination}</a>],
        ]} />
        {!item.available ? <Notice>This campaign is no longer available.</Notice>
          : blocked ? <Notice tone="wait">{blocked}</Notice>
          : !verified && <Notice tone="wait">You can accept this once we have verified you.</Notice>}
        <Form action={declineCampaign.bind(null, item.id)} submit="Not for me" kind="quiet" />
      </main>
      <div className="fixed inset-x-0 bottom-0 z-10 border-t border-line bg-page/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
        <div className={`mx-auto grid max-w-xl items-end gap-3 px-4 py-3 ${canAccept ? "grid-cols-[5fr_7fr]" : ""}`}>
          <SaveButton id={item.id} saved={item.saved} look="full" />
          {canAccept && <Form action={acceptCampaign.bind(null, item.id, item.reward)} id={acceptForm} submit="Accept opportunity" wide />}
        </div>
      </div>
    </div>
  );
}
