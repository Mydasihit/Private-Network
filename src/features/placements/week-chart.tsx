"use client";

import { useState } from "react";
import { formatNaira } from "@/lib/format";

const names = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const [W, H, X, TOP, BASE] = [350, 104, 14, 10, 98];

/** One point for each day so far. Tap a day to read its amount. Days still to come stay empty. */
export function WeekChart({ days }: { days: number[] }) {
  const [picked, setPicked] = useState<number | null>(null);
  const most = Math.max(...days, 1);
  const x = (i: number) => X + (i * (W - 2 * X)) / 6;
  const y = (v: number) => BASE - (v / most) * (BASE - TOP);
  const line = days.map((v, i) => `${i ? "L" : "M"}${x(i)} ${y(v)}`).join("");
  return (
    <div className="mt-2">
      <p className="min-h-6 text-sm text-muted" aria-live="polite">{picked === null ? "Tap a day to see its amount" : `${names[picked]}: ${formatNaira(days[picked])}`}</p>
      <div className="relative">
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full" aria-hidden>
          {[TOP, (TOP + BASE) / 2, BASE].map((v) => <path key={v} d={`M0 ${v}H${W}`} stroke="var(--color-line)" />)}
          {names.map((n, i) => <path key={n} d={`M${x(i)} ${TOP}V${BASE}`} stroke="var(--color-line)" />)}
          <path d={`${line}L${x(days.length - 1)} ${BASE}L${x(0)} ${BASE}Z`} fill="var(--color-plum)" fillOpacity="0.12" />
          <path d={line} fill="none" stroke="var(--color-plum)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
          {days.map((v, i) => <circle key={i} cx={x(i)} cy={y(v)} r={picked === i ? 6 : 4} fill="var(--color-plum)" stroke="#fff" strokeWidth="1.500" />)}
        </svg>
        <div className="absolute inset-0 flex" style={{ marginInline: `${((X - (W - 2 * X) / 12) / W) * 100}%` }}>
          {names.map((n, i) => i < days.length
            ? <button key={n} type="button" className="flex-1 rounded-lg" aria-label={`${n}: ${formatNaira(days[i])}`} onClick={() => setPicked(i)} onPointerEnter={() => setPicked(i)} onFocus={() => setPicked(i)} />
            : <span key={n} className="flex-1" />)}
        </div>
      </div>
      <div className="flex text-xs text-muted" style={{ marginInline: `${((X - (W - 2 * X) / 12) / W) * 100}%` }} aria-hidden>
        {names.map((n) => <span key={n} className="flex-1 text-center">{n}</span>)}
      </div>
    </div>
  );
}
