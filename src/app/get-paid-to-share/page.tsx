import Link from "next/link";
import { GuidePage } from "@/features/public/page";
import { sharing } from "@/features/public/questions";
import { publicPage } from "@/lib/site";

const path = "/get-paid-to-share";
export const metadata = publicPage(path, "Get Paid to Post on WhatsApp Status in Nigeria | Private Network",
  "Share offers from businesses on your WhatsApp Status and earn a fixed reward for each approved post. See the reward before you accept. For adults in Nigeria.");

export default function Page() {
  return (
    <GuidePage path={path} title="Get paid to post on your WhatsApp Status" action="Start sharing" questions={sharing}
      answer="Private Network lets adults in Nigeria earn by sharing businesses on their own WhatsApp Status. You choose the campaign, see the reward first, and are paid for each post our team approves."
      steps={[
        ["Tell us about your contacts", "Say which states they live in and what they like. We never ask for their names or numbers."],
        ["Pick what fits", "See the picture, the rules and the reward before you say yes."],
        ["Share it yourself", "Put it on your WhatsApp Status and leave it up for at least 12 hours."],
        ["Send proof, get paid", "Send a screenshot. Once we approve it, the reward is yours to withdraw to your bank."],
      ]}>
      <p className="mt-10 text-muted">Want people to share your own business? Read about <Link href="/whatsapp-status-advertising" className="font-semibold text-plum underline">WhatsApp Status advertising</Link>.</p>
    </GuidePage>
  );
}
