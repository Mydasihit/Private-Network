// Suggested choices for forms. Interests and audience interests share one list so
// that matching in phase 4 compares like with like.
const same = (list: string[]) => list.map((v) => ({ value: v, label: v }));

export const STATES = [
  "Abia", "Adamawa", "Akwa Ibom", "Anambra", "Bauchi", "Bayelsa", "Benue", "Borno", "Cross River", "Delta",
  "Ebonyi", "Edo", "Ekiti", "Enugu", "FCT (Abuja)", "Gombe", "Imo", "Jigawa", "Kaduna", "Kano", "Katsina",
  "Kebbi", "Kogi", "Kwara", "Lagos", "Nasarawa", "Niger", "Ogun", "Ondo", "Osun", "Oyo", "Plateau", "Rivers",
  "Sokoto", "Taraba", "Yobe", "Zamfara",
];
export const INTERESTS = [
  "Fashion", "Beauty", "Food", "Health and fitness", "Business", "Technology", "Education", "Parenting",
  "Football", "Music", "Films and TV", "Faith", "Travel", "Cars", "Property", "Farming",
];
export const AGE_RANGES = ["Under 18", "18-24", "25-34", "35-44", "45-54", "55 and over"];
export const COMMUNITIES = [
  "Family", "Friends", "Students", "Coworkers", "Customers", "Faith group", "Neighbours", "Traders", "Professionals",
];
export const LANGUAGES = ["English", "Pidgin", "Yoruba", "Igbo", "Hausa", "Efik", "Edo", "Tiv", "Fulfulde"];
export const INDUSTRIES = [
  "Food and drink", "Fashion", "Beauty", "Health", "Education", "Technology", "Finance", "Property", "Retail",
  "Transport", "Entertainment", "Farming", "Professional services", "Other",
];
export const EMPLOYMENT = same(["Employed", "Self-employed", "Student", "Looking for work", "Other"]);
export const GENDERS = same(["Woman", "Man", "Another", "Prefer not to say"]);
export const PLATFORMS = {
  whatsapp: "WhatsApp", instagram: "Instagram", facebook: "Facebook", tiktok: "TikTok", x: "X",
} as const;
export type Platform = keyof typeof PLATFORMS;
export const STAFF_ROLES = {
  administrator: "Administrator", operations: "Operations", finance: "Finance", moderator: "Moderator",
  campaign_manager: "Campaign manager",
} as const;
export const MISSING_LABELS: Record<string, string> = {
  name: "your name", phone: "phone number", date_of_birth: "date of birth", location: "where you live",
  occupation: "occupation", interests: "interests", social_account: "a social account",
  audience_size: "audience size", audience_segments: "who your audience is",
};
export const stateOptions = same(STATES);
export const industryOptions = same(INDUSTRIES);
export const OBJECTIVES = {
  awareness: "More people know about it", visits: "Visits to a web page", enquiries: "Messages and enquiries", sales: "Sales",
} as const;

/** Banks that hold most personal accounts. A live provider will supply the full list with codes. */
export const BANKS = [
  "Access Bank", "Ecobank", "FCMB", "Fidelity Bank", "First Bank", "GTBank", "Jaiz Bank", "Keystone Bank", "Kuda", "Moniepoint", "OPay",
  "PalmPay", "Polaris Bank", "Providus Bank", "Stanbic IBTC", "Sterling Bank", "UBA", "Union Bank", "Unity Bank", "Wema Bank", "Zenith Bank",
];
