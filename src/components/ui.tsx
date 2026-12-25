import Link from "next/link";
import type { ReactNode } from "react";

const button = "inline-flex min-h-12 items-center justify-center rounded-lg px-5 text-base font-semibold transition-colors";
export const buttonStyles = {
  primary: `${button} bg-indigo text-white hover:bg-indigo-deep disabled:opacity-60`,
  secondary: `${button} border border-line bg-white text-indigo hover:bg-wash disabled:opacity-60`,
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
    <div className={`rounded-lg p-4 ${tones[tone]}`} role={tone === "bad" ? "alert" : undefined}>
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
  return <span className={`inline-block shrink-0 rounded-full px-3 py-1 text-sm font-semibold ${tones[tone]}`}>{label}</span>;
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
            stroke={i < filled ? "var(--color-marigold)" : "rgb(255 255 255 / 0.22)"} />
        ))}
      </svg>
      <span className="absolute inset-0 grid place-items-center font-display text-2xl font-bold" aria-hidden>{percent}%</span>
    </div>
  );
}

export function PageHeading({ title, children, back }: { title: string; children?: ReactNode; back?: { href: string; label: string } }) {
  return (
    <header className="mb-6">
      {back && <Link href={back.href} className="mb-3 inline-flex min-h-11 items-center font-semibold text-indigo underline-offset-4 hover:underline">Back to {back.label}</Link>}
      <h1>{title}</h1>
      {children && <p className="mt-2 max-w-prose text-muted">{children}</p>}
    </header>
  );
}

export function Loading() {
  return (
    <div className="animate-pulse space-y-4" role="status">
      <span className="sr-only">Loading</span>
      <div className="h-8 w-2/3 rounded bg-wash" />
      <div className="h-28 rounded-lg bg-wash" />
      <div className="h-28 rounded-lg bg-wash" />
    </div>
  );
}

export function Facts({ items }: { items: [string, ReactNode][] }) {
  return (
    <dl className="divide-y divide-line border-y border-line">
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
    <dl className="grid grid-cols-2 gap-x-6 gap-y-4 rounded-lg bg-wash p-5 tabular-nums sm:grid-cols-3">
      {items.map(([label, value]) => (
        <div key={label}><dt className="text-sm text-muted">{label}</dt><dd className="font-display text-xl font-bold break-words">{value}</dd></div>
      ))}
    </dl>
  );
}
