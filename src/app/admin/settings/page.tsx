import type { Metadata } from "next";
import { Form, TextField } from "@/components/form";
import { Notice, PageHeading } from "@/components/ui";
import { changeSetting } from "@/features/admin/actions";
import { requireStaff } from "@/lib/session";

export const metadata: Metadata = { title: "Settings" };

const LABELS: Record<string, [string, string]> = {
  platform_fee_rate: ["Our fee, percent of the reward", "Campaigns already sent keep the fee they were quoted."],
  reward_default_image: ["Suggested reward for an image, naira", "Businesses can change it for each campaign."],
  reward_default_video: ["Suggested reward for a video, naira", "Businesses can change it for each campaign."],
  withdrawal_minimum: ["Smallest withdrawal, naira", ""],
  evidence_minimum_hours_live: ["Hours a post must be up before proof", "A Status disappears after 24 hours. Applies to posts already accepted."],
  evidence_deadline_hours: ["Hours to send proof after accepting", "Applies to campaigns created after the change."],
  evidence_resubmissions: ["Extra tries at proof", ""],
  evidence_retention_days: ["Days to keep screenshots after a campaign ends", ""],
  funding_minimum: ["Smallest payment in, naira", ""],
  funding_maximum: ["Largest payment in, naira", ""],
};

export default async function Page({ searchParams }: PageProps<"/admin/settings">) {
  const [{ supabase }, { saved }] = await Promise.all([requireStaff("settings.manage"), searchParams]);
  const { data, error } = await supabase.from("platform_settings").select("key, value").in("key", Object.keys(LABELS));
  if (error) throw new Error("Could not load settings", { cause: error });
  return (
    <div className="space-y-8">
      <PageHeading title="Settings" back={{ href: "/admin", label: "reviews" }}>Each change is recorded with your name.</PageHeading>
      {saved && <Notice tone="good">Saved.</Notice>}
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
