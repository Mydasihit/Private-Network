"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { MoneyInput, useSentValues } from "@/components/form";
import { Icon } from "@/components/icons";
import { formatNaira } from "@/lib/format";
import { costOf, countFor, priceOf, type Line } from "./budget";

type Part = { pay: number; budget: number | null; now?: Line };
const amount = (text: string) => {
  const clean = text.replace(/[₦,\s]/g, "");
  return /^\d{1,11}(\.\d{1,2})?$/.test(clean) && Number(clean) > 0 ? Number(clean) : null;
};
const count = (n: number, one: string, many: string) => `${n.toLocaleString("en-NG")} ${n === 1 ? one : many}`;

/** Reach is always paid for. Clicks can be taken off. A budget nobody has typed in follows our suggestion. */
export function BudgetFields({ feeRate, people, clicksPerPost, reach, clicks }: {
  feeRate: number; people: number; clicksPerPost: number; reach: Part;
  /** Left out while paying for clicks is not open yet. */
  clicks?: Part & { on: boolean };
}) {
  const sent = useSentValues();
  const text = (name: string, initial: number | null) => (sent ? String(sent[name] ?? "") : initial === null ? null : String(initial));
  const [reward, setReward] = useState(text("reward", reach.pay) ?? "");
  const [postBudget, setPostBudget] = useState(text("post_budget", reach.budget));
  const [on, setOn] = useState(sent ? sent.clicks === "on" : Boolean(clicks?.on));
  const [clickPay, setClickPay] = useState(text("click_pay", clicks?.pay ?? null) ?? "");
  const [clickBudget, setClickBudget] = useState(text("click_budget", clicks?.budget ?? null));

  // On a slow phone people can type before this code has loaded. Keep what they typed.
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const field = (name: string) => box.current!.querySelector<HTMLInputElement>(`[name=${name}]`);
    for (const [name, set] of [["reward", setReward], ["post_budget", setPostBudget], ["click_pay", setClickPay], ["click_budget", setClickBudget]] as const) {
      const input = field(name);
      if (input && input.value !== input.defaultValue) set(input.value);
    }
    const tick = field("clicks");
    if (tick && tick.checked !== tick.defaultChecked) setOn(tick.checked);
  }, []);

  const pay = amount(reward);
  const suggestedPosts = pay ? costOf((reach.now?.done ?? 0) + people, pay, feeRate, reach.now) : null;
  const posts = work(pay, postBudget ?? String(suggestedPosts ?? ""), feeRate, reach.now);
  const perClick = amount(clickPay);
  const wantedClicks = Math.max(1, posts?.count && posts.count > 0 ? posts.count : people) * clicksPerPost;
  const suggestedClicks = perClick ? costOf((clicks?.now?.done ?? 0) + wantedClicks, perClick, feeRate, clicks?.now) : null;
  const visits = on ? work(perClick, clickBudget ?? String(suggestedClicks ?? ""), feeRate, clicks?.now) : null;
  const total = posts && posts.count > 0 && (!on || (visits && visits.count > 0)) ? (Math.round(posts.cost * 100) + Math.round((visits?.cost ?? 0) * 100)) / 100 : null;

  return (
    <div ref={box} className="space-y-4">
      <Card icon="send" title="Reach" text="You pay for each approved post." tag="Always on" control={
        <input type="checkbox" checked disabled readOnly aria-label="Reach, always on" className="size-6 shrink-0 accent-plum" />
      }>
        <MoneyInput name="reward" label="Each person earns, in naira" value={reward} onChange={setReward} />
        <MoneyInput name="post_budget" label="Budget for posts, in naira" value={postBudget ?? String(suggestedPosts ?? "")} onChange={setPostBudget} />
        <Pays part={posts} price={pay && priceOf(pay, feeRate)} one="person to post" many="people to post" each="post" done={reach.now?.done} doneText="already accepted" feeRate={feeRate} />
        {!reach.now && <Suggest amount={suggestedPosts} now={postBudget} use={() => setPostBudget(null)} />}
      </Card>
      {clicks && (
        <Card icon="arrow-up-right" title="Clicks" text="You also pay when someone opens your link from a post. These are your leads." control={
          <input type="checkbox" name="clicks" aria-label="Pay for clicks" checked={on} onChange={(e) => setOn(e.target.checked)} className="size-6 shrink-0 accent-plum" />
        }>
          {/* Stays in the page when off, so the amounts are still there when it is turned on again. */}
          <div hidden={!on} className="space-y-4">
            <MoneyInput name="click_pay" label="The person earns for each click, in naira" value={clickPay} onChange={setClickPay} />
            <MoneyInput name="click_budget" label="Budget for clicks, in naira" value={clickBudget ?? String(suggestedClicks ?? "")} onChange={setClickBudget} />
            <Pays part={visits} price={perClick && priceOf(perClick, feeRate)} one="click" many="clicks" each="click" done={clicks.now?.done} doneText="already counted" feeRate={feeRate} />
            {!clicks.now?.count && <Suggest amount={suggestedClicks} now={clickBudget} use={() => setClickBudget(null)} />}
            <p className="text-sm text-muted">Only the first click from each visitor to a post counts. When this budget is used up, posts carry on and clicks are free.</p>
          </div>
        </Card>
      )}
      <p role="status" className="flex items-baseline justify-between gap-4 rounded-2xl bg-lilac/70 px-4 py-3 font-bold">
        <span>Total budget</span><span className="text-xl tabular-nums">{total === null ? "" : formatNaira(total)}</span>
      </p>
    </div>
  );
}

