import type { Metadata } from "next";
import { Form, TextField } from "@/components/form";
import { Notice, PageHeading } from "@/components/ui";
import { setReceivingBank, setTopUpWhatsapp } from "@/features/funding/actions";
import { changeSetting } from "@/features/admin/actions";
import { staffPage } from "@/lib/session";

export const metadata: Metadata = { title: "Settings" };

const LABELS: Record<string, [string, string]> = {
  platform_fee_rate: ["Our fee, percent of the reward", "Campaigns already sent keep the fee they were quoted."],
  reward_default_image: ["Suggested reward for an image, naira", "Businesses can change it for each campaign."],
  reward_default_video: ["Suggested reward for a video, naira", "Businesses can change it for each campaign."],
  reward_default_carousel: ["Suggested reward for a carousel, naira", "Businesses can change it for each campaign."],
  click_default_image: ["Suggested pay for a click on an image, naira", "Businesses can change it for each campaign."],
  click_default_video: ["Suggested pay for a click on a video, naira", "Businesses can change it for each campaign."],
  click_default_carousel: ["Suggested pay for a click on a carousel, naira", "Businesses can change it for each campaign."],
  recommended_people: ["People in the budget we suggest for posts", ""],
  recommended_clicks_per_post: ["Clicks for each post in the budget we suggest for clicks", ""],
  click_limit_per_post: ["Most clicks paid on one post", "Applies to people who accept after the change."],
  click_limit_per_network: ["Most clicks paid on one post from the same internet connection", "People on the same mobile network can share a connection, so too low a number leaves out real people."],
  click_window_hours: ["Hours after posting that clicks still count", "A Status disappears after 24 hours."],
  click_hold_days: ["Days we hold click pay before paying it", "Time to spot clicks that are not real."],
  withdrawal_minimum: ["Smallest withdrawal, naira", ""],
  evidence_minimum_hours_live: ["Hours a post must be up before proof", "A Status disappears after 24 hours. Applies to posts already accepted."],
  evidence_deadline_hours: ["Hours to send proof after accepting", "Applies to campaigns created after the change."],
  evidence_resubmissions: ["Extra tries at proof", ""],
  evidence_retention_days: ["Days to keep screenshots after a campaign ends", ""],
  funding_minimum: ["Smallest payment in, naira", ""],
  funding_maximum: ["Largest payment in, naira", ""],
};

export default async function Page({ searchParams }: PageProps<"/admin/settings">) {
  const { saved } = await searchParams;
  const [, { data, error }] = await staffPage("settings.manage", (supabase) =>
    supabase.from("platform_settings").select("key, value").in("key", [...Object.keys(LABELS), "receiving_bank", "top_up_whatsapp"]));
  if (error) throw new Error("Could not load settings", { cause: error });
  const bank = data.find((d) => d.key === "receiving_bank")?.value as { bank: string; number: string; name: string } | null | undefined;
  const whatsapp = data.find((d) => d.key === "top_up_whatsapp")?.value as string | null | undefined;
  return (
    <div className="space-y-8">
      <PageHeading title="Settings" back={{ href: "/admin", label: "dashboard" }}>Each change is recorded with your name.</PageHeading>
      {saved && <Notice tone="good">Saved.</Notice>}
      <section className="space-y-4">
        <h2>Account businesses pay into</h2>
        {!bank && <Notice tone="wait" title="Not set">Businesses cannot top up until you add it.</Notice>}
        <p className="text-muted">Businesses send their top-ups here. Everyone who handles money is told when it changes.</p>
        <Form action={setReceivingBank} submit="Save account" kind="secondary">
          <TextField name="bank" label="Bank" initial={bank?.bank} maxLength={80} />
          <TextField name="number" label="Account number" inputMode="numeric" initial={bank?.number} maxLength={12} autoComplete="off" />
          <TextField name="account_name" label="Name on the account" initial={bank?.name} maxLength={120} />
        </Form>
      </section>
      <section className="space-y-4">
        <h2>WhatsApp for top-ups</h2>
        {!whatsapp && <Notice tone="wait" title="Not set">Businesses only see the bank account until you add it.</Notice>}
        <p className="text-muted">When a business taps “Top up”, a chat with this number opens with a message ready to send.</p>
        <Form action={setTopUpWhatsapp} submit="Save number" kind="secondary">
          <TextField name="whatsapp" label="WhatsApp number" inputMode="tel" initial={whatsapp} maxLength={20} autoComplete="off" />
        </Form>
      </section>
      {Object.entries(LABELS).map(([key, [label, hint]]) => {
        const value = Number(data.find((d) => d.key === key)?.value);
        return (
          <Form key={key} action={changeSetting.bind(null, key)} submit="Save" kind="secondary">
            <TextField name={key} label={label} hint={hint || undefined} inputMode="numeric" initial={key === "platform_fee_rate" ? Number((value * 100).toFixed(2)) : value} />
          </Form>
        );
      })}
    </div>
  );
}
