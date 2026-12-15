"use client";
import { useState, useRef, useEffect } from "react";
import { Square, Navigation } from "lucide-react";
import { Button } from "@/components/ui/button";
import { connectTrip, fresh, type Trip, type Connection, type Fix } from "@/lib/delivery";
export function ShareLocation({ trip, owner = false }: { trip: Trip; owner?: boolean }) {
  const [sharing, setSharing] = useState(false);
  const [message, setMessage] = useState("Location sharing is off.");
  const [ended, setEnded] = useState(false);
  const cleanup = useRef<() => void>(() => {});
  useEffect(() => {
    const leave = () => cleanup.current();
    window.addEventListener("pagehide", leave);
    return () => {
      leave();
      window.removeEventListener("pagehide", leave);
    };
  }, []);
  function start() {
    if (Date.now() >= trip.expires) {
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
      if (now >= trip.expires) {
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
        setMessage("Ready. GPS is sent while the delivery map is open. Keep this page visible.");
        return;
      }
      if (latest && now - latest.time > 35000 && watch !== undefined) {
        navigator.geolocation.clearWatch(watch);
        watch = undefined;
        latest = undefined;
        watchPhone();
      }
      if (!latest || !fresh(latest)) {
        setMessage("Waiting for an accurate GPS reading. Check that precise location is enabled.");
        if (now - last >= 4000) {
          last = now;
          void connection.send(latest ? "weak" : "locating").catch(() => false);
        }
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
          if (closed) return;
          if (e.code === 1) stop("Location denied. Allow location for this site to share.");
          else setMessage("GPS unavailable. Waiting for a new reading…");
        },
        { enableHighAccuracy: true, maximumAge: 0, timeout: 15000 },
      );
    }
    const timer = window.setInterval(publish, 5000);
    navigator.geolocation.getCurrentPosition(
      (p) => {
        if (closed) return;
        latest = {
          lat: p.coords.latitude,
          lng: p.coords.longitude,
          accuracy: p.coords.accuracy,
          time: p.timestamp,
        };
        if (requested) void publish();
      },
      (e) => {
        if (e.code === 1) stop("Location denied. Allow location for this site to share.");
      },
      { enableHighAccuracy: true, timeout: 15000 },
    );
    void connectTrip(
      trip,
      (event) => {
        if (closed) return;
        if (event.type === "end") {
          stop("Delivery closed. Sharing stopped.");
          setEnded(true);
        }
        if (event.type === "request") {
          requested = Date.now();
          watchPhone();
          void publish();
        }
      },
      (connected) => {
        if (closed) return;
        ready = connected;
        if (!connected) {
          setMessage("Connection interrupted. Waiting to reconnect…");
          return;
        }
        if (connection) void connection.send("ready").catch(() => false);
        if (requested > Date.now() - 25000) watchPhone();
        else
          setMessage("Ready. GPS is sent while the delivery map is open. Keep this page visible.");
      },
    )
      .then((c) => {
        if (closed) c.close();
        else {
          connection = c;
          if (ready) void c.send("ready").catch(() => false);
        }
      })
      .catch(() => stop("Unable to connect. Please try again."));
  }
  return (
    <div className="share-location space-y-3">
      <p className="text-sm">
        Only start on the phone travelling with this order. Allow precise location and keep this
        page open until handoff.
      </p>
      <p role="status" className="rounded-xl bg-muted p-3 text-sm">
        {message}
      </p>
      {!ended && (
        <Button
          type="button"
          className="w-full h-12"
          onClick={() => (sharing ? cleanup.current() : start())}
        >
          {sharing ? (
            <>
              <Square />
              Stop sharing
            </>
          ) : (
            <>
              <Navigation />
              {owner ? "Share my GPS with the clinic" : "Start sharing location"}
            </>
          )}
        </Button>
      )}
    </div>
  );
}
