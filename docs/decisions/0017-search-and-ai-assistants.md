# 17. Search engines and AI assistants

Date: 2027-01-02. Status: built, waiting for Mark to approve it for the live site.

- **The main address is `SITE_URL`.** The old netlify.app address still works for links already shared, and its pages point search engines to the main one.
- **Two public pages**, one for people who share and one for businesses, because they search for different things.
- **Questions live once**, in `src/features/public/questions.ts`. The pages, the structured data and `llms.txt` all read it. Change a product rule and you must change the answer there.
- **Every crawler is allowed**, AI assistants included. Signed-in areas are closed.
- **Terms and Privacy are hidden from search while they are drafts.** When a lawyer has replaced them, remove `robots: HIDDEN` and add them to `sitemap.ts`.
- **Builds that are not the live site are hidden from search.**
- **Tracking links are not blocked in `robots.txt`**, so WhatsApp can preview them. They send `noindex`.
