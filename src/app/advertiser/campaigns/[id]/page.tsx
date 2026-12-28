import type { Metadata } from "next";
import Link from "next/link";
import { CheckField, Form } from "@/components/form";
import { Collapsible } from "@/components/collapsible";
import { ButtonLink, Notice, PageHeading } from "@/components/ui";
import { cancelCampaign, setPaused, submitCampaign, withdrawEdit } from "@/features/campaigns/actions";
import { requireCampaign } from "@/features/campaigns/data";
import { CampaignFacts, CampaignBadge, ChangeList, CostTable, CreativePreview } from "@/features/campaigns/view";
import { topUpChat } from "@/features/funding/view";
import { formatDate, formatNaira } from "@/lib/format";

export const metadata: Metadata = { title: "Campaign" };

const sections = [
  { path: "details", title: "Offer and dates", body: "What it is and when it runs.", needs: ["details", "dates"] },
  { path: "audience", title: "Who to reach", body: "Where people live and what they like.", needs: ["audience"] },
  { path: "content", title: "What people share", body: "Image or video, words and link.", needs: ["content"] },
  { path: "budget", title: "Pay and budget", body: "Pay for posts and clicks, with a budget for each.", needs: ["budget"] },
];

export default async function Page({ params, searchParams }: PageProps<"/advertiser/campaigns/[id]">) {
  const [{ supabase, advertiser, campaign }, query] = await Promise.all([requireCampaign(params), searchParams]);
  const { summary, editable, live, edit, editRejected, campaign_status: status } = campaign;
  const [{ data: balance, error }, { data: contact }, { data: budget }] = await Promise.all([
    supabase.rpc("advertiser_balance", { p_advertiser_id: advertiser.id }).single(),
    supabase.rpc("top_up_contact", { p_advertiser_id: advertiser.id }).maybeSingle(),
    supabase.from("campaign_budgets").select("allocated_amount, reserved_amount, spent_amount, click_allocated, click_reserved, click_spent").eq("campaign_id", campaign.id).maybeSingle(),
  ]);
  if (error) throw new Error("Could not load the balance", { cause: error });
  const short = Math.max(0, Math.round((summary.total - balance.available) * 100) / 100);
  // Not enough left for one more person, or for one more click. Each has its own money.
  const free = budget && { clicks: budget.click_allocated - budget.click_reserved - budget.click_spent, all: budget.allocated_amount - budget.reserved_amount - budget.spent_amount };
  const full = free !== null && free.all - free.clicks < summary.reward + summary.fee;
  const noClicks = free !== null && summary.click_pay !== null && free.clicks < summary.click_pay + summary.click_fee;
  const canCancel = !["cancelled", "completed"].includes(status);

  return (
    <div className="space-y-8">
      <div>
        <PageHeading title={campaign.name} back={{ href: "/advertiser", label: "business" }} />
        <CampaignBadge status={status} />
      </div>
      {query.saved && <Notice tone="good">Saved.</Notice>}
      {status === "rejected" && <Notice tone="bad" title="This campaign needs changes"><p>{campaign.rejection_reason}</p><p>The money is back in your balance. Fix this, then send it again.</p></Notice>}
      {status === "pending_review" && <Notice tone="wait" title="We are reviewing your campaign">{formatNaira(summary.set_aside)} is set aside for it.</Notice>}
      {status === "active" && (full
        ? <Notice tone="wait" title="The whole budget for posts is taken">Nobody new can accept. The campaign stops once we have checked the last posts{summary.click_pay !== null && " and their clicks have stopped counting"}.</Notice>
        : <Notice tone="good" title="Your campaign is approved and running">Everyone can see it, and people whose contacts match can accept. It stops when the budget for posts is used.</Notice>)}
      {status === "active" && noClicks && <Notice tone="wait" title="The budget for clicks is used up">Posts carry on, and new clicks cost you nothing. To pay for more, raise the budget for clicks under Pay and budget.</Notice>}
      {status === "scheduled" && campaign.start_date && (
        <Notice tone="good" title={`Approved. It starts on ${formatDate(campaign.start_date)}`}>People can&apos;t see it before then. To start sooner, change the start date below, under Offer and dates.</Notice>
      )}
      {status === "completed" && <Notice title="This campaign has finished">It used its budget or reached its last day. Anything left went back to your balance.</Notice>}
      {status === "paused" && <Notice tone="wait" title={campaign.paused_by_staff ? "Our team paused this campaign" : "You paused this campaign"}>{campaign.paused_by_staff ? "Contact support to restart it." : "Nobody new can accept it."}</Notice>}
      {status === "cancelled" && typeof query.returned === "string" && <Notice tone="good">Cancelled. Unused money is back in your balance.</Notice>}

      {!editable && status !== "pending_review" && <ButtonLink href={`/advertiser/campaigns/${campaign.id}/results`}>See results</ButtonLink>}

      {live && (
        <section className="space-y-4">
          {edit && (
            <Notice tone="wait" title="We are checking your changes">
              <p>The approved version keeps running until we finish. You can still change these or take them back.</p>
              <div className="my-3 text-ink"><ChangeList campaign={campaign} changes={edit.changes} /></div>
              <Form action={withdrawEdit.bind(null, campaign.id)} submit="Take these changes back" kind="secondary" />
            </Notice>
          )}
          {editRejected && <Notice tone="bad" title="We did not approve your last changes"><p>{editRejected}</p><p>The approved version is still running.</p></Notice>}
          <Collapsible title="Edit this campaign">
            <ul className="divide-y divide-line">
              {sections.map((section) => (
                <li key={section.path}>
                  <Link href={`/advertiser/campaigns/${campaign.id}/${section.path}`} className="flex min-h-16 items-center justify-between gap-4 py-4 hover:text-plum">
                    <span><span className="block font-bold">{section.title}</span><span className="text-muted">{section.body}</span></span>
                    <span className="shrink-0 font-semibold text-plum">Edit</span>
                  </Link>
                </li>
              ))}
            </ul>
          </Collapsible>
        </section>
      )}

      {editable ? (
        <>
          <ul className="panel divide-y divide-line">
            {sections.map((section) => {
              const left = section.needs.some((n) => summary.missing.includes(n));
              return (
                <li key={section.path}>
                  <Link href={`/advertiser/campaigns/${campaign.id}/${section.path}`} className="flex min-h-16 items-center justify-between gap-4 py-4 hover:text-plum">
                    <span><span className="block font-bold">{section.title}</span><span className="text-muted">{section.body}</span></span>
                    <span className={`shrink-0 font-semibold ${left ? "text-plum" : "text-good"}`}>{left ? "Add" : "Done"}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
          {summary.missing.length === 0 && (
            <section className="space-y-6">
              <h2>Check and send</h2>
              <CreativePreview campaign={campaign} />
              <CampaignFacts campaign={campaign} />
              <CostTable summary={summary} />
              {advertiser.verification_status !== "verified" ? <Notice tone="wait">You can send this once your business is verified.</Notice>
                : short > 0 ? (
                  <Notice tone="wait" title={`Your balance is ${formatNaira(short)} short`}>
                    {contact?.whatsapp ? (
                      <>
                        <a href={topUpChat(contact.whatsapp, advertiser.business_name, { amount: short, campaign: campaign.name })} target="_blank" rel="noopener noreferrer"
                          className="inline-flex min-h-11 items-center font-semibold underline">Top up on WhatsApp</a>
                        <p>You can also <Link href="/advertiser/balance" className="font-semibold underline">see our bank details</Link> and pay now.</p>
                      </>
                    ) : <Link href="/advertiser/balance" className="font-semibold underline">Top up</Link>}
                  </Notice>
                ) : (
                  <div>
                    <p className="mb-4 text-muted">We set aside {formatNaira(summary.total)} from your balance now. If we do not approve the campaign, it goes back.</p>
                    <Form action={submitCampaign.bind(null, campaign.id, summary.total)} submit={`Set aside ${formatNaira(summary.total)} and send`} />
                  </div>
                )}
            </section>
          )}
          {summary.missing.length > 0 && <p className="text-muted">Finish every section to see the total and send it for review.</p>}
        </>
      ) : (
        <>
          <CreativePreview campaign={campaign} />
          <CampaignFacts campaign={campaign} />
          <CostTable summary={summary} total={live ? budget?.allocated_amount : undefined} />
          <p>Set aside now: <strong className="tabular-nums">{formatNaira(summary.set_aside)}</strong></p>
        </>
      )}

      {status === "active" && <Form action={setPaused.bind(null, campaign.id, true)} submit="Pause campaign" kind="secondary" />}
      {status === "paused" && !campaign.paused_by_staff && <Form action={setPaused.bind(null, campaign.id, false)} submit="Restart campaign" />}
      {canCancel && (
        <details className="border-t border-line pt-4">
          <summary className="min-h-11 cursor-pointer py-2 font-semibold text-bad">Cancel this campaign</summary>
          <div className="mt-2 space-y-4">
            <p className="text-muted">You cannot undo this. Unused money goes back to your balance. Anyone who already accepted is still paid if their post is approved.{summary.click_pay !== null && " The money for clicks stays set aside until their clicks stop counting, then what is left comes back."}</p>
            <Form action={cancelCampaign.bind(null, campaign.id)} submit="Cancel campaign" kind="danger">
              <CheckField name="sure">I want to cancel {campaign.name}.</CheckField>
            </Form>
          </div>
        </details>
      )}
      {["cancelled", "completed"].includes(status) && <ButtonLink href="/advertiser/campaigns/new">Create a new campaign</ButtonLink>}
    </div>
  );
}
