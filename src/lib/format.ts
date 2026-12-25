const date = new Intl.DateTimeFormat("en-NG", { dateStyle: "medium", timeZone: "Africa/Lagos" });

export const formatDate = (value: string) => date.format(new Date(value));
