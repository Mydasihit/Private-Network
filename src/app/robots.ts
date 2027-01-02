import type { MetadataRoute } from "next";
import { SEARCHABLE, SITE } from "@/lib/site";

/**
 * Every crawler, AI assistants included, may read the public pages. The signed-in areas have nothing for them.
 * Tracking links (/l/) are left open on purpose: WhatsApp has to follow one to draw its preview. They send "noindex".
 */
export default function robots(): MetadataRoute.Robots {
  if (!SEARCHABLE) return { rules: { userAgent: "*", disallow: "/" } };
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/admin", "/publisher", "/advertiser", "/notifications", "/start", "/suspended"] },
    sitemap: `${SITE}/sitemap.xml`,
  };
}