function work(pay: number | null, budget: string, feeRate: number, now?: Line) {
  const money = amount(budget);
  if (!pay || !money) return null;
  const n = countFor(money, pay, feeRate, now);
  const cost = now?.count === n && money === now.budget && pay === now.pay ? now.budget : costOf(n, pay, feeRate, now);
  return { count: n, cost, spare: Math.round((money - cost) * 100) / 100 };
}

function Card({ icon, title, tag, text, control, children }: { icon: Parameters<typeof Icon>[0]["name"]; title: string; tag?: string; text: string; control: ReactNode; children: ReactNode }) {
  return (
    <section className="rounded-2xl border border-line bg-white p-4 shadow-card">
      <label className="flex items-center gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-lilac text-plum"><Icon name={icon} className="size-5" /></span>
        <span className="min-w-0 flex-1"><span className="block text-lg font-bold">{title}{tag && <span className="ml-2 text-sm font-semibold text-good">{tag}</span>}</span><span className="block text-sm text-muted">{text}</span></span>
        {control}
      </label>
      <div className="mt-4 space-y-4 empty:hidden">{children}</div>
    </section>
  );
}

function Pays({ part, price, one, many, each, done, doneText, feeRate }: {
  part: ReturnType<typeof work>; price: number | null; one: string; many: string; each: string; done?: number; doneText: string; feeRate: number;
}) {
  if (!part || !price) return null;
  const enough = part.count > 0 && part.count >= (done ?? 0);
  return (
    <p role="status" className="text-sm">
      {enough ? <strong>Pays for {count(part.count, one, many)}{done ? `, with ${done.toLocaleString("en-NG")} ${doneText}` : ""}.</strong>
        : <strong className="text-bad">{done ? `This does not cover the ${done.toLocaleString("en-NG")} ${doneText}.` : `This is less than one ${each} costs.`}</strong>}{" "}
      <span className="text-muted">Each {each} costs you {formatNaira(price)} with our {Math.round(feeRate * 100)}% fee.
        {enough && part.spare > 0 && ` We set aside ${formatNaira(part.cost)}, and ${formatNaira(part.spare)} stays in your balance.`}</span>
    </p>
  );
}

function Suggest({ amount: suggested, now, use }: { amount: number | null; now: string | null; use: () => void }) {
  if (!suggested) return null;
  if (now === null || amount(now) === suggested) return <p className="text-sm text-muted">This is the budget we suggest. You can type any amount.</p>;
  return <button type="button" onClick={use} className="inline-flex min-h-11 items-center font-semibold text-plum underline">Use our suggestion, {formatNaira(suggested)}</button>;
}
