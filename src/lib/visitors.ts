const AUTOMATIC =
  /bot\b|bot\/|crawl|spider|preview|whatsapp\/|facebookexternalhit|slurp|headless|curl|wget|python-|okhttp|axios|node-fetch|monitor/i;

/** Link previews, crawlers and prefetches are not people. WhatsApp fetches every shared link to draw its preview. */
export function isAutomatic(headers: Headers) {
  const agent = headers.get("user-agent") ?? "";
  const purpose = headers.get("sec-purpose") ?? headers.get("purpose") ?? "";
  return !agent || AUTOMATIC.test(agent) || /prefetch|preview/i.test(purpose);
}
