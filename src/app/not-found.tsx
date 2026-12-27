import { ButtonLink } from "@/components/ui";

export default function NotFound() {
  return (
    <main className="mx-auto max-w-xl px-4 py-16">
      <h1>We could not find that page</h1>
      <p className="mt-2 mb-6 text-muted">The link may be old, or you may not have access to it.</p>
      <ButtonLink href="/">Go to your home page</ButtonLink>
    </main>
  );
}
