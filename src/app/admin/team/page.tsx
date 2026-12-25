import type { Metadata } from "next";
import { Form, SelectField, TextField } from "@/components/form";
import { PageHeading } from "@/components/ui";
import { addStaff, removeStaff } from "@/features/admin/actions";
import { STAFF_ROLES } from "@/lib/options";
import { requireStaff } from "@/lib/session";

export const metadata: Metadata = { title: "Team" };

export default async function Page() {
  const { supabase } = await requireStaff("roles.manage");
  const { data, error } = await supabase.rpc("list_staff");
  if (error) throw new Error("Could not load the team", { cause: error });
  return (
    <>
      <PageHeading title="Team" back={{ href: "/admin", label: "reviews" }}>Give people only the access their work needs.</PageHeading>
      <ul className="mb-10 divide-y divide-line border-y border-line">
        {data.map((person) => (
          <li key={person.user_id + person.role} className="flex flex-wrap items-center justify-between gap-3 py-3">
            <span>
              <span className="block font-bold">{person.full_name}</span>
              <span className="break-all text-muted">{person.email}, {STAFF_ROLES[person.role as keyof typeof STAFF_ROLES]}</span>
            </span>
            <Form action={removeStaff.bind(null, { email: person.email, role: person.role })} submit="Remove" kind="secondary" />
          </li>
        ))}
      </ul>
      <h2 className="mb-4">Add someone</h2>
      <Form action={addStaff} submit="Give access">
        <TextField name="email" label="Email" hint="They need an account first." type="email" inputMode="email" />
        <SelectField name="role" label="Role" options={Object.entries(STAFF_ROLES).map(([value, label]) => ({ value, label }))} />
      </Form>
    </>
  );
}
