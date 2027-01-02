import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { HIDDEN, SEARCHABLE, SITE, SITE_NAME } from "@/lib/site";
import "./globals.css";

// Inter, cut down to 31 KB: English, Nigerian languages, the naira sign and arrows, in every weight we use.
const inter = localFont({ src: "../fonts/inter-subset.woff2", variable: "--font-inter", weight: "400 800" });

export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  applicationName: SITE_NAME,
  title: { default: "Private Network", template: "%s | Private Network" },
  description: "Businesses reach people through someone they already know. You earn by sharing what fits.",
  ...(SEARCHABLE ? {} : { robots: HIDDEN }),
};
export const viewport: Viewport = { themeColor: "#f4ecf8" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en-NG" className={`${inter.variable} antialiased`}>
      <body className="min-h-dvh">
        {/* Set in next.config.ts for every hosted copy that is not production. */}
        {process.env.TEST_COPY && (
          <p className="bg-ink px-4 py-2 text-center text-sm font-medium text-white">Test version. No real money.</p>
        )}
        {children}
      </body>
    </html>
  );
}
