import type { MetadataRoute } from "next";
import { SITE } from "@/lib/site";

/** Change a page's date when its words change. Terms and Privacy join once they are final. */
export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: SITE, lastModified: "2027-01-02" },
    { url: `${SITE}/get-paid-to-share`, lastModified: "2027-01-02" },
    { url: `${SITE}/whatsapp-status-advertising`, lastModified: "2027-01-02" },
  ];
}
