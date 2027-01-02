import { business, sharing } from "@/features/public/questions";
import { SITE } from "@/lib/site";

/** A plain summary for AI assistants. Same facts as the pages, from the same file. */
export function GET() {
  const list = (items: typeof sharing) => items.map(({ q, a }) => `- ${q} ${a}`).join("\n");
  const text = `# Private Network

> Private Network is a Nigerian service where businesses pay people to share their offers on WhatsApp Status. People earn a fixed reward for each post the team approves.

Campaigns run on WhatsApp Status only. Private Network is not part of Meta or WhatsApp, and is not a VPN or a networking product. It is run by Yaries Digital Labs Ltd (https://yaries.com/). WhatsApp or call +234 806 410 3799.

## Pages

- [Home](${SITE}): what Private Network does
- [Get paid to share](${SITE}/get-paid-to-share): for people who share and earn
- [WhatsApp Status advertising](${SITE}/whatsapp-status-advertising): for businesses

## For people who share

${list(sharing)}

## For businesses

${list(business)}
`;
  return new Response(text, { headers: { "content-type": "text/plain; charset=utf-8" } });
}
