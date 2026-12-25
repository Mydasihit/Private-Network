import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque } from "next/font/google";
import "./globals.css";

// One small display font. Body text uses the phone's own font, which costs no data.
const bricolage = Bricolage_Grotesque({ variable: "--font-bricolage", subsets: ["latin"], weight: "700" });

export const metadata: Metadata = {
  title: { default: "Private Network", template: "%s | Private Network" },
  description: "Businesses reach people through someone they already know. You earn by sharing what fits.",
};
export const viewport: Viewport = { themeColor: "#1a2466" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en-NG" className={`${bricolage.variable} antialiased`}>
      <body className="min-h-dvh">{children}</body>
    </html>
  );
}
