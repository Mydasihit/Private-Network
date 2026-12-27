import Link from "next/link";
import type { ReactNode } from "react";
import { Icon } from "./icons";

const button = "inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl px-5 text-base font-semibold transition-colors";
export const buttonStyles = {
  primary: `${button} action text-white disabled:opacity-60`,
  secondary: `${button} border border-plum/60 bg-white text-plum hover:bg-wash disabled:opacity-60`,
  quiet: `${button} text-muted underline underline-offset-4 hover:text-ink disabled:opacity-60`,
  danger: `${button} border border-bad bg-white text-bad hover:bg-bad-wash disabled:opacity-60`,
};

export function ButtonLink({ href, kind = "primary", children }: {
  href: string; kind?: keyof typeof buttonStyles; children: ReactNode;
}) {
  return <Link href={href} className={buttonStyles[kind]}>{children}</Link>;
}

const tones = {
  good: "bg-good-wash text-good", bad: "bg-bad-wash text-bad", wait: "bg-wait-wash text-wait", plain: "bg-wash text-ink",
};
export type Tone = keyof typeof tones;

export function Notice({ tone = "plain", title, children }: { tone?: Tone; title?: string; children?: ReactNode }) {
  return (
    <div className={`rounded-2xl p-4 ${tone === "plain" ? "bg-lilac text-ink" : tones[tone]}`} role={tone === "bad" ? "alert" : undefined}>
      {title && <p className="font-semibold">{title}</p>}
      {children && <div className={title ? "mt-1" : undefined}>{children}</div>}
    </div>
  );
}

const statuses: Record<string, [string, Tone]> = {
  unverified: ["Not verified", "plain"], pending: ["In review", "wait"], verified: ["Verified", "good"],
  rejected: ["Needs changes", "bad"], suspended: ["Suspended", "bad"],
};
export function Badge({ label, tone }: { label: string; tone: Tone }) {
  return <span className={`inline-block shrink-0 rounded-full px-3 py-1 text-sm font-medium ${tones[tone]}`}>{label}</span>;
}
export function StatusBadge({ status }: { status: string }) {
  const [label, tone] = statuses[status] ?? [status, "plain"];
  return <Badge label={label} tone={tone} />;
}

/** A segmented ring, like the one around a Status update. Each segment is one part of the profile. */
export function StatusRing({ percent, segments = 12 }: { percent: number; segments?: number }) {
  const gap = 10;
  const length = 360 / segments - gap;
  const filled = Math.round((percent / 100) * segments);
  return (
    <div className="relative size-28 shrink-0" role="img" aria-label={`Profile ${percent}% complete`}>
      <svg viewBox="0 0 100 100" className="size-full -rotate-90" aria-hidden>
        {Array.from({ length: segments }, (_, i) => (
          <circle key={i} cx="50" cy="50" r="44" fill="none" strokeWidth="7" strokeLinecap="round" pathLength="360"
            strokeDasharray={`${length} ${360 - length}`} strokeDashoffset={-(i * (360 / segments) + gap / 2)}
            stroke={i < filled ? "#fff" : "rgb(255 255 255 / 0.25)"} />
        ))}
      </svg>
      <span className="absolute inset-0 grid place-items-center font-display text-2xl font-bold" aria-hidden>{percent}%</span>
    </div>
  );
}

export function PageHeading({ title, children, back }: { title: string; children?: ReactNode; back?: { href: string; label: string } }) {
  return (
    <header className="mb-6">
      {back && <Link href={back.href} className="-ml-1 mb-1 inline-flex min-h-11 items-center gap-1.5 font-semibold text-plum underline-offset-4 hover:underline"><Icon name="arrow-left" className="size-5" />Back to {back.label}</Link>}
      <h1>{title}</h1>
      {children && <p className="mt-2 max-w-prose text-muted">{children}</p>}
    </header>
  );
}

export function Loading() {
  return (
    <div className="animate-pulse space-y-4" role="status">
      <span className="sr-only">Loading</span>
      <div className="h-8 w-2/3 rounded-xl bg-lilac" />
      <div className="h-24 rounded-2xl bg-lilac" />
      <div className="h-64 rounded-2xl bg-wash" />
    </div>
  );
}

export function Facts({ items }: { items: [string, ReactNode][] }) {
  return (
    <dl className="panel divide-y divide-line">
      {items.map(([label, value]) => (
        <div key={label} className="grid gap-x-4 py-3 sm:grid-cols-[12rem_1fr]">
          <dt className="text-sm text-muted">{label}</dt>
          <dd className="break-words">{value || <span className="text-muted">Not given</span>}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Numbers({ items }: { items: [string, ReactNode][] }) {
  return (
    <dl className="grid grid-cols-2 gap-2.5 tabular-nums sm:grid-cols-3">
      {items.map(([label, value]) => (
        <div key={label} className="flex flex-col-reverse justify-end rounded-2xl border border-line bg-white px-4 py-3 shadow-card"><dt className="text-sm text-muted">{label}</dt><dd className="text-xl font-bold break-words">{value}</dd></div>
      ))}
    </dl>
  );
}

const discs = ["bg-[#a3182b]", "bg-[#1d1a26]", "bg-[#1f5f4a]", "bg-[#9a4a05]", "bg-[#1f4f8f]", "bg-[#560d70]"];

/** A photo, or initials when there is none or it does not load. The colour always follows the name. */
export function Avatar({ name, photo, className = "size-11 text-sm" }: { name: string; photo?: string | null; className?: string }) {
  const words = name.trim().split(/\s+/);
  const letters = (words[0]?.[0] ?? "") + (words.length > 1 ? words.at(-1)![0] : "");
  const disc = discs[[...name].reduce((sum, c) => sum + c.codePointAt(0)!, 0) % discs.length];
  return (
    <span className={`relative grid shrink-0 place-items-center overflow-hidden rounded-full font-bold text-white uppercase ${disc} ${className}`} aria-hidden>
      {letters}
      {/* eslint-disable-next-line @next/next/no-img-element -- private and already small */}
      {photo && <img src={`/photos/${photo}`} alt="" className="absolute inset-0 size-full object-cover" />}
    </span>
  );
}

/** The purple balance card from the design. */
export function BalanceCard({ label, amount, large, children }: { label: string; amount: string; large?: boolean; children?: ReactNode }) {
  return (
    <section className={`hero flex flex-wrap items-center gap-x-4 gap-y-3 rounded-2xl px-5 shadow-card ${large ? "py-6" : "py-4"}`}>
      <Icon name="banknote" className={large ? "size-11" : "size-9"} />
      <div className="min-w-0 flex-1">
        <p className="text-sm text-white/90">{label}</p>
        <p className={`font-bold tracking-tight tabular-nums ${large ? "text-3xl" : "text-2xl"}`}>{amount}</p>
      </div>
      {children}
    </section>
  );
}

/** Filter chips that scroll sideways, as links so they work before scripts load. */
export function Chips({ label, items }: { label: string; items: { href: string; label: string; active: boolean }[] }) {
  return (
    <nav aria-label={label} className="-mx-4 flex gap-2 overflow-x-auto px-4 py-1 [scrollbar-width:none]">
      {items.map((item) => (
        <Link key={item.href} href={item.href} aria-current={item.active ? "page" : undefined}
          className={`inline-flex min-h-11 shrink-0 items-center rounded-full px-4 font-medium ${item.active ? "action text-white" : "bg-lilac/70 text-ink hover:bg-lilac"}`}>{item.label}</Link>
      ))}
    </nav>
  );
}
