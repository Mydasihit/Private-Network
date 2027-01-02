import type { Metadata } from "next";
import { PublicShell } from "@/components/shell";
import { PageHeading } from "@/components/ui";
import { HIDDEN } from "@/lib/site";

export const metadata: Metadata = { title: "Link not found", robots: HIDDEN };

export default function Page() {
  return <PublicShell><PageHeading title="This link does not work">Check that you copied all of it, or ask the person who shared it.</PageHeading></PublicShell>;
}
