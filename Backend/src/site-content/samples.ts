import type { CatalogProduct } from "./defaults";
import { rows } from "./samples.generated";

const descriptions: Record<string, string> = {
  restorative:
    "A restorative catalogue item. Compare the shade, delivery format and refill size when matching a clinic’s order.",
  endo: "Part of the endodontic file range. Length, taper and file size distinguish the variants in this category.",
  impression:
    "From the impression materials range. Compare the consistency, pack size and kit contents across listings.",
  cements:
    "A cement or liner product. Check the shade and presentation to distinguish kits from individual refills.",
  handpieces:
    "Part of the handpiece range. Compare model, head style and connector when selecting a variant.",
  orthodontics:
    "An orthodontic supply. Compare the model, size and assortment against the clinic’s requested variant.",
  diagnostics:
    "A diagnostic catalogue item. Compare model numbers and accessory options within the same brand.",
  implants: "An implant supply. The model and platform identify the requested component or set.",
  sterile:
    "Part of the sterilisation range. Compare dimensions, pack count and format when ordering supplies.",
  consumables: "A clinic consumable. Compare the size and number of pieces in each pack.",
  bonding:
    "From the bonding and etching range. Compare application format, quantity and refill options.",
  isolation:
    "An item in the matrices and isolation range. Check the size and assortment for individual pieces or kits.",
  obturation: "A root canal supply. Compare the size, format and quantity listed for this variant.",
  scaling:
    "From the scaling and hygiene range. Compare product versions and accessories for the requested model.",
  finishing:
    "A finishing or polishing supply. Compare the shape, grade and assortment between packs.",
  burs: "From the dental bur range. Shape, diameter and shank type distinguish similar catalogue items.",
  surgery:
    "From the surgical instrument range. Compare instrument style, dimensions and set contents.",
  equipment:
    "A clinic equipment listing. Compare model codes and included accessories across versions.",
  lab: "From the dental laboratory range. Compare the format and pack size with other laboratory supplies.",
};

export function samples() {
  if (process.env.DARSH_TRIAL_CATALOGUE === "off") return [];
  return rows.map(([cat, category, brand, model, path, seed, min, max], i) => {
    const price = min + (seed % Math.floor((max - min) / 5)) * 5;
    const available = seed % 13 === 0 ? 0 : 1 + (seed % 54);
    return {
      id: "trial-" + seed,
      sku: "TRY-" + seed,
      name: brand + " " + model,
      brand,
      cat,
      category,
      price,
      mrp: price,
      img: "https://r2dkmedia.dentalkart.com/media/catalog/product/" + path + "?w=256",
      rating: 0,
      reviews: 0,
      available,
      stock: available === 0 ? "out" : available <= 4 ? "low" : "in",
      featured: i < 6,
      sample: true,
      description: brand + " · " + model + ". " + descriptions[cat],
    } satisfies CatalogProduct & { sample: boolean; description: string; category: string };
  });
}
