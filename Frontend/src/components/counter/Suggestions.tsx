import { useState } from "react";
import { doctorApi, type ProductResponse } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { toast } from "sonner";
export function similar(term: string, index: string[]) {
  const word = term.trim().toLowerCase();
  if (word.length < 4 || word.length > 32 || word.includes(" ")) return "";
  function close(t: string) {
    if (Math.abs(t.length - word.length) > 1) return false;
    let pos = 0;
    while (pos < t.length && t[pos] === word[pos]) pos++;
    if (t.length === word.length)
      return (
        t.slice(pos + 1) === word.slice(pos + 1) ||
        (t[pos] === word[pos + 1] &&
          t[pos + 1] === word[pos] &&
          t.slice(pos + 2) === word.slice(pos + 2))
      );
    return (
      t.slice(pos + Number(t.length > word.length)) ===
      word.slice(pos + Number(word.length > t.length))
    );
  }
  for (const line of index) {
    const hit = line.split(/\s+/).find(close);
    if (hit) return hit;
  }
  return "";
}
export function Suggestions({
  goods,
  select,
}: {
  goods: ProductResponse[];
  select: (s: string) => void;
}) {
  const { user } = useAuth();
  const [recent, set] = useState<string[]>([]),
    [suggest, rank] = useState<string[]>(),
    [busy, wait] = useState(false);
  async function load() {
    try {
      set(JSON.parse(localStorage.getItem("recent." + user?._id) || "[]"));
    } catch {
      set([]);
    }
    if (suggest || busy) return;
    wait(true);
    try {
      const { data } = await doctorApi.getOrderHistory();
      const rows = data
        .filter((o) => o.status === "delivered")
        .map((o) =>
          Array.from(
            new Set((o.items || []).map((i) => i.productId).filter((v): v is string => !!v)),
          ),
        );
      const counts = new Map<string, number>();
      for (const ids of rows) for (const id of ids) counts.set(id, (counts.get(id) || 0) + 1);
      const sorted = Array.from(counts.keys()).sort((a, b) => counts.get(b)! - counts.get(a)!);
      const main = sorted[0];
      const pairs = new Map<string, number>();
      for (const ids of rows)
        if (ids.includes(main))
          for (const id of ids) if (id !== main) pairs.set(id, (pairs.get(id) || 0) + 1);
      rank(
        [
          main,
          ...Array.from(pairs.keys()).sort((a, b) => pairs.get(b)! - pairs.get(a)!),
          ...sorted,
        ].filter(Boolean),
      );
    } catch {
      toast.error("Purchase history unavailable.");
    } finally {
      wait(false);
    }
  }
  function buttons(ids: string[]) {
    return Array.from(new Set(ids))
      .map((id) => goods.find((p) => p._id === id))
      .filter((p): p is ProductResponse => !!p)
      .slice(0, 6)
      .map((p) => (
        <button key={p._id} onClick={() => select(p.sku || p.name)}>
          {p.name}
        </button>
      ));
  }
  return (
    <details
      className="desk desk-box"
      onToggle={(e) => {
        if (e.currentTarget.open) void load();
      }}
    >
      <summary>Recently viewed & clinic favourites</summary>
      <p>Recent previews on this device</p>
      <div className="line">
        {buttons(recent).length ? buttons(recent) : "Open a product preview to start."}
      </div>
      <p>Often ordered items and products bought with your most frequent purchase</p>
      <div className="line">
        {busy
          ? "Checking orders…"
          : buttons(suggest || []).length
            ? buttons(suggest || [])
            : "No matching purchases yet."}
      </div>
    </details>
  );
}
