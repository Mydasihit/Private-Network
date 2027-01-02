import Link from "next/link";
import { GuidePage } from "@/features/public/page";
import { business } from "@/features/public/questions";
import { publicPage } from "@/lib/site";

const path = "/whatsapp-status-advertising";
export const metadata = publicPage(path, "WhatsApp Status Advertising in Nigeria | Private Network",
  "Put your business on other people's WhatsApp Status. Choose your states, reward and number of people, pay for approved posts, and see the clicks each one brings.");

export default function Page() {
  return (
    <GuidePage path={path} title="WhatsApp Status advertising for Nigerian businesses" action="Create a campaign" questions={business}
      answer="Your own Status only reaches people who already have your number. With Private Network, verified people share your offer on theirs, and you pay for the posts our team approves."
      steps={[
        ["Add your offer", "Upload pictures or videos and write the words people will share."],
        ["Choose who to reach", "Pick the states that matter to you, and the kinds of people your offer suits."],
        ["Set the budget", "Choose the reward for each person and how many people should share. See the total before you pay."],
        ["See what each post brings", "Every person gets their own link, so you can compare the clicks."],
      ]}>
      <p className="mt-10 text-muted">Would you rather share and earn? See how to <Link href="/get-paid-to-share" className="font-semibold text-plum underline">get paid to post on your Status</Link>.</p>
    </GuidePage>
  );
}
