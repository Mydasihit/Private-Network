import type { Metadata } from "next";
import { PublicShell } from "@/components/shell";
import { Notice, PageHeading } from "@/components/ui";
import { HIDDEN } from "@/lib/site";

// Out of search until a lawyer has replaced the draft. Then remove "robots" and add the page to sitemap.ts.
export const metadata: Metadata = { title: "Privacy", robots: HIDDEN };

export default function Page() {
  return (
    <PublicShell>
      <PageHeading title="Privacy notice" />
      <Notice tone="wait" title="Draft 1, not legal advice">A lawyer has to replace this text before anyone outside the team signs up.</Notice>
      <ul className="mt-6 list-disc space-y-3 pl-5">
        <li>We keep the details you type in, and your photo if you add one, to verify you and match you with campaigns.</li>
        <li>Businesses do not see your name, photo, phone number or date of birth.</li>
        <li>We never collect your contact list.</li>
        <li>Our staff can see your profile when their job needs it, and their decisions are recorded.</li>
      </ul>
    </PublicShell>
  );
}
