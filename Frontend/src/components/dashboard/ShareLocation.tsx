"use client";
import { useState, useRef, useEffect } from "react";
import { Square, Navigation } from "lucide-react";
import { Button } from "@/components/ui/button";
import { connectTrip, fresh, type Trip, type Connection, type Fix } from "@/lib/delivery/delivery";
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
      lastGreeting = 0,
      confirmed = 0,
      sent = 0,
      locating = 0,
      startedWatch = 0;
    const pending = new Map<string, number>();
    const idle = "Ready. Waiting for the clinic to open the map. Keep this page visible.";
    setSharing(true);
    setMessage("Connecting to the delivery channel…");
    function clearGPS() {
      if (watch !== undefined) navigator.geolocation.clearWatch(watch);
      watch = undefined;
      latest = undefined;
    }
    function stop(reason = "Location sharing stopped.") {
      if (closed) return;
      closed = true;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", resume);
      clearGPS();
      connection?.close("stop");
      setSharing(false);
      setMessage(reason);
    }
    cleanup.current = stop;

    function announce() {
      if (closed || !ready || !connection || Date.now() >= trip.expires) return;
      lastGreeting = Date.now();
      void connection.send("ready").catch(() => false);
    }
    function updateStatus() {
      if (closed || !ready || !latest || !fresh(latest)) return;
      const accuracy = " · GPS accuracy ±" + Math.ceil(latest.accuracy) + " m";
      if (Date.now() - confirmed < 12000) setMessage("Clinic received your location" + accuracy);
      else if (Date.now() - sent < 12000)
        setMessage("GPS sent. Waiting for confirmation from the clinic’s map" + accuracy);
      else if (Date.now() - requested > 12000)
        setMessage("Waiting for the clinic’s map to reconnect…");
    }
    function publish() {
      if (closed) return;
      const now = Date.now();
      if (now >= trip.expires) {
        stop("Sharing window ended.");
        return;
      }
      if (!ready || !connection) return;
      if (now - lastGreeting >= 12000) announce();
      if (now - requested > 20000) {
        if (watch !== undefined) clearGPS();
        pending.clear();
        setMessage(idle);
        return;
      }
      if (watch !== undefined && now - (latest?.time ?? startedWatch) > 32000) clearGPS();
      if (watch === undefined) watchPhone();
      for (const [key, time] of pending) if (now - time > 15000) pending.delete(key);
      if (!latest || !fresh(latest)) {
        setMessage("Waiting for an accurate GPS reading. Check that precise location is enabled.");
        if (now - locating >= 4000 && pending.size) {
          locating = now;
          for (const key of pending.keys())
            void connection
              .send(latest ? "weak" : "locating", undefined, key || undefined)
              .catch(() => false);
        }
        return;
      }
      // Keep requests separate so a shop preview can't consume a clinic update.
      for (const key of pending.keys()) {
        pending.delete(key);
        if (now - sent > 12000 && now - confirmed > 12000) setMessage("Sending location…");
        void connection
          .send("fix", latest, key || undefined)
          .catch(() => false)
          .then((ok) => {
            if (closed || !ready || sent > now) return;
            if (ok) {
              sent = now;
              updateStatus();
            } else if (confirmed < now) setMessage("Could not send location. Retrying…");
          });
      }
      updateStatus();
    }
    function reading(p: GeolocationPosition) {
      if (closed || (latest && p.timestamp < latest.time)) return;
      latest = {
        lat: p.coords.latitude,
        lng: p.coords.longitude,
        accuracy: p.coords.accuracy,
        time: p.timestamp,
      };
      if (requested) publish();
    }
    function problem(e: GeolocationPositionError) {
      if (closed) return;
      if (e.code === 1) stop("Location denied. Allow location for this site to share.");
      else if (!latest || !fresh(latest)) setMessage("GPS unavailable. Waiting for a new reading…");
    }
    const options = { enableHighAccuracy: true, maximumAge: 0, timeout: 15000 };
    function watchPhone() {
      if (closed || watch !== undefined) return;
      startedWatch = Date.now();
      watch = navigator.geolocation.watchPosition(reading, problem, options);
    }
    function resume() {
      if (!document.hidden) {
        announce();
        publish();
      }
    }
    const timer = window.setInterval(publish, 3000);
    document.addEventListener("visibilitychange", resume);
    navigator.geolocation.getCurrentPosition(reading, problem, options);
    void connectTrip(
      trip,
      (event) => {
        if (closed) return;
        if (event.type === "end") {
          stop("Delivery closed. Sharing stopped.");
          setEnded(true);
        } else if (event.type === "request") {
          requested = Date.now();
          pending.set(event.ticket ?? "", requested);
          publish();
        } else if (event.type === "received") {
          confirmed = Date.now();
          updateStatus();
        }
      },
      (connected) => {
        if (closed) return;
        ready = connected;
        if (!connected) {
          clearGPS();
          pending.clear();
          confirmed = sent = requested = 0;
          setMessage("Connection interrupted. Waiting to reconnect…");
          return;
        }
        setMessage(idle);
        announce();
      },
    )
      .then((c) => {
        if (closed) c.close();
        else {
          connection = c;
          if (ready) {
            announce();
            publish();
          }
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
