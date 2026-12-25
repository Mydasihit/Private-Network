import type { Metadata } from "next";
import { Form, SelectField, TextField } from "@/components/form";
import { Notice, PageHeading } from "@/components/ui";
import { removeSocial, saveSocial } from "@/features/publisher/actions";
import { PLATFORMS, type Platform } from "@/lib/options";
import { requirePublisher } from "@/lib/session";

export const metadata: Metadata = { title: "Social accounts" };

export default async function Page({ searchParams }: PageProps<"/publisher/social">) {
  const [{ supabase, publisher }, { saved }] = await Promise.all([requirePublisher(), searchParams]);
  const { data, error } = await supabase.from("social_accounts").select("*").eq("publisher_id", publisher.id).order("platform");
  if (error) throw new Error("Could not load your accounts", { cause: error });
  return (
    <>
      <PageHeading title="Social accounts" back={{ href: "/publisher", label: "profile" }}>
        We never ask for your password, and nothing is posted for you.
      </PageHeading>
      {saved && <div className="mb-6"><Notice tone="good">Saved.</Notice></div>}
      {data.length > 0 && (
        <ul className="mb-8 divide-y divide-line border-y border-line">
          {data.map((account) => (
            <li key={account.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <span>
                <span className="block font-bold">{PLATFORMS[account.platform as Platform]}</span>
                <span className="text-muted">{account.platform === "whatsapp" ? account.username : `@${account.username}`}</span>
              </span>
              <Form action={removeSocial.bind(null, account.platform)} submit="Remove" kind="secondary" />
            </li>
          ))}
        </ul>
      )}
      <h2 className="mb-4">{data.length ? "Add or change an account" : "Add an account"}</h2>
      <Form action={saveSocial} submit="Save account">
        <SelectField name="platform" label="Platform" initial={data.length ? "" : "whatsapp"}
          options={Object.entries(PLATFORMS).map(([value, label]) => ({ value, label }))} />
        <TextField name="username" label="Username or WhatsApp number" />
      </Form>
    </>
  );
}
