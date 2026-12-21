"use client";
import { useEffect, useState } from "react";
import { Navigation } from "lucide-react";
import { lifetime, type Trip } from "@/lib/delivery/delivery";
import { ShareLocation } from "@/components/dashboard/ShareLocation";
export default function Delivery() {
  const [trip, setTrip] = useState<Trip | null>();
  useEffect(() => {
    const params = new URLSearchParams(location.hash.slice(1));
    const secret = params.get("key") || "",
      expires = Number(params.get("until"));
    if (
      !/^[a-f0-9]{64}$/.test(secret) ||
      expires <= Date.now() ||
      !Number.isFinite(expires) ||
      expires > Date.now() + lifetime + 60000
    ) {
      setTrip(null);
      return;
    }
    setTrip({ secret, expires });
  }, []);
  return (
    <main className="min-h-dvh grid place-items-center bg-background p-5">
      <section className="w-full max-w-md rounded-3xl border bg-card p-7 space-y-5 shadow-xl">
        <div className="flex items-center gap-3 font-bold">
          <Navigation className="text-primary" /> Darsh Dental Depot
        </div>
        <h1 className="text-3xl font-heading">Delivery partner</h1>
        <p className="text-sm text-muted-foreground">
          Share your GPS with the ordering clinic and shop. Only use your phone while parked.
        </p>
        {trip && (
          <p className="text-sm">
            Private link · expires{" "}
            {new Date(trip.expires).toLocaleString("en-IN", {
              timeZone: "Asia/Kolkata",
              dateStyle: "short",
              timeStyle: "short",
            })}{" "}
            IST. Stop sharing at handoff.
          </p>
        )}

        {trip ? (
          <ShareLocation trip={trip} />
        ) : (
          <p role="status">
            {trip === null
              ? "This link is invalid or expired. Ask the shop for a new dispatch."
              : "Checking your link…"}
          </p>
        )}
      </section>
    </main>
  );
}
