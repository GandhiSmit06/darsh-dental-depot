import { useState } from "react";
import { doctorApi, type DoctorActiveOrder } from "@/lib/api";
import { toast } from "sonner";
type Address = NonNullable<DoctorActiveOrder["shippingAddress"]>;
export function Addresses({ apply }: { apply: (a: Address) => void }) {
  const [rows, set] = useState<Address[]>(),
    [busy, load] = useState(false);
  async function fetchAddresses() {
    load(true);
    try {
      const { data } = await doctorApi.getOrderHistory();
      const unique = new Map<string, Address>();
      for (const { shippingAddress: a } of data) {
        if (!a?.street) continue;
        const key = [a.clinicName, a.street, a.pincode].join("|");
        if (!unique.has(key)) unique.set(key, a);
      }
      set(Array.from(unique.values()));
    } catch {
      toast.error("Could not load previous addresses.");
    } finally {
      load(false);
    }
  }
  return (
    <div className="desk">
      {!rows ? (
        <button type="button" disabled={busy} onClick={fetchAddresses}>
          {busy ? "Loading…" : "Use a previous clinic address"}
        </button>
      ) : rows.length ? (
        <select
          aria-label="Previous clinic addresses"
          value=""
          onChange={(e) => {
            if (e.target.value) apply(rows[Number(e.target.value)]);
          }}
        >
          <option value="">Choose a previous address</option>
          {rows.map((a, i) => (
            <option key={i} value={i}>
              {a.clinicName} · {a.street} · {a.pincode}
            </option>
          ))}
        </select>
      ) : (
        <p>No previous addresses.</p>
      )}
    </div>
  );
}
export { Voice } from "../chatbot/Voice";
