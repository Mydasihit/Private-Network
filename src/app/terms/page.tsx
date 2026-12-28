import type { Metadata } from "next";
import { PublicShell } from "@/components/shell";
import { Notice, PageHeading } from "@/components/ui";

export const metadata: Metadata = { title: "Terms" };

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
        <li>Where a campaign pays for clicks, only the first click from each different person counts, up to the limit shown. Your own clicks, repeat clicks, and clicks you paid for or arranged do not count.</li>
        <li>We hold click pay for a few days to check it, and it is paid only if the post is approved.</li>
        <li>We can suspend accounts that send false proof, false clicks or false information.</li>
      </ul>
    </PublicShell>
  );
}
