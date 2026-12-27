import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { Form, TextArea } from "@/components/form";
import { Avatar, Facts, Notice, PageHeading, StatusBadge } from "@/components/ui";
import { decide, setSuspended } from "@/features/admin/actions";
import { formatDate } from "@/lib/format";
import { PLATFORMS, type Platform } from "@/lib/options";
import { staffPage } from "@/lib/session";
import type { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Review" };
type Supabase = Awaited<ReturnType<typeof createClient>>;
type Subject = { name: string; photo?: string | null; status: string; suspended: boolean; facts: [string, ReactNode][]; target: { kind: "user" | "organization"; id: string } };

async function loadPublisher(supabase: Supabase, userId: string): Promise<Subject | null> {
  const { data } = await supabase
    .from("publishers")
    .select("verification_status, profiles(*), publisher_biodata(*), social_accounts(*), audience_profiles(*, audience_segments(*))")
    .eq("user_id", userId).is("audience_profiles.effective_to", null).maybeSingle();
  if (!data) return null;
  const { profiles: profile, publisher_biodata: bio } = data;
  const audience = data.audience_profiles[0];
  const segments = (type: string) =>
    audience?.audience_segments.filter((s) => s.segment_type === type).map((s) => s.segment_value).join(", ");
  return {
    name: profile.full_name ?? "No name", photo: profile.avatar_path, status: data.verification_status,
    suspended: profile.account_status !== "active", target: { kind: "user", id: userId },
    facts: [
      ["Phone", profile.phone],
      ["Date of birth", bio?.date_of_birth && formatDate(bio.date_of_birth)],
      ["Lives in", [bio?.area, bio?.city, bio?.state].filter(Boolean).join(", ")],
      ["Occupation", bio?.occupation],
      ["School or workplace", bio?.institution],
      ["Social accounts", data.social_accounts.map((s) => `${PLATFORMS[s.platform as Platform]}: ${s.username}`).join(", ")],
      ["Audience size (their estimate)", audience?.estimated_audience_size?.toLocaleString("en-NG")],
      ["Usual Status views (their estimate)", audience?.typical_status_views?.toLocaleString("en-NG")],
      ["Audience lives in", segments("location")],
      ["Audience ages", segments("age_range")],
      ["Audience interests", segments("interest")],
      ["Knows them through", segments("community")],
    ],
  };
}

async function loadBusiness(supabase: Supabase, organizationId: string): Promise<Subject | null> {
  const { data } = await supabase
    .from("organizations").select("*, advertisers(*), organization_members(membership_role, profiles(full_name))")
    .eq("id", organizationId).maybeSingle();
  if (!data) return null;
  const site = data.advertisers?.website_url;
  return {
    name: data.name, status: data.verification_status, suspended: data.organization_status !== "active",
    target: { kind: "organization", id: data.id },
    facts: [
      ["Industry", data.advertisers?.industry],
      ["Location", [data.city, data.state].filter(Boolean).join(", ")],
      ["Website", site && <a href={site} target="_blank" rel="noopener noreferrer nofollow" className="text-plum underline">{site}</a>],
      ["CAC registration number", data.registration_number],
      ["Owner", data.organization_members.find((m) => m.membership_role === "owner")?.profiles?.full_name],
    ],
  };
}

export default async function Page({ params }: PageProps<"/admin/cases/[id]">) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [{ permissions }, found] = await staffPage(undefined, async (supabase) => {
    const { data: item } = await supabase.from("verification_cases").select("*").eq("id", id).maybeSingle();
    if (!item) return null;
    const subject = item.organization_id
      ? await loadBusiness(supabase, item.organization_id)
      : item.user_id ? await loadPublisher(supabase, item.user_id) : null;
    return subject && { item, subject };
  });
  if (!found) notFound();
  const { item, subject } = found;

  const open = item.case_status !== "resolved" && item.case_status !== "closed";
  const canDecide = permissions.includes(item.verification_type === "publisher" ? "publishers.verify" : "advertisers.verify");
  return (
    <div className="space-y-8">
      <div>
        <PageHeading title={subject.name} back={{ href: "/admin/reviews", label: "reviews" }} />
        {subject.photo && <Avatar name={subject.name} photo={subject.photo} className="mb-4 size-24 text-3xl" />}
        <StatusBadge status={subject.suspended ? "suspended" : subject.status} />
      </div>
      {!open && (
        <Notice tone={item.decision === "approved" ? "good" : "bad"} title={`This request was ${item.decision}${item.resolved_at ? ` on ${formatDate(item.resolved_at)}` : ""}`}>
          {item.decision_reason}
        </Notice>
      )}
      <Facts items={subject.facts} />
      {open && canDecide && (
        <section className="grid gap-8 sm:grid-cols-2">
          <div>
            <h2 className="mb-3">Approve</h2>
            <Form action={decide.bind(null, id, true)} submit="Approve" />
          </div>
          <div>
            <h2 className="mb-3">Reject</h2>
            <Form action={decide.bind(null, id, false)} submit="Reject" kind="danger">
              <TextArea name="reason" label="Reason" hint="They will see this." maxLength={500} />
            </Form>
          </div>
        </section>
      )}
      {permissions.includes("accounts.suspend") && (
        <section className="border-t border-line pt-6">
          <h2 className="mb-3">{subject.suspended ? "Reactivate" : "Suspend"}</h2>
          <Form action={setSuspended.bind(null, { caseId: id, ...subject.target, suspend: !subject.suspended })}
            submit={subject.suspended ? "Reactivate" : "Suspend"} kind={subject.suspended ? "secondary" : "danger"}>
            <TextArea name="status_reason" label="Reason" hint="Kept on record. Only staff see this." maxLength={500} />
          </Form>
        </section>
      )}
    </div>
  );
}
