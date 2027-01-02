import type { Metadata } from "next";
import { PublicShell } from "@/components/shell";
import { Notice, PageHeading } from "@/components/ui";
import { HIDDEN } from "@/lib/site";

// Out of search until a lawyer has replaced the draft. Then remove "robots" and add the page to sitemap.ts.
export const metadata: Metadata = { title: "Terms", robots: HIDDEN };

export default function Page() {
  return (
    <PublicShell>
      <PageHeading title="Terms" />
      <Notice tone="wait" title="Draft 1, not legal advice">A lawyer has to replace this text before anyone outside the team signs up.</Notice>
      <ul className="mt-6 list-disc space-y-3 pl-5">
        <li>You must be 18 or older to share campaigns for a reward.</li>
        <li>The details you give must be true, and your name must match the bank account we pay.</li>
        <li>You choose what to share. We never post for you or ask for your passwords.</li>
        <li>You must follow the rules of the platforms you share on.</li>
        <li>We can suspend accounts that send false proof or false information.</li>
      </ul>
    </PublicShell>
  );
}
