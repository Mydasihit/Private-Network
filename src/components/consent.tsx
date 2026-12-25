import { CheckField } from "@/components/form";
import type { requireSession } from "@/lib/session";

/** Records the exact versions the person was shown. */
export async function Consent({ supabase }: Pick<Awaited<ReturnType<typeof requireSession>>, "supabase">) {
  const { data, error } = await supabase
    .from("platform_settings").select("key, value").in("key", ["terms_version", "privacy_version"]);
  if (error) throw new Error("Could not load the terms", { cause: error });
  const versions = Object.fromEntries(data.map((s) => [s.key, String(s.value)]));
  const link = "font-semibold text-indigo underline";
  return (
    <>
      <input type="hidden" name="terms_version" value={versions.terms_version} />
      <input type="hidden" name="privacy_version" value={versions.privacy_version} />
      <CheckField name="consent">
        I accept the <a href="/terms" target="_blank" className={link}>terms</a> and{" "}
        <a href="/privacy" target="_blank" className={link}>privacy notice</a>.
      </CheckField>
    </>
  );
}
