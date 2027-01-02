/** One email, as the database hands it over. Used by the Netlify job, so nothing here may import from Next.js. */
export type Waiting = { id: string; to: string; name: string | null; type: string; title: string; body: string | null; link: string | null; token: string };

const BUTTONS: Record<string, string> = {
  opportunity: "See the campaign", placement: "Open my post", campaign: "Open my campaign", withdrawal: "See my earnings",
  payment: "See my balance", verification: "Open my account", dispute: "See what we decided", welcome: "Get started",
  security: "Check my account", review: "Open it", account: "Open Private Network",
};

/** Emails people can turn off. Money, security and account emails always go. */
const OPTIONAL: Record<string, { kind: "opportunities" | "updates"; label: string }> = {
  opportunity: { kind: "opportunities", label: "Stop emails about new campaigns" },
  placement: { kind: "updates", label: "Stop emails about my posts" },
  campaign: { kind: "updates", label: "Stop emails about my campaigns" },
};

const escape = (text: string) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const button = (email: Waiting) => {
  if (email.link?.startsWith("/admin")) return "Open it";
  return email.link === "/forgot" ? "Choose a new password" : (BUTTONS[email.type] ?? "Open Private Network");
};

export function render(email: Waiting, site: string) {
  // Links come from our own database, but only a path on our own site may ever go in an email.
  const link = site + (/^\/(?!\/)/.test(email.link ?? "") ? email.link : "/");
  const first = email.name?.trim().split(/\s+/)[0];
  const hello = first ? `Hello ${first},` : "Hello,";
  const optional = OPTIONAL[email.type];
  const query = optional && `?person=${email.token}&kind=${optional.kind}`;
  const why = "You are getting this because you have a Private Network account.";
  const help = "Need help? WhatsApp or call 08064103799.";

  const html = `<!doctype html>
<html lang="en-NG"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="color-scheme" content="light"><title>${escape(email.title)}</title></head>
<body style="margin:0;padding:0;background:#f4ecf8;color:#14101f;font-family:Inter,-apple-system,'Segoe UI',Roboto,Arial,sans-serif">
<div style="display:none;max-height:0;overflow:hidden">${escape(email.body ?? "")}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4ecf8"><tr><td align="center" style="padding:28px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px">
<tr><td style="padding:0 4px 18px"><table role="presentation" cellpadding="0" cellspacing="0"><tr>
<td><img src="${site}/icon-192.png" width="36" height="36" alt="" style="display:block;border-radius:9px"></td>
<td style="padding-left:10px;font-size:17px;font-weight:600;color:#560d70">Private Network</td></tr></table></td></tr>
<tr><td style="background:#ffffff;border-radius:18px;padding:28px 24px">
<h1 style="margin:0 0 16px;font-size:24px;line-height:1.25;letter-spacing:-0.02em">${escape(email.title)}</h1>
<p style="margin:0 0 10px;font-size:16px;line-height:1.55">${escape(hello)}</p>
${email.body ? `<p style="margin:0;font-size:16px;line-height:1.55">${escape(email.body).replace(/\n/g, "<br>")}</p>` : ""}
<table role="presentation" cellpadding="0" cellspacing="0" style="margin-top:24px"><tr><td style="background:#560d70;border-radius:14px"><a href="${escape(link)}" style="display:inline-block;padding:14px 22px;font-size:16px;font-weight:600;color:#ffffff;text-decoration:none">${button(email)}</a></td></tr></table>
</td></tr>
<tr><td style="padding:18px 8px 0;font-size:13px;line-height:1.6;color:#5f5870">${help}<br>${why}${optional ? `<br><a href="${escape(`${site}/email/stop${query}`)}" style="color:#5f5870">${optional.label}</a>` : ""}<br>Yaries Digital Labs Ltd, Nigeria</td></tr>
</table></td></tr></table></body></html>`;

  const text = [email.title, hello, email.body, `${button(email)}: ${link}`, `${help}\n${why}`, optional && `${optional.label}: ${site}/email/stop${query}`]
    .filter(Boolean).join("\n\n");

  return {
    subject: email.title, html, text,
    // Gmail and others show their own "Unsubscribe" next to the sender, which calls this address.
    headers: optional && { "List-Unsubscribe": `<${site}/email/unsubscribe${query}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
  };
}
