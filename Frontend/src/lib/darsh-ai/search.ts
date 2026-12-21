type Item = {
  name: string;
  sku?: string;
  brand?: string;
  category?: string;
  sample?: boolean;
  stock: number;
};
const terms: Record<string, string> = {
  એલ્જિનેટ: "alginate",
  અલ્જિનેટ: "alginate",
  एल्जिनेट: "alginate",
  अल्जिनेट: "alginate",
  एल्जीनेट: "alginate",
  એલજીનેટ: "alginate",
  ग्लव्स: "gloves",
  दस्ताने: "gloves",
  ग्लव: "gloves",
  ગ્લોવ્ઝ: "gloves",
  ગ્લોવ્સ: "gloves",
  મોજાં: "gloves",
  કમ્પોઝિટ: "composite",
  કોમ્પોઝિટ: "composite",
  कंपोजिट: "composite",
  कम्पोजिट: "composite",
  कंपोज़िट: "composite",
  સીમેન્ટ: "cement",
  સિમેન્ટ: "cement",
  सीमेंट: "cement",
  સિરિન્જ: "syringe",
  सिरिंज: "syringe",
  પાવડર: "powder",
  पाउडर: "powder",
  માસ્ક: "mask",
  मास्क: "mask",
  ફાઇલ: "file",
  फाइल: "file",
  बर्स: "bur",
  બર્સ: "bur",
  इम्प्रेशन: "impression",
  ઇમ્પ્રેશન: "impression",
  ઝેરમેક: "zhermack",
  जर्मैक: "zhermack",
  शेड: "shade",
  શેડ: "shade",
  zermack: "zhermack",
  zhermac: "zhermack",
  zeromack: "zhermack",
  tropicalgin: "tropicalgin",
  tropicalgine: "tropicalgin",
  filtech: "filtek",
  filtec: "filtek",
  glove: "gloves",
  alginet: "alginate",
  algenate: "alginate",
  alginat: "alginate",
  gic: "glass ionomer",
  burs: "bur",
  files: "file",
  masks: "mask",
  composites: "composite",
  syringes: "syringe",
  handpieces: "handpiece",
  endo: "endodontic",
  rcfill: "root canal",
};
const skip = new Set(
  "i me need please get find show give want looking for some the add to my cart of boxes box packets packet packs pack pieces pcs one two three four five six seven eight nine ten મને પેકેટ ડબ્બા બોક્સ મારે એક ચાર પાંચ જોઈએ છે આપો બતાવો બે ત્રણ एक दो तीन मुझे पैकेट डिब्बे बॉक्स चाहिए दिखाओ का के में जोड़ो और અને and".split(
    " ",
  ),
);
export function normalize(q: string) {
  return q
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[०-९૦-૯]/g, (c) => String((c.charCodeAt(0) % 128) - 102))
    .replace(/\b(?:three|3)\s*em\b/g, "3m")
    .replace(/\bthree m\b/g, "3m")
    .replace(/\ba\s+two\b/g, "a2")
    .replace(/\b([abcd])\s+([1-4])\b/g, "$1$2")
    .replace(
      /\b(?:ceramic|sir mac|zer mac)\s+(?=tropical\s*(?:region|gin)|tropicalgin)/g,
      "zhermack ",
    )
    .replace(/\btropical\s*(?:region|gin|jin)\b/g, "tropicalgin")
    .replace(/[^\p{L}\p{M}\d]+/gu, " ")
    .trim()
    .split(/\s+/)
    .map((t) => (Object.hasOwn(terms, t) ? terms[t] : t))
    .join(" ");
}
function sound(s: string) {
  return s
    .replace(/ph/g, "f")
    .replace(/ck/g, "k")
    .replace(/[szc]/g, "s")
    .replace(/[aeiouhy]/g, "")
    .replace(/(.)\1+/g, "$1");
}
function near(a: string, b: string) {
  if (a.length < 4 || b.length < 4 || Math.abs(a.length - b.length) > 2 || /\d/.test(a + b))
    return 0;
  const key = sound(a);
  if (key.length >= 3 && key === sound(b)) return 0.76;
  const max = a.length >= 7 ? 2 : 1;
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++)
      next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + Number(a[i - 1] !== b[j - 1]));
    if (Math.min(...next) > max) return 0;
    row = next;
  }
  return row[b.length] <= max ? 0.72 : 0;
}
export function catalogue<T extends Item>(items: T[]) {
  const words = new Set<string>();
  const rows = items.map((p) => {
    const name = normalize(p.name),
      sku = normalize(p.sku || ""),
      text = [name, normalize(p.brand || ""), normalize(p.category || ""), sku].join(" ");
    const tokens = Array.from(new Set(text.split(" ").filter(Boolean)));
    tokens.forEach((t) => words.add(t));
    return { p, name, sku, text, tokens };
  });
  const cache = new Map<string, Map<string, number>>();
  function options(q: string) {
    let opts = cache.get(q);
    if (!opts) {
      opts = new Map();
      for (const w of words) {
        const n = w === q ? 1 : q.length >= 3 && w.startsWith(q) ? 0.9 : near(q, w);
        if (n) opts.set(w, n);
      }
      if (cache.size >= 96) cache.clear();
      cache.set(q, opts);
    }
    return opts;
  }
  return (input: string) => {
    const raw = normalize(input.slice(0, 240));
    if (!raw) return items.slice();
    const parts = raw
      .split(" ")
      .filter((x) => !skip.has(x))
      .slice(0, 14);
    const lookup = parts.map(options);
    const hits: { p: T; score: number }[] = [];
    for (const { p, name, sku, text, tokens } of rows) {
      const exact = sku === raw || name === raw;
      let score = 0,
        missing = 0,
        variant = false;
      for (let i = 0; i < parts.length; i++) {
        let best = 0;
        for (const t of tokens) best = Math.max(best, lookup[i].get(t) || 0);
        if (!best) {
          missing++;
          if (/\d/.test(parts[i])) variant = true;
        }
        score += best;
      }
      const literal = text.includes(raw) && (!variant || raw.length < 3);
      if (
        !literal &&
        !exact &&
        (!parts.length ||
          variant ||
          missing > Math.floor(parts.length * 0.34) ||
          score < parts.length * 0.6)
      )
        continue;
      hits.push({
        p,
        score:
          score +
          (exact ? 30 : literal ? 6 : 0) +
          (name.includes(raw) ? 2 : 0) +
          (p.sample ? 0 : 1) +
          (p.stock > 0 ? 0.15 : 0),
      });
    }
    return hits.sort((a, b) => b.score - a.score).map((r) => r.p);
  };
}
