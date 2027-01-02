import type { NextConfig } from "next";

// Read once, at build time, from whichever host builds the app. A new address is picked up on the next deployment.
const { NETLIFY, CONTEXT, URL: netlifyUrl, VERCEL_ENV, VERCEL_PROJECT_PRODUCTION_URL } = process.env;
const live = NETLIFY ? CONTEXT === "production" : VERCEL_ENV === "production";
const address = NETLIFY ? netlifyUrl : VERCEL_PROJECT_PRODUCTION_URL && `https://${VERCEL_PROJECT_PRODUCTION_URL}`;

const nextConfig: NextConfig = {
  env: {
    // The address in tracking links. Empty means: use the address of the current request.
    SITE_URL: (live && address) || "",
    TEST_COPY: (NETLIFY || VERCEL_ENV) && !live ? "yes" : "",
  },
  poweredByHeader: false,
  async headers() {
    return [
      { source: "/:path*", headers: [
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "X-Frame-Options", value: "DENY" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      ] },
      { source: "/story/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" }] },
    ];
  },
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
