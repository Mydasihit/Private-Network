import { redirect } from "next/navigation";
import { PageHeading } from "@/components/ui";
import { getSession } from "@/lib/session";

export default async function Page() {
  const session = await getSession();
  if (!session) redirect("/sign-in");
  if (session.profile.account_status === "active") redirect("/");
  return <PageHeading title="Your account is suspended">You cannot use Private Network at the moment. Contact support if you think this is a mistake.</PageHeading>;
}
