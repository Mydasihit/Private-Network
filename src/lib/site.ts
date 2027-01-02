import type { Metadata } from "next";

/** The live address, fixed at build time by next.config.ts. Anything that is not the live site must stay out of search. */
export const SITE = process.env.SITE_URL || "http://localhost:3000";
export const SEARCHABLE = Boolean(process.env.SITE_URL);
export const SITE_NAME = "Private Network";

/** One place for a public page's title, description, main address and share card. Images come from opengraph-image.jpg. */
export function publicPage(path: string, title: string, description: string): Metadata {
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: path },
    openGraph: { type: "website", siteName: SITE_NAME, locale: "en_NG", url: path, title, description, images: [SHARE_IMAGE] },
    twitter: { card: "summary_large_image", title, description, images: [SHARE_IMAGE] },
  };
}
const SHARE_IMAGE = { url: "/share.jpg", width: 1200, height: 630, alt: "Private Network. Get paid to share on WhatsApp Status." };

/** For pages with nothing for a searcher, and for legal text that is still a draft. */
export const HIDDEN: Metadata["robots"] = { index: false, follow: true };
