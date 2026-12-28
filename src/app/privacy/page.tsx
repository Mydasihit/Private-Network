import type { Metadata } from "next";
import { PublicShell } from "@/components/shell";
import { Notice, PageHeading } from "@/components/ui";

export const metadata: Metadata = { title: "Privacy" };

export default function Page() {
  return (
    <PublicShell>
      <PageHeading title="Privacy notice" />
      <Notice tone="wait" title="Draft 1, not legal advice">A lawyer has to replace this text before anyone outside the team signs up.</Notice>
      <ul className="mt-6 list-disc space-y-3 pl-5">
        <li>We keep the details you type in, and your photo if you add one, to verify you and match you with campaigns.</li>
        <li>Businesses do not see your name, photo, phone number or date of birth.</li>
        <li>When someone opens a campaign link, we count the visit. To spot false clicks we keep a scrambled fingerprint of their internet connection, only for that link, and erase it once the clicks are settled.</li>
        <li>We never collect your contact list.</li>
        <li>Our staff can see your profile when their job needs it, and their decisions are recorded.</li>
      </ul>
    </PublicShell>
  );
}
