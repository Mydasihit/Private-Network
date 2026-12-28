import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Form } from "@/components/form";
import { Icon, type IconName } from "@/components/icons";
import { Avatar, Facts, Notice } from "@/components/ui";
import { acceptCampaign, declineCampaign } from "@/features/placements/actions";
import { BusinessLine, CarouselFiles, Creative, FileChoice, SaveButton } from "@/features/placements/card";
import { Gallery } from "@/features/placements/preview";
import { onboardedPage, withPreviews } from "@/features/placements/data";
import { blockText, missingText, mostToEarn, reasonText } from "@/features/placements/types";
import { formatDate, formatNaira } from "@/lib/format";

export const metadata: Metadata = { title: "Campaign" };

export default async function Page({ params }: PageProps<"/publisher/campaigns/[id]">) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [{ supabase, publisher }, [{ data, error }, settings]] = await onboardedPage((db) => Promise.all([
    db.rpc("publisher_opportunity", { p_opportunity_id: id }),
    db.from("platform_settings").select("key, value").in("key", ["evidence_deadline_hours", "evidence_minimum_hours_live", "click_window_hours", "click_hold_days"]),
  ]));
  if (error) throw new Error("Could not load the campaign", { cause: error });
  const [item] = await withPreviews(supabase, data);
  if (!item) notFound();
  if (item.placementId) redirect(`/publisher/posts/${item.placementId}`);
  const hours = (key: string) => String(settings.data?.find((s) => s.key === key)?.value ?? "");
  const verified = publisher.verification_status === "verified" && publisher.publisher_status === "active";
  const blocked = blockText(item);
  const canAccept = item.available && verified && !blocked;
  const several = item.files.length > 1 && !item.carousel;
  const pay = mostToEarn(item);
  const acceptForm = `accept-${item.id}`;
  const rules = [
    item.carousel ? `Share all ${item.files.length} files below on your WhatsApp Status yourself, in order` : several ? "Choose one image or video below and share it on your WhatsApp Status yourself" : "Share the content below on your WhatsApp Status yourself",
    `Leave it up for at least ${hours("evidence_minimum_hours_live")} hours`,
    `Send a screenshot of the post and its views within ${hours("evidence_deadline_hours")} hours of accepting`,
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
        <section className="rounded-2xl bg-lilac p-4" aria-labelledby="earn">
          <div className="flex items-center gap-3.5">
            <Icon name="gift" className="size-8 shrink-0 text-plum" />
            <h2 id="earn" className="flex-1 text-sm font-semibold">{pay.upTo ? "You can earn up to" : "You earn"}<strong className="block text-2xl leading-tight font-bold text-plum tabular-nums">{formatNaira(pay.total)}</strong></h2>
            <p className="text-right text-sm"><strong className="block text-xl leading-tight text-plum tabular-nums">{item.available ? item.placesLeft.toLocaleString("en-NG") : 0}</strong>{item.placesLeft === 1 ? "place" : "places"} left</p>
          </div>
          <dl className="mt-3 divide-y divide-plum/15 border-t border-plum/15 text-sm">
            <div className="flex justify-between gap-4 py-2.5"><dt><span className="block font-semibold">Your post</span>Paid once we approve it</dt><dd className="font-bold tabular-nums">{formatNaira(item.reward)}</dd></div>
            {item.clicks && (
              <div className="flex justify-between gap-4 pt-2.5"><dt><span className="block font-semibold">Clicks on your link</span>
                {pay.upTo ? `${formatNaira(item.clicks.pay)} each, for up to ${pay.most.toLocaleString("en-NG")}` : "The budget for clicks is used up"}</dt>
                <dd className="shrink-0 font-bold tabular-nums">{pay.upTo ? `Up to ${formatNaira(Math.round(item.clicks.pay * pay.most * 100) / 100)}` : formatNaira(0)}</dd></div>
            )}
          </dl>
        </section>
        {item.clicks && pay.upTo && (
          <details className="text-sm">
            <summary className="min-h-11 cursor-pointer py-2.5 font-semibold text-plum">How clicks are paid</summary>
            <ul className="list-disc space-y-1 pl-5">
              <li>The first click from each different person counts, until {hours("click_window_hours")} hours after you post.</li>
              <li>Your own clicks and repeat clicks do not count.</li>
              <li>Clicks are paid from a budget everyone shares, so they stop paying when it is used up. Your post is still paid.</li>
              <li>We check the clicks and pay them {hours("click_hold_days")} days later, if your post is approved.</li>
            </ul>
          </details>
        )}
        <section>
          <h2 className="mb-2">Requirements</h2>
          <ul className="space-y-2">
            {rules.map((rule) => <li key={rule} className="flex gap-3"><span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-plum text-white"><Icon name="check" className="size-3.5" /></span>{rule}</li>)}
          </ul>
        </section>
        <div className="grid grid-cols-2 gap-3">
          {tile("users", "Target audience", item.audience.join(", ") || "Everyone")}
          {tile("calendar-days", "Duration", `Until ${formatDate(item.ends)}`)}
        </div>
        <section>
          <h2 className="mb-2">What you will share</h2>
          <div className="overflow-hidden rounded-2xl border border-line bg-white">
            {item.carousel ? <CarouselFiles files={item.files} name={item.name} /> : several ? <FileChoice files={item.files} name={item.name} form={canAccept ? acceptForm : undefined} />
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
          {canAccept && <Form action={acceptCampaign.bind(null, item.id, item.reward, item.clicks?.pay ?? null)} id={acceptForm} submit="Accept opportunity" wide />}
        </div>
      </div>
    </div>
  );
}
