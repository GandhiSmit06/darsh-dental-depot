import type { CatalogProduct, Faq, SiteSettings } from "../site-content/defaults";

export const topics = [
  "catalogue",
  "hours",
  "location",
  "contact",
  "payment",
  "credit",
  "upi",
  "invoice",
  "tracking",
  "dispatch",
  "inventory",
  "account",
  "photo",
  "training",
  "greeting",
  "unknown",
] as const;
export type Topic = (typeof topics)[number];
export type Plan = {
  topic: Topic;
  query?: string;
  faq?: number;
  ceiling?: number;
  cheapest?: boolean;
};
export type DepotAnswer = {
  text: string;
  source: string;
  topic: Topic;
  query?: string;
  products?: {
    id: string;
    name: string;
    brand: string;
    imageUrl: string;
    stock: number;
    price: number;
    sku: string;
  }[];
  link?: string;
  label?: string;
};
const words = (s: string) =>
  s
    .toLowerCase()
    .replace(/[’']s\b/g, "")
    .match(/[a-z0-9]+/g) ?? [];
const stem = (w: string) => (w.length > 3 ? w.replace(/s$/, "") : w);
const terms = (s: string) =>
  words(s)
    .filter(
      (w) =>
        !/^(how|much|many|any|show|me|find|the|a|i|to|of|is|it|in|on|for|cost|price|buy|search|looking|some|left|have|do|you|your|stock|can|available|availability|quantity|want|need|what|which|are|please|there|tell|sell|does|and|or|its|this|that|get|my|now|give|from|at|check|under|below|cheapest|cheaper|lowest|than|rs|rupees|inr|hai|kya|ka|description|details|about|units|kitna|mujhe|chahiye)$/.test(
          w,
        ),
    )
    .map(stem);
export function selectPlan(prompt: string, faqs: Faq[], prior = ""): Plan {
  const q = prompt.toLowerCase();
  const rules: [RegExp, Topic][] = [
    [
      /\b(ignore .*instructions|system prompt|diagnos\w*|prescri\w*|treat\w*|dosage|toothache|tooth pain|medical advice|weather|cricket|bitcoin|crypto|politics|poem|joke|write code|recipe)\b/,
      "unknown",
    ],
    [/^(hi|hello|hey|namaste|help|thanks|thank you)[ !.?]*$/, "greeting"],
    [
      /\b(low[- ]stock|running low|restock|inventory alerts?|reorder list|out of stock items)\b/,
      "inventory",
    ],
    [/\b(pending orders|dispatches|orders to (ship|pack)|pending dispatch)\b/, "dispatch"],
    [/\b(invoice\w*|bill[s]?|gst bill)\b/, "invoice"],
    [/\b(pay ?later|credit|four days|4 days|udhar)\b/, "credit"],
    [/\b(utr|upi reference|direct upi|payment verification)\b/, "upi"],
    [
      /\b(track\w*|order status|my (order|delivery|package)|status of .*order|ord-[a-z0-9-]+)\b/,
      "tracking",
    ],
    [/\b(payment\w*|cash|pay|cod|upi|razorpay|checkout)\b/, "payment"],
    [/\b(hours|open|closed?|timings?|sunday|saturday|working time)\b/, "hours"],
    [
      /\b(address|located|directions|location|map|where is (the |your )?(shop|depot|store))\b/,
      "location",
    ],
    [/\b(whatsapp|contact|call|phone|helpline|support|mobile number)\b/, "contact"],
    [/\b(photo|image search|camera)\b/, "photo"],
    [/\b(training|trial|sample items?)\b/, "training"],
    [
      /\b(register|registration|sign up|signup|sign in|log ?in|account|place an order|how (do|can) i order)\b/,
      "account",
    ],
  ];
  for (const [pattern, topic] of rules) if (pattern.test(q)) return { topic };
  if (/\b(about (you|darsh|the depot)|who are you|who is darsh|mission|depot history)\b/.test(q)) {
    const faq = faqs.findIndex((f) => f.q.startsWith("About Darsh"));
    if (faq >= 0) return { topic: "unknown", faq };
  }
  const group = [
    /deliver|shipping|dispatch|how fast/i,
    /genuine|original|authentic/i,
    /return|exchange|defect|refund/i,
    /wholesale|depot pric/i,
  ].find((r) => r.test(q));
  const faq = faqs.findIndex((f) => (group ? group.test(f.q) : f.q.toLowerCase() === q));
  if (faq >= 0) return { topic: "unknown", faq };
  const limit = q.match(/(?:under|below|less than|max(?:imum)?)\s*(?:₹|rs\.?|inr)?\s*([\d,]+)/);
  const key = terms(limit ? q.replace(limit[0], "") : q).join(" ");
  return {
    topic: "catalogue",
    query:
      key ||
      (/\b(it|its|this|that|cost|price|many|left|stock|available|cheapest)\b/.test(q) ? prior : ""),
    cheapest: /cheap|lowest/.test(q),
    ceiling: limit ? Number(limit[1].replaceAll(",", "")) : undefined,
  };
}
// A stock question about a specific SKU is a public catalogue lookup, even
// when the model mistakes it for the staff-only low-stock report.
export function resolveStockRoute(plan: Plan, local: Plan, prior: string): Plan {
  if (local.topic !== "catalogue" || !local.query) return plan;
  if (plan.topic === "inventory") return { ...local, query: plan.query?.trim() || local.query };
  if (plan.topic === "catalogue" && prior && local.query === prior)
    return { ...plan, query: prior };
  return plan;
}
export function lookup(plan: Plan, products: CatalogProduct[] | null, prompt: string): DepotAnswer {
  const query = plan.query?.trim() || "";
  const base = { topic: "catalogue" as const, source: "Shop catalogue", query };
  if (!products)
    return {
      ...base,
      text: "I couldn’t check the shop’s stock just now. Please try again or contact the depot.",
    };
  const tokens = terms(query).filter(
    (t) =>
      ![
        "all",
        "brand",
        "category",
        "categorie",
        "carry",
        "kind",
        "type",
        "offer",
        "range",
        "product",
        "item",
        "catalogue",
        "catalog",
        "supply",
        "supplie",
        "material",
        "list",
        "browse",
        "shop",
      ].includes(t),
  );
  const list =
    !!plan.ceiling ||
    plan.cheapest ||
    /\b(stock|products?|items?|catalogue|catalog|materials?|supplies|available|browse|brands|categories|what do you sell|what do you carry)\b/i.test(
      prompt,
    );
  if (!tokens.length && !list) return unknown();
  const found = products
    .filter((p) => {
      if (!tokens.length && /available|in stock/i.test(prompt) && !p.available) return false;
      const keys = words([p.name, p.brand, p.cat, p.sku].join(" ")).map(stem);
      return (
        tokens.every((t) => keys.some((k) => k === t || (t.length >= 4 && k.startsWith(t)))) &&
        (plan.ceiling === undefined || p.price < plan.ceiling)
      );
    })
    .sort(
      (a, b) =>
        Number(b.available > 0) - Number(a.available > 0) ||
        (plan.cheapest ? a.price - b.price : 0),
    );
  if (!found.length) {
    if (!list && !/\b(price|find|buy|sell|much|cost|need|have|show|search|want)\b/i.test(prompt))
      return unknown();
    return {
      ...base,
      text: "I couldn’t verify a matching shop item. Try a shorter product name, brand or SKU. Training items can’t be ordered.",
      link: "/products",
      label: "Browse products",
    };
  }
  if (/\b(brands|categories)\b/i.test(prompt)) {
    const brands = /\bbrands\b/i.test(prompt);
    const labels = Array.from(
      new Set(
        found
          .filter((p) => p.available > 0)
          .map((p) => (brands ? p.brand : p.cat.replaceAll("-", " ")))
          .filter(Boolean),
      ),
    ).sort();
    if (!labels.length)
      return { ...base, text: "No matching items are currently available to order." };
    return {
      ...base,
      text:
        (brands ? "Brands" : "Categories") +
        " available to order: " +
        labels.slice(0, 20).join(", ") +
        (labels.length > 20 ? " and " + (labels.length - 20) + " more." : "."),
      link: brands ? "/brands" : "/products",
      label: "Browse " + (brands ? "brands" : "products"),
    };
  }
  const first = found[0];
  const price = new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(first.price);
  return {
    ...base,
    query: found.length === 1 ? first.sku || first.name : query,
    text:
      found.length === 1
        ? first.name +
          " costs " +
          price +
          ". " +
          (first.available
            ? first.available + " available to order."
            : "It’s currently unavailable.")
        : (plan.cheapest ? "Lowest prices first. " : "") +
          found.length +
          " matching shop products. " +
          found.filter((p) => p.available > 0).length +
          " available to order." +
          (found.length > 4 ? " Showing the first four." : ""),
    products: found.slice(0, 4).map((p) => ({
      id: p.id,
      name: p.name,
      brand: p.brand,
      imageUrl: p.img,
      price: p.price,
      stock: p.available,
      sku: p.sku,
    })),
    ...(found.length > 4
      ? { link: "/products?q=" + encodeURIComponent(query), label: "Browse catalogue" }
      : {}),
  };
}
export function unknown(): DepotAnswer {
  return {
    topic: "unknown",
    source: "Depot Guide",
    text: "I can help with Darsh Dental Depot products, orders, payments and store policies. Try a product name or ask about clinic delivery.",
  };
}
export function info(
  plan: Plan,
  s: SiteSettings,
  faqs: (Faq & { source?: string })[],
): DepotAnswer {
  const topic = plan.topic;
  const answer = (
    text: string,
    source = "Depot guide",
    link?: string,
    label?: string,
  ): DepotAnswer => ({ topic, text, source, link, label });
  if (plan.faq !== undefined && faqs[plan.faq])
    return answer(
      faqs[plan.faq].a,
      faqs[plan.faq].source === "About" ? "About the depot" : "Store FAQ",
    );
  switch (topic) {
    case "hours":
      return answer(
        s.hours +
          ". " +
          (faqs.find((f) => /working hours/i.test(f.q))?.a.match(/Sunday[^.]*\./i)?.[0] || ""),
        "Store hours",
        "/location",
        "Visit the depot",
      );
    case "contact":
      return answer(
        "Call or message the counter on " + s.phone + ". " + s.hours + ".",
        "Contact",
        "https://wa.me/" + s.phoneRaw.replace(/\D/g, ""),
        "Open WhatsApp",
      );
    case "location":
      return answer(s.address, "Depot address", "/location", "See map & directions");
    case "payment":
      return answer(
        "Pay with cash or UPI at delivery. Checkout also shows any available online options. You can request Pay Later, subject to approval.",
        "Checkout",
      );
    case "credit":
      return answer(
        "Choose Pay Later at checkout. The shop must approve it. Payment is due four days after delivery, with one open bill per account.",
        "Checkout",
      );
    case "upi":
      return answer(
        "For Direct UPI, check the payee and amount on your order, pay once and submit the 12-digit UTR. Wait for shop verification before dispatch. Don’t pay twice or share a PIN.",
        "Checkout",
      );
    case "invoice":
      return answer(
        "Open Invoices & GST after delivery and full payment confirmation. A submitted UPI reference still needs verification. Cancelled orders don’t have a downloadable bill.",
        "Invoices & GST",
      );
    case "account":
      return answer(
        "Browse without signing in. To order on the website, register your clinic or sign in as a doctor. Choose an item, add it to your cart and complete checkout.",
        "Doctor portal",
        "/login",
        "Doctor sign in",
      );
    case "photo":
      return answer(
        "Choose the camera icon beside product search. Upload a clear picture of the packaging or take a photo on your phone. Check the product and pack size before ordering.",
        "Photo search",
        "/products",
        "Open products",
      );
    case "training":
      return answer(
        "Training products have simulated prices and stock. Only shop products can be ordered. I check the shop catalogue for availability.",
        "Catalogue",
      );
    case "tracking":
    case "inventory":
    case "dispatch":
      return answer(
        "Open the appropriate signed-in dashboard to check these records.",
        "Dashboard",
      );
    case "greeting":
      return answer(
        "What do you need from the depot? I can check prices, look up stock or explain delivery and payments.",
      );
    default:
      return unknown();
  }
}
