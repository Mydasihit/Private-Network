const date = new Intl.DateTimeFormat("en-NG", { dateStyle: "medium", timeZone: "Africa/Lagos" });

export const formatDate = (value: string) => date.format(new Date(value));

const naira = new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN", currencyDisplay: "narrowSymbol" });

// Whole amounts drop the kobo, so ₦18,500 stays easy to read on a small screen.
const wholeNaira = new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN", currencyDisplay: "narrowSymbol", minimumFractionDigits: 0, maximumFractionDigits: 0 });

export const formatNaira = (value: number) => (Number.isInteger(value) ? wholeNaira : naira).format(value);

const time = new Intl.DateTimeFormat("en-NG", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Africa/Lagos" });

export const formatTime = (value: string | number) => time.format(new Date(value));

/** Naira as typed, or null when it is not an amount. */
export const parseNaira = (value: FormDataEntryValue | null) => {
  const text = String(value ?? "").replace(/[₦,\s]/g, "");
  return /^\d{1,11}(\.\d{1,2})?$/.test(text) ? Number(text) : null;
};
