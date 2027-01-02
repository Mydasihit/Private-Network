import type { Metadata } from "next";
import { Form, TextField } from "@/components/form";
import { Notice, PageHeading } from "@/components/ui";
import { setReceivingBank, setTopUpWhatsapp } from "@/features/funding/actions";
import { changeSetting } from "@/features/admin/actions";
import { sendTestEmail } from "@/features/email/actions";
import { formatTime } from "@/lib/format";
import { staffPage } from "@/lib/session";

export const metadata: Metadata = { title: "Settings" };

const LABELS: Record<string, [string, string]> = {
  platform_fee_rate: ["Our fee, percent of the reward", "Campaigns already sent keep the fee they were quoted."],
  reward_default_image: ["Suggested reward for an image, naira", "Businesses can change it for each campaign."],
  reward_default_video: ["Suggested reward for a video, naira", "Businesses can change it for each campaign."],
  withdrawal_minimum: ["Smallest withdrawal, naira", ""],
  evidence_minimum_hours_live: ["Hours a post must be up before proof", "A Status disappears after 24 hours. Applies to posts already accepted."],
  evidence_deadline_hours: ["Hours to send proof after accepting", "Applies to campaigns created after the change. Everyone also gets at least 36 hours from posting."],
  evidence_resubmissions: ["Extra tries at proof", ""],
  evidence_retention_days: ["Days to keep screenshots after a campaign ends", ""],
  funding_minimum: ["Smallest payment in, naira", ""],
  funding_maximum: ["Largest payment in, naira", ""],
  email_daily_limit: ["Most emails in a day", "Resend's free plan stops at 100, and sign-up codes need some of them."],
};

export default async function Page({ searchParams }: PageProps<"/admin/settings">) {
  const { saved, tested } = await searchParams;
  const [, [{ data, error }, health]] = await staffPage("settings.manage", (supabase) => Promise.all([
    supabase.from("platform_settings").select("key, value").in("key", [...Object.keys(LABELS), "receiving_bank", "top_up_whatsapp"]),
    supabase.rpc("email_health").single()]));
  if (error) throw new Error("Could not load settings", { cause: error });
  const bank = data.find((d) => d.key === "receiving_bank")?.value as { bank: string; number: string; name: string } | null | undefined;
  const whatsapp = data.find((d) => d.key === "top_up_whatsapp")?.value as string | null | undefined;
  return (
    <div className="space-y-8">
      <PageHeading title="Settings" back={{ href: "/admin", label: "dashboard" }}>Each change is recorded with your name.</PageHeading>
      {saved && <Notice tone="good">Saved.</Notice>}
      {tested && <Notice tone="good">A test is on its way to your email. It can take 10 minutes.</Notice>}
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
      <Emails health={health.data} />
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

function Emails({ health }: { health: { last_seen_at: string | null; problem: string | null; sent_today: number; waiting: number; failed: number } | null }) {
  if (!health) return null;
  return (
    <section className="space-y-4">
      <h2>Emails</h2>
      {!health.last_seen_at && <Notice tone="wait" title="Not running yet">Nothing has been sent. The job that sends emails has not started.</Notice>}
      {health.problem && <Notice tone="bad" title="Emails are not going out">{health.problem}</Notice>}
      <p className="text-muted">
        Sent today: {health.sent_today}. Waiting: {health.waiting}. Could not be sent this week: {health.failed}.
        {health.last_seen_at && ` Last checked ${formatTime(health.last_seen_at)}.`}
      </p>
      <Form action={sendTestEmail} submit="Send me a test email" kind="secondary" />
    </section>
  );
}
