const date = new Intl.DateTimeFormat("en-NG", { dateStyle: "medium", timeZone: "Africa/Lagos" });

export const formatDate = (value: string) => date.format(new Date(value));

const naira = new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN", currencyDisplay: "narrowSymbol" });

export const formatNaira = (value: number) => naira.format(value);
