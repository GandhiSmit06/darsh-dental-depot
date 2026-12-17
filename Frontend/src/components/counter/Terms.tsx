import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { toast } from "sonner";
import {
  Dialog,
  DialogTitle,
  DialogTrigger,
  DialogDescription,
  DialogContent,
} from "@/components/ui/dialog";
export function Terms({ id, name }: { id: string; name: string }) {
  const [loading, loadingSet] = useState(true),
    [open, set] = useState(false),
    [busy, wait] = useState(false),
    [days, change] = useState(""),
    [limit, cap] = useState("");
  useEffect(() => {
    let live = true;
    if (open)
      void supabase
        .from("clinic_terms")
        .select("days,ceiling")
        .eq("doctor_id", id)
        .maybeSingle()
        .then(({ data, error }) => {
          if (!live) return;
          if (error) {
            toast.error("Terms unavailable");
            set(false);
            return;
          }
          loadingSet(false);
          change(String(data?.days ?? 4));
          cap(String(data?.ceiling ?? ""));
        });
    return () => {
      live = false;
    };
  }, [id, open]);
  async function save() {
    wait(true);
    const { error } = await supabase
      .from("clinic_terms")
      .upsert({ doctor_id: id, days: Number(days), ceiling: limit === "" ? null : Number(limit) });
    wait(false);
    if (error) toast.error("Could not save terms. Check the amount and owner access.");
    else {
      set(false);
      toast.success("Terms saved for new orders");
    }
  }
  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        loadingSet(true);
        change("");
        set(v);
      }}
    >
      <DialogTrigger className="rounded-full border px-3 py-2 text-xs font-bold">
        Credit terms
      </DialogTrigger>
      <DialogContent className="desk w-[94vw] rounded-3xl">
        <DialogTitle>{name} · Pay Later</DialogTitle>
        <DialogDescription>
          New website orders only. One unpaid credit order at a time. Each request still needs
          approval.
        </DialogDescription>
        {loading ? (
          <p>Loading terms…</p>
        ) : (
          <form
            className="grid gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              void save();
            }}
          >
            <label>
              Days after delivery (1–90)
              <input
                className="block w-full"
                type="number"
                min={1}
                max={90}
                required
                value={days}
                onChange={(e) => change(e.target.value)}
              />
            </label>
            <label>
              Maximum order value in ₹
              <input
                className="block w-full"
                type="number"
                min="0"
                max="9999999999"
                step=".01"
                value={limit}
                onChange={(e) => cap(e.target.value)}
              />
            </label>
            <p>Leave blank for no amount limit. Enter 0 to disable Pay Later.</p>
            <button disabled={!days || busy} className="hot">
              Save terms
            </button>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
export function Handoff({
  id,
  staff,
  delivered,
}: {
  id: string;
  staff: boolean;
  delivered: boolean;
}) {
  const [code, type] = useState(""),
    [result, set] = useState(""),
    [busy, wait] = useState(false);
  async function check() {
    wait(true);
    const { data, error } = await supabase.rpc("depot_handoff", {
      p_id: id,
      p_code: staff ? code : null,
    });
    wait(false);
    type("");
    set(
      error
        ? "Unable to check this delivery."
        : data === "verified"
          ? "Verified handoff"
          : data === "manual"
            ? "Manual handoff"
            : data === "locked"
              ? "Too many attempts. Wait for a new code."
              : data === "expired"
                ? "Ask the clinic to open a fresh code."
                : data === "incorrect"
                  ? "Incorrect code. Check with the clinic."
                  : String(data),
    );
  }
  return (
    <details className="desk">
      <summary>{delivered ? "Delivery record" : "Confirm handoff · Optional"}</summary>
      {!delivered && (
        <p>
          {staff
            ? "Verify the clinic code, then mark Delivered. Record payment separately."
            : "Share this delivery code only after receiving the goods. Valid for up to 10 minutes. Never share a bank OTP."}
        </p>
      )}
      {staff && !delivered && (
        <input
          aria-label="Clinic delivery code"
          inputMode="numeric"
          maxLength={6}
          value={code}
          onChange={(e) => type(e.target.value.replace(/\D/g, ""))}
        />
      )}
      <button
        type="button"
        disabled={busy || (!delivered && staff && code.length !== 6)}
        onClick={check}
      >
        {delivered ? "Check proof" : staff ? "Verify delivery code" : "Show delivery code"}
      </button>
      <strong className="block" role="status">
        {result}
      </strong>
    </details>
  );
}
