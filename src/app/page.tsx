import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Brand } from "@/components/shell";
import { ButtonLink } from "@/components/ui";
import { getSession, homeFor } from "@/lib/session";

async function SkipWhenSignedIn() {
  const session = await getSession();
  if (session) redirect(homeFor(session));
  return null;
}

const steps = [
  ["Tell us about you and your contacts", "Where they live, what they like and roughly how many see your Status."],
  ["Pick what fits", "See the content, the rules and the reward before you say yes."],
  ["Share it yourself", "Nothing is ever posted for you."],
  ["Send proof, get paid", "We review a screenshot, then credit your wallet."],
];

export default function Home() {
  return (
    <>
      <Suspense fallback={null}><SkipWhenSignedIn /></Suspense>
      <header className="bg-indigo-deep text-white">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-2">
          <Brand />
          <a href="/sign-in" className="inline-flex min-h-11 items-center font-semibold underline-offset-4 hover:underline">Sign in</a>
        </div>
        <div className="mx-auto max-w-3xl px-4 pt-12 pb-14">
          <h1 className="max-w-[16ch] text-[2.5rem] leading-[1.05] sm:text-6xl">Your Status is worth something</h1>
          <p className="mt-5 max-w-prose text-lg text-white/85">
            Businesses pay people like you to share their offers with the contacts who already trust you.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <a href="/sign-up" className="inline-flex min-h-12 items-center justify-center rounded-lg bg-marigold px-5 font-semibold text-ink hover:brightness-95">Create an account</a>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-4 py-12">
        <h2 className="text-2xl">How you earn</h2>
        <ol className="mt-4 divide-y divide-line border-y border-line">
          {steps.map(([title, body], i) => (
            <li key={title} className="grid grid-cols-[2.5rem_1fr] py-4">
              <span className="font-display text-xl font-bold text-indigo" aria-hidden>{i + 1}</span>
              <div><h3 className="font-bold">{title}</h3><p className="text-muted">{body}</p></div>
            </li>
          ))}
        </ol>
        <section className="mt-12 rounded-lg bg-wash p-6">
          <h2 className="text-2xl">Have a business?</h2>
          <p className="mt-2 mb-5 max-w-prose">Put your offer in front of people through someone they know, and see what each share brings in.</p>
          <ButtonLink href="/sign-up">Set up your business</ButtonLink>
        </section>
        <p className="mt-10 text-sm text-muted">Campaigns are not open yet. You can set up and verify your account now.</p>
      </main>
    </>
  );
}
