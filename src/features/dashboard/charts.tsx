"use client";

import { useState, type KeyboardEvent, type PointerEvent } from "react";
import { formatNaira } from "@/lib/format";

export type Series = { name: string; color: string; values: number[] };
type Props = {
  title: string; labels: string[]; series: Series[]; kind: "bars" | "line" | "area"; money?: boolean;
  /** The big one has an axis, grid lines and dates. The small ones are only a shape with a tooltip. */
  full?: boolean;
};

const compact = new Intl.NumberFormat("en-NG", { notation: "compact", maximumFractionDigits: 1 });

/** The top of the axis, so that four equal steps land on easy numbers. */
function ceiling(max: number) {
  const step = Math.max(1, max / 4);
  const power = 10 ** Math.floor(Math.log10(step));
  return 4 * power * [1, 2, 5, 10].find((n) => n * power >= step)!;
}

/** Plain HTML and SVG that stretch to any width. Hover, tap or the arrow keys show the numbers for one day or month. */
export function TrendChart({ title, labels, series, kind, money, full }: Props) {
  const [at, setAt] = useState<number | null>(null);
  const count = labels.length;
  const highest = Math.max(...series.flatMap((s) => s.values));
  const top = full ? ceiling(highest) : Math.max(1, highest * 1.1);
  const x = (i: number) => (kind === "bars" ? (i + 0.5) / count : i / (count - 1)) * 100;
  const y = (v: number) => 100 - (Math.max(0, v) / top) * 100;
  const show = (v: number) => (money ? formatNaira(v) : v.toLocaleString("en-NG"));
  const path = (values: number[]) => values.map((v, i) => {
    if (i === 0) return `M${x(0)},${y(v)}`;
    const middle = (x(i - 1) + x(i)) / 2; // Level at every point, so the curve never goes past the real numbers.
    return `C${middle},${y(values[i - 1])} ${middle},${y(v)} ${x(i)},${y(v)}`;
  }).join("");

  const point = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const share = (event.clientX - box.left) / box.width;
    const i = kind === "bars" ? Math.floor(share * count) : Math.round(share * (count - 1));
    setAt(Math.min(count - 1, Math.max(0, i)));
  };
  const key = (event: KeyboardEvent) => {
    const move = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (event.key === "Escape") setAt(null);
    if (!move) return;
    event.preventDefault();
    setAt((i) => Math.min(count - 1, Math.max(0, (i ?? count - 1) + move)));
  };
  const every = Math.ceil(count / 6);

  return (
    <div className={full ? "pt-2 pb-7 pl-12" : ""}>
      <div role="img" tabIndex={0} onPointerMove={point} onPointerDown={point} onPointerLeave={() => setAt(null)} onKeyDown={key} onFocus={() => setAt((i) => i ?? count - 1)} onBlur={() => setAt(null)}
        aria-label={`${title}. ${at === null ? `From ${labels[0]} to ${labels[count - 1]}. ` + series.map((s) => `${s.name}: ${show(s.values.reduce((a, b) => a + b, 0))} in all`).join(", ") : `${labels[at]}: ${series.map((s) => `${s.name} ${show(s.values[at])}`).join(", ")}`}.`}
        className={`relative touch-pan-y rounded-sm ${full ? "h-60" : "h-16"}`}>
        {full && [0, 1, 2, 3, 4].map((n) => (
          <div key={n} className="absolute inset-x-0 border-t border-line" style={{ bottom: `${n * 25}%` }}>
            <span className="absolute right-full mr-2 -translate-y-1/2 text-xs whitespace-nowrap text-muted tabular-nums">{money && "₦"}{compact.format((top / 4) * n)}</span>
          </div>
        ))}
        {full && labels.map((label, i) => (count - 1 - i) % every === 0 && (
          <span key={label} className={`absolute top-full mt-2 -translate-x-1/2 text-xs whitespace-nowrap text-muted ${((count - 1 - i) / every) % 2 ? "max-sm:hidden" : ""}`} style={{ left: `${x(i)}%` }}>{label}</span>
        ))}
        {kind === "bars" ? (
          <div className="absolute inset-0 flex items-end">
            {series[0].values.map((v, i) => (
              <span key={i} className="flex h-full flex-1 items-end justify-center px-px">
                <span className="w-full max-w-1.5 rounded-t-sm" style={{ height: `${100 - y(v)}%`, minHeight: 2, background: v ? series[0].color : "var(--color-line)", opacity: at === null || at === i ? 1 : 0.45 }} />
              </span>
            ))}
          </div>
        ) : (
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible" aria-hidden>
            {series.map((s) => (
              <g key={s.name}>
                {kind === "area" && <path d={`${path(s.values)}L100,100L0,100Z`} fill={s.color} opacity="0.12" />}
                <path d={path(s.values)} fill="none" stroke={s.color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
              </g>
            ))}
          </svg>
        )}
        {at !== null && kind !== "bars" && <span className="absolute inset-y-0 w-px bg-muted/50" style={{ left: `${x(at)}%` }} />}
        {kind !== "bars" && series.map((s) => s.values.map((v, i) => (at === i || (full && count <= 12) || i === count - 1) && (
          <span key={`${s.name}${i}`} className="absolute size-2.5 -translate-1/2 rounded-full border-2 border-white" style={{ left: `${x(i)}%`, top: `${y(v)}%`, background: s.color }} />
        )))}
        {at !== null && (
          <div className="pointer-events-none absolute bottom-full z-10 mb-2 w-max rounded-xl bg-night px-3 py-2 text-sm text-white shadow-xl"
            style={{ left: `${x(at)}%`, transform: `translateX(-${x(at)}%)` }} aria-hidden>
            <span className="block text-xs text-white/75">{labels[at]}</span>
            {series.map((s) => (
              <span key={s.name} className="flex items-center gap-2"><span className="h-0.5 w-3 rounded-full" style={{ background: `color-mix(in oklab, ${s.color}, white 45%)` }} /><b>{show(s.values[at])}</b><span className="text-white/75">{s.name}</span></span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/** A ring split into parts of one whole. The list beside it carries every number. */
export function Ring({ title, parts, unit }: { title: string; parts: { name: string; color: string; value: number }[]; unit: string }) {
  const [on, setOn] = useState<string | null>(null);
  const total = parts.reduce((sum, p) => sum + p.value, 0);
  const shown = parts.filter((p) => p.value > 0);
  const gap = shown.length > 1 ? 1 : 0;
  const active = parts.find((p) => p.name === on);
  return (
    <>
      <div className="relative mx-auto my-5 size-44">
        <svg viewBox="0 0 100 100" className="size-full -rotate-90" role="img" aria-label={`${title}. ${parts.map((p) => `${p.name}: ${p.value}`).join(", ")}.`}>
          {total === 0 && <circle cx="50" cy="50" r="43" fill="none" stroke="var(--color-line)" strokeWidth="12" />}
          {shown.map((p, i) => (
            <circle key={p.name} cx="50" cy="50" r="43" fill="none" stroke={p.color} strokeWidth={on === p.name ? 14 : 12} pathLength="100"
              strokeDasharray={`${Math.max(0.5, (p.value / total) * 100 - gap)} 100`} strokeDashoffset={(-shown.slice(0, i).reduce((sum, q) => sum + q.value, 0) / total) * 100}
              onPointerEnter={() => setOn(p.name)} onPointerLeave={() => setOn(null)} />
          ))}
        </svg>
        <p className="pointer-events-none absolute inset-0 grid place-content-center text-center">
          <span className="text-3xl font-bold">{(active?.value ?? total).toLocaleString("en-NG")}</span><span className="text-sm text-muted">{active?.name ?? unit}</span>
        </p>
      </div>
      <ul className="-mx-4 mt-auto grid grid-cols-2 gap-px border-t border-line bg-line">
        {parts.map((p) => (
          <li key={p.name} className="flex items-start gap-2 bg-white px-4 py-3 text-sm" onPointerEnter={() => setOn(p.name)} onPointerLeave={() => setOn(null)}>
            <span className="mt-1 size-3 shrink-0 rounded-full" style={{ background: p.color }} /><span><b className="block text-base leading-5">{p.value.toLocaleString("en-NG")}</b><span className="text-muted">{p.name}</span></span>
          </li>
        ))}
      </ul>
    </>
  );
}
