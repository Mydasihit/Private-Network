/** Turns the ways Nigerians write a number into +234..., or returns null. */
export function normalisePhone(input: string): string | null {
  const digits = input.replace(/[\s().-]/g, "");
  if (/^0[789]\d{9}$/.test(digits)) return `+234${digits.slice(1)}`;
  if (/^\+?2340?[789]\d{9}$/.test(digits)) return `+234${digits.slice(-10)}`;
  if (/^\+(?!234)\d{10,15}$/.test(digits)) return digits;
  return null;
}
