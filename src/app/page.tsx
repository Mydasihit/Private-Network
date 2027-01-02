import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Brand } from "@/components/shell";
import { ButtonLink } from "@/components/ui";
import { Story } from "@/features/home/story";
import "@/features/home/story.css";
import { Facts, organization, PublicFooter, Questions } from "@/features/public/page";
import { sharing } from "@/features/public/questions";
import { getSession, homeFor } from "@/lib/session";
import { publicPage, SITE, SITE_NAME } from "@/lib/site";

export const metadata = publicPage("/", "Private Network | Get Paid to Share on WhatsApp Status",
  "Nigerian businesses pay people to share their offers on WhatsApp Status. See the reward first, share it yourself, send proof and get paid to your bank.");

async function SkipWhenSignedIn() {
  const session = await getSession();
  if (session) redirect(homeFor(session));
  return null;
}

export default function Home() {
  return (
    <>
      <Suspense fallback={null}><SkipWhenSignedIn /></Suspense>
      <Facts data={{ "@graph": [organization, { "@type": "WebSite", "@id": `${SITE}/#website`, name: SITE_NAME, url: SITE, inLanguage: "en-NG", publisher: { "@id": organization["@id"] } }] }} />
      <main>
        <Story header={
          <header>
            <Brand />
            <nav aria-label="Main" className="flex gap-5 font-semibold sm:gap-8">
              <a href="#business" className="inline-flex min-h-11 items-center underline-offset-4 hover:underline">For business</a>
              <a href="/sign-in" className="inline-flex min-h-11 items-center underline-offset-4 hover:underline">Sign in</a>
            </nav>
          </header>
        } />
        <section id="business" className="mx-auto max-w-3xl px-4 py-16 sm:py-28">
          <h2 className="text-3xl sm:text-5xl">Have a business?</h2>
          <p className="mt-4 mb-7 max-w-[46ch] text-lg text-muted">Put your offer in front of people through someone they know, and see what each share brings in.</p>
          <ButtonLink href="/sign-up" kind="secondary">Set up your business</ButtonLink>
        </section>
        <div className="mx-auto max-w-3xl px-4 pb-16"><Questions title="Before you start" items={sharing.slice(0, 6)} /></div>
      </main>
      <PublicFooter />
    </>
  );
}
