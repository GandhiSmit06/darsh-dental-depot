"use client";
import { useEffect, useRef, useState } from "react";
import { Navigation, Square } from "lucide-react";
import { connectTrip, fresh, lifetime, type Trip, type Fix, type Connection } from "@/lib/delivery";
import { Button } from "@/components/ui/button";

export default function Delivery() {
  const [trip, setTrip] = useState<Trip>();
  const [sharing, setSharing] = useState(false);
  const [message, setMessage] = useState("Checking your link…");
  const cleanup = useRef<() => void>(() => {});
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
      setMessage("This link is invalid or expired. Ask the shop for a new dispatch.");
      return;
    }
    setTrip({ secret, expires });
    setMessage("Location sharing is off.");
    const leave = () => cleanup.current();
    window.addEventListener("pagehide", leave);
    return () => {
      leave();
      window.removeEventListener("pagehide", leave);
    };
  }, []);
  function start() {
    if (!trip || Date.now() >= trip.expires) {
      setMessage("Link expired.");
      return;
    }
    if (!navigator.geolocation) {
      setMessage("Location is unavailable in this browser.");
      return;
    }
    let closed = false,
      connection: Connection | undefined,
      latest: Fix | undefined,
      watch: number | undefined,
      ready = false,
      requested = 0,
      last = 0;
    setSharing(true);
    setMessage("Connecting to the delivery channel…");
    function stop(reason = "Location sharing stopped.") {
      if (closed) return;
      closed = true;
      window.clearInterval(timer);
      if (watch !== undefined) navigator.geolocation.clearWatch(watch);
      if (connection) {
        const c = connection;
        void c
          .send("stop")
          .catch(() => false)
          .finally(() => c.close());
      }
      setSharing(false);
      setMessage(reason);
    }
    cleanup.current = stop;
    async function publish() {
      if (closed) return;
      const now = Date.now();
      if (now >= trip!.expires) {
        stop("Sharing window ended.");
        return;
      }
      if (!ready || !connection || now - requested > 25000) {
        if (watch !== undefined) {
          navigator.geolocation.clearWatch(watch);
          watch = undefined;
          latest = undefined;
        }
        if (!ready || !connection) return;
        setMessage("Ready. Waiting for the clinic or shop to open tracking.");
        return;
      }
      if (latest && now - latest.time > 35000 && watch !== undefined) {
        navigator.geolocation.clearWatch(watch);
        watch = undefined;
        latest = undefined;
        watchPhone();
      }
      if (!latest || !fresh(latest)) {
        setMessage("Waiting for an accurate GPS reading…");
        return;
      }
      if (now - last < 4000) return;
      last = now;
      const ok = await connection.send("fix", latest).catch(() => false);
      if (!closed)
        setMessage(
          ok
            ? "Sharing · GPS accuracy ±" + Math.ceil(latest.accuracy) + " m"
            : "Could not send location. Retrying…",
        );
    }
    function watchPhone() {
      if (closed || watch !== undefined) return;
      setMessage("Waiting for GPS permission…");
      watch = navigator.geolocation.watchPosition(
        (p) => {
          latest = {
            lat: p.coords.latitude,
            lng: p.coords.longitude,
            accuracy: p.coords.accuracy,
            time: p.timestamp,
          };
          void publish();
        },
        (e) => {
          latest = undefined;
          if (e.code === 1) stop("Location denied. Allow location for this site to share.");
          else setMessage("GPS unavailable. Waiting for a new reading…");
        },
        { enableHighAccuracy: true, maximumAge: 0, timeout: 15000 },
      );
    }
    const timer = window.setInterval(publish, 5000);
    navigator.geolocation.getCurrentPosition(
      () => {},
      (e) => {
        if (e.code === 1) stop("Location denied. Allow location for this site to share.");
      },
      { enableHighAccuracy: true, timeout: 15000 },
    );
    void connectTrip(
      trip,
      (event) => {
        if (event.type === "end") {
          stop("Delivery closed. Sharing stopped.");
          setTrip(undefined);
        }
        if (event.type === "request") {
          requested = Date.now();
          watchPhone();
          void publish();
        }
      },
      (connected) => {
        ready = connected;
        if (!connected) {
          setMessage("Connection interrupted. Waiting to reconnect…");
          return;
        }
        if (requested > Date.now() - 25000) watchPhone();
        else setMessage("Ready. Waiting for the clinic or shop to open tracking.");
      },
    )
      .then((c) => {
        if (closed) c.close();
        else connection = c;
      })
      .catch(() => stop("Unable to connect. Please try again."));
  }
  return (
    <main className="min-h-dvh grid place-items-center bg-background p-5">
      <section className="w-full max-w-md rounded-3xl border bg-card p-7 space-y-5 shadow-xl">
        <div className="flex items-center gap-3 font-bold">
          <Navigation className="text-primary" /> Darsh Dental Depot
        </div>
        <h1 className="text-3xl font-heading">Delivery partner</h1>
        <p className="text-sm text-muted-foreground">
          Share your phone’s GPS with the ordering clinic and shop for this delivery. Keep this page
          open and your screen awake. Only use your phone while parked.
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
        <p role="status" className="rounded-xl bg-muted p-4 text-sm">
          {message}
        </p>
        {trip && (
          <Button className="w-full h-12" onClick={() => (sharing ? cleanup.current() : start())}>
            {sharing ? (
              <>
                <Square />
                Stop sharing
              </>
            ) : (
              "Start sharing location"
            )}
          </Button>
        )}
      </section>
    </main>
  );
}
