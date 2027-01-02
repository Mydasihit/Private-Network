import Link from "next/link";
import type { ReactNode } from "react";
import { Brand } from "@/components/shell";
import { ButtonLink } from "@/components/ui";
import { SITE, SITE_NAME } from "@/lib/site";
import type { Question } from "./questions";

/** Facts for search engines. "<" is escaped so text can never close the script tag. */
export function Facts({ data }: { data: object }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify({ "@context": "https://schema.org", ...data }).replace(/</g, "\\u003c") }} />;
}
export const organization = { "@type": "Organization", "@id": `${SITE}/#organization`, name: SITE_NAME, url: SITE, logo: `${SITE}/icon-512.png`, areaServed: { "@type": "Country", name: "Nigeria" }, parentOrganization: { "@type": "Organization", name: "Yaries Digital Labs Ltd", url: "https://yaries.com/" }, contactPoint: { "@type": "ContactPoint", contactType: "customer support", telephone: "+2348064103799", areaServed: "NG" } };
const faq = (path: string, items: Question[]) => ({
  "@type": "FAQPage", "@id": `${SITE}${path}#questions`, url: `${SITE}${path}`, inLanguage: "en-NG",
  mainEntity: items.map(({ q, a }) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })),
});

export function Questions({ title, items }: { title: string; items: Question[] }) {
  return (
    <section className="mt-14">
      <h2 className="text-2xl sm:text-3xl">{title}</h2>
      <div className="mt-5 divide-y divide-line border-y border-line">
        {items.map(({ q, a }) => <div key={q} className="py-5"><h3 className="text-lg font-semibold">{q}</h3><p className="mt-1.5 max-w-[62ch] text-muted">{a}</p></div>)}
      </div>
    </section>
  );
}

const link = "inline-flex min-h-11 items-center underline-offset-4 hover:underline";
export function PublicFooter() {
  return (
    <footer className="mx-auto max-w-3xl border-t border-line px-4 py-6 text-muted">
      <nav aria-label="More" className="flex flex-wrap gap-x-6">
        <Link href="/get-paid-to-share" className={link}>Get paid to share</Link>
        <Link href="/whatsapp-status-advertising" className={link}>WhatsApp Status advertising</Link>
      </nav>
      <p className="mt-2">© 2026 Private Network</p>
      <p className="mt-2">
        Private Network is run by <a href="https://yaries.com/" className="underline underline-offset-4">Yaries Digital Labs Ltd</a>.{" "}
        <a href="https://wa.me/2348064103799" className="underline underline-offset-4">WhatsApp</a> or call{" "}
        <a href="tel:+2348064103799" className="underline underline-offset-4">08064103799</a>.
      </p>
    </footer>
  );
}

/** A page that answers one search: a clear answer first, then the steps, then the questions people ask. */
export function GuidePage({ path, title, answer, steps, action, questions, children }: {
  path: string; title: string; answer: string; steps: [string, string][]; action: string; questions: Question[]; children?: ReactNode;
}) {
  return (
    <>
      <Facts data={{ "@graph": [organization, faq(path, questions)] }} />
      <header className="mx-auto flex max-w-3xl items-center justify-between px-4 pt-4"><Brand /><Link href="/sign-in" className={`${link} font-semibold`}>Sign in</Link></header>
      <main className="mx-auto max-w-3xl px-4 pt-10 pb-16 sm:pt-16">
        <h1 className="text-4xl sm:text-5xl">{title}</h1>
        <p className="mt-5 mb-7 max-w-[56ch] text-lg text-muted">{answer}</p>
        <ButtonLink href="/sign-up">{action}</ButtonLink>
        <section className="mt-14">
          <h2 className="text-2xl sm:text-3xl">How it works</h2>
          <ol className="mt-5 grid gap-6 sm:grid-cols-2">
            {steps.map(([name, text], i) => <li key={name}><h3 className="text-lg font-semibold">{i + 1}. {name}</h3><p className="mt-1 text-muted">{text}</p></li>)}
          </ol>
        </section>
        <Questions title="Questions people ask" items={questions} />
        {children}
      </main>
      <PublicFooter />
    </>
  );
}
