export const shared = [
  "search",
  "compare",
  "support",
  "help",
  "requests",
  "orders",
  "contact",
  "unknown",
] as const;
const doctor = ["language", "cart", "reorder", "invoices", "khata", "request", "track", "wishlist"];
const owner = [
  "sales",
  "profit",
  "expenses",
  "cash",
  "bank",
  "purchases",
  "dues",
  "suppliers",
  "stock",
  "expiry",
  "restock",
  "bill",
  "purchase",
  "newProduct",
  "inventory",
  "books",
  "delivery",
  "simple",
  "customers",
];
export function actions(role: string) {
  return [...shared, ...(role === "doctor" ? doctor : role === "shop_owner" ? owner : [])];
}
export type Plan = {
  intent: string;
  lang: "en" | "hi" | "gu";
  period: string;
  items: { name: string; quantity: number }[];
  under: number;
  index: number;
  transcript: string;
};
// Speech recognition may detect any language. Only an explicit choice changes doctor replies.
const namedLanguage = {
  gu: /\bguj(?:a?rati|rati)?\b|ગુજરાતી|गुजराती/i,
  hi: /\bhindi\b|हिंदी|हिन्दी|હિન્દી|હિંદી/i,
  en: /\benglish\b|અંગ્રેજી|ઇંગ્લિશ|अंग्रेज़?ी|इंग्लिश/i,
};
export function doctorLanguage(
  transcript: string,
  requested: unknown,
  previous: unknown = "en",
): Plan["lang"] {
  const current = previous === "hi" || previous === "gu" ? previous : "en";
  if (
    (requested === "gu" || requested === "hi" || requested === "en") &&
    namedLanguage[requested].test(transcript)
  )
    return requested;
  return current;
}
export function validate(x: Partial<Plan>, role: string): Plan {
  if (!x || !actions(role).includes(x.intent || "")) throw Error("intent");
  const items = (Array.isArray(x.items) ? x.items : []).slice(0, 12).map((i) => {
    if (
      typeof i?.name !== "string" ||
      !i.name.trim() ||
      i.name.length > 100 ||
      !Number.isInteger(i.quantity) ||
      i.quantity < 1 ||
      i.quantity > 1000
    )
      throw Error("item");
    // A brand is not a quantity. Preserve explicit counts such as "3 boxes of 3M".
    const brandOnly =
      i.quantity === 3 &&
      /^3m\b/i.test(i.name.trim()) &&
      typeof x.transcript === "string" &&
      /\b3m\b/i.test(x.transcript) &&
      !/(?:\b(?:3|three)\b|ત્રણ|तीन|૩|३)/i.test(x.transcript.replace(/\b3m\b/gi, ""));
    return { name: i.name.trim(), quantity: brandOnly ? 1 : i.quantity };
  });
  return {
    intent: x.intent!,
    lang: x.lang === "gu" || x.lang === "hi" ? x.lang : "en",
    period: ["today", "yesterday", "month", "lastMonth", "nextMonth", "all"].includes(
      x.period || "",
    )
      ? x.period!
      : "unspecified",
    items,
    under: typeof x.under === "number" && Number.isFinite(x.under) && x.under > 0 ? x.under : 0,
    index: Number.isInteger(x.index) && x.index! > 0 && x.index! <= 12 ? x.index! : 0,
    transcript: typeof x.transcript === "string" ? x.transcript.trim().slice(0, 500) : "",
  };
}
