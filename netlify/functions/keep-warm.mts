import type { Config } from "@netlify/functions";

/** Opens the front page every few minutes. An app nobody has used for a while takes 3 to 4 seconds to wake up. */
export default async function keepWarm() {
  const response = await fetch(process.env.URL!, { signal: AbortSignal.timeout(20_000) });
  if (!response.ok) throw new Error(`The front page answered ${response.status}.`);
}

// About 20 of the 300 monthly credits.
export const config: Config = { schedule: "*/5 * * * *" };
