// Keep matching deterministic. Never use a supplier's listed price or tax rate.
const normalize = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
// Use a complete, unique tariff description for other goods. A single
// brand word, generic "other" entry or ambiguous result is not a match.
export function matchDirectory(name: string, codes: Map<string, string>) {
  const text = " " + normalize(name) + " ";
  let match;
  for (const [code, label] of codes) {
    if (!/^(?:30|33|34|40|90|96)/.test(code) || label.length > 70) continue;
    const term = normalize(label);
    if (
      term.length < 9 ||
      !term.includes(" ") ||
      /^(other|parts|of |for |in |with |containing )/.test(term)
    )
      continue;
    if (text.includes(" " + term + " ")) {
      if (match) return;
      match = { code, label };
    }
  }
  return match;
}
const families: [RegExp, string, string][] = [
  [
    /\b(dental cement|glass ionomer|gic cement|luting cement|dental filling material|composite resin|restorative composite|flowable composite|filtek|tetric n ceram)\b/,
    "30064000",
    "Dental cements and fillings",
  ],
  [
    /\b(dental wax|impression compound|alginate impression|tropicalgin|hydrogum|dental alginate)\b/,
    "34070090",
    "Dental wax and impression materials",
  ],
  [/\bdental floss\b/, "33062000", "Dental floss"],
  [/\btoothpaste\b/, "33061020", "Dentifrice in paste form"],
  [/\btoothbrush(es)?\b/, "96032100", "Toothbrushes"],
  [/\b(artificial teeth|acrylic teeth)\b/, "90212100", "Artificial teeth"],
  [/\bdental drill engine\b/, "90184100", "Dental drill engines"],
];
export function hsnFamily(name: string, codes?: Map<string, string>) {
  const normalized = normalize(name);
  if (
    /\b(stand|holder|case|dispenser|gun|accessories|empty|mixing|spatula|carrier|tray|brush head|electric|kit|applicator|tips?|instrument|forceps|remover|box only|warmer|machine|pluggers?|polishing|polisher|cutter|knife|burs?)\b/.test(
      normalized,
    )
  )
    return;
  const candidates = families.filter(([pattern]) => pattern.test(normalized));
  if (!candidates.length && codes) return matchDirectory(name, codes);
  if (candidates.length === 1) return { code: candidates[0][1], label: candidates[0][2] };
}

const generic =
  /^(?:3m|espe|dental|universal|composite|resin|material|restorative|nano|hybrid|nanohybrid|impression|the|for|by|of|and|refill|syringes?|pcs|pack|powder|gm|ml|g|kg|\d+(?:g|gm|ml|kg|pcs)|a[1-4]|b[1-4]|c[1-4]|d[1-4])$/;
function keywords(name: string) {
  return [
    ...new Set(
      normalize(name)
        .split(" ")
        .filter((w) => w.length > 1 && !generic.test(w)),
    ),
  ];
}
export function searchTerms(name: string) {
  const words = keywords(name);
  const model = words.findIndex((w) => /\d/.test(w));
  if (model > 0) return words.slice(model - 1, model + 1).join(" ");
  return words.slice(0, 2).join(" ") || normalize(name).split(" ").slice(0, 3).join(" ");
}
export type CatalogPhoto = { title: string; src: string; url: string; exact: boolean };
export type ProductHint = {
  hsn?: { code: string; label: string; online: boolean };
  photos: CatalogPhoto[];
  photoOffline: boolean;
};
export function matchPhotos(name: string, rows: unknown): CatalogPhoto[] {
  if (!Array.isArray(rows)) return [];
  const terms = keywords(name);
  const models = terms.filter((w) => /\d/.test(w));
  const candidates: CatalogPhoto[] = [];
  for (const row of rows.slice(0, 8)) {
    if (
      typeof row?.name !== "string" ||
      typeof row?.permalink !== "string" ||
      !row.permalink.startsWith("https://dentalstall.com/product/")
    )
      continue;
    const title = row.name
      .replace(/&amp;/g, "&")
      .replace(/&#8211;/g, "–")
      .slice(0, 150);
    const words = keywords(title);
    if (models.some((w) => !words.includes(w))) continue;
    const common = terms.filter((w) => words.includes(w));
    if (!common.length || common.length < Math.ceil(terms.length / 2)) continue;
    const qualifiers = (s: string) =>
      normalize(s)
        .split(" ")
        .filter((w) =>
          /^(xt|plus|flow|flowable|bulk|kit|refill|capsules?|[abcd][1-4]|\d+(g|gm|ml|kg|pcs))$/.test(
            w,
          ),
        );
    const exact =
      common.length === terms.length &&
      (terms.length >= 2 || terms[0].length >= 7) &&
      qualifiers(title).every((w) => qualifiers(name).includes(w)) &&
      qualifiers(name).every((w) => qualifiers(title).includes(w)) &&
      !words.some((w) => /\d/.test(w) && !terms.includes(w));
    const src = row.images?.[0]?.src;
    if (
      typeof src !== "string" ||
      !/^https:\/\/dentalstall\.com\/wp-content\/uploads\/[\w%./+-]+\.(?:png|jpe?g|webp)$/i.test(
        src,
      )
    )
      continue;
    if (!candidates.some((c) => c.src === src))
      candidates.push({ title, src, url: row.permalink, exact });
  }
  return candidates.sort((a, b) => Number(b.exact) - Number(a.exact)).slice(0, 3);
}
