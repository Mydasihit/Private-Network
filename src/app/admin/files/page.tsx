import type { Metadata } from "next";
import { Form } from "@/components/form";
import { PageHeading } from "@/components/ui";
import { deleteOldFiles } from "@/features/admin/actions";
import { staffPage } from "@/lib/session";

export const metadata: Metadata = { title: "Old files" };

export default async function Page() {
  const [, [files, days]] = await staffPage("files.delete", (supabase) => Promise.all([
    supabase.rpc("expired_files"),
    supabase.from("platform_settings").select("value").eq("key", "evidence_retention_days").single(),
  ]));
  if (files.error) throw new Error("Could not load old files", { cause: files.error });
  const count = files.data.length;
  return (
    <div className="space-y-6">
      <PageHeading title="Old files" back={{ href: "/admin", label: "dashboard" }}>
        Screenshots can show other people&apos;s names, so we delete them {String(days.data?.value)} days after a campaign ends. Open disputes keep theirs. Uploads nobody used go after two days.
      </PageHeading>
      {count === 0 ? <p>Nothing to delete.</p> : (
        <>
          <p><strong>{count === 200 ? "At least 200" : count}</strong> {count === 1 ? "file is" : "files are"} past the keeping time. Review records stay. You cannot undo this.</p>
          <Form action={deleteOldFiles} submit={`Delete ${count} ${count === 1 ? "file" : "files"}`} kind="danger" />
        </>
      )}
    </div>
  );
}
