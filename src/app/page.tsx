import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Brand } from "@/components/shell";
import { ButtonLink } from "@/components/ui";
import { Story } from "@/features/home/story";
import "@/features/home/story.css";
import { getSession, homeFor } from "@/lib/session";

async function SkipWhenSignedIn() {
  const session = await getSession();
  if (session) redirect(homeFor(session));
  return null;
}

export default function Home() {
  return (
    <>
      <Suspense fallback={null}><SkipWhenSignedIn /></Suspense>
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
      </main>
      <footer className="mx-auto max-w-3xl border-t border-line px-4 py-6 text-muted">
        <div className="flex gap-6">
        <a href="/terms" className="inline-flex min-h-11 items-center underline-offset-4 hover:underline">Terms</a>
        <a href="/privacy" className="inline-flex min-h-11 items-center underline-offset-4 hover:underline">Privacy</a>
        </div>
        <p className="mt-2 text-sm">WhatsApp, Instagram and Facebook belong to Meta. Private Network is not part of Meta or endorsed by it. Screens on this page are examples.</p>
      </footer>
    </>
  );
}
