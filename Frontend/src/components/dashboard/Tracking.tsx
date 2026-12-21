import { useState, useEffect } from "react";
import dynamic from "next/dynamic";
import { ShareLocation } from "./ShareLocation";
import { Navigation, Link2, Share2, Smartphone, Truck } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  connectTrip,
  dispatch,
  fresh,
  lifetime,
  type Fix,
  type Connection,
  type Trip,
} from "@/lib/delivery/delivery";
import { supabase } from "@/lib/supabase";
import { toast } from "sonner";
const CourierMap = dynamic(() => import("./CourierMap"), { ssr: false });

export function Tracking({
  id,
  updated,
  staff,
  autoOpen = false,
}: {
  id: string;
  updated: string;
  staff: boolean;
  autoOpen?: boolean;
}) {
  const [mode, setMode] = useState<"setup" | "own" | "invite" | "map">(
    staff ? "setup" : autoOpen ? "map" : "setup",
  );
  const open = mode === "map";
  const [trip, setTrip] = useState<Trip>();
  const [manual, setManual] = useState(false);
  const [problem, setProblem] = useState("");
  const waiting = staff
    ? "Waiting for GPS. Ask the driver to keep the sharing page open."
    : "Waiting for a live GPS update. The map refreshes automatically. You don’t need to share your location.";
  const [fix, setFix] = useState<Fix>();
  const [now, setNow] = useState(Date.now);
  const [info, setInfo] = useState("Connecting…");

  useEffect(() => {
    if (!staff) return;
    let cancelled = false;
    void dispatch(id, updated)
      .then((t) => {
        if (!cancelled) setTrip(t);
      })
      .catch(() => {
        if (!cancelled) setProblem("Cannot prepare this delivery. Refresh orders.");
      });
    return () => {
      cancelled = true;
    };
  }, [id, updated, staff]);
  const url = trip
    ? location.origin + "/delivery#key=" + trip.secret + "&until=" + trip.expires
    : "";
  async function invite(copyOnly: boolean) {
    if (!trip || Date.now() >= trip.expires) {
      setProblem("The four-hour delivery window has expired.");
      return;
    }
    if (!copyOnly && navigator.share) {
      try {
        await navigator.share({
          title: "Darsh Dental Depot",
          text: "Open this private delivery link on the driver’s phone and tap Start sharing location.",
          url,
        });
        return;
      } catch (e) {
        if ((e as Error).name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Link copied. Send it privately to the driver.");
    } catch {
      setManual(true);
    }
  }
  useEffect(() => {
    if (!open) return;
    let closed = false,
      ready = false,
      checking = false,
      connection: Connection | undefined,
      verified = 0,
      last = 0,
      lastRequest = 0,
      epoch = 0;
    function reset() {
      epoch++;
      verified = 0;
      lastRequest = 0;
      setFix(undefined);
    }
    async function request() {
      if (document.hidden || !connection || !ready || checking || closed) return;
      const session = epoch;
      checking = true;
      try {
        if (Date.now() - verified >= 9500) {
          const { data, error } = await supabase
            .from("orders")
            .select("order_status,updated_at")
            .eq("id", id)
            .maybeSingle();
          if (closed || session !== epoch || document.hidden) return;
          if (error || !data) {
            reset();
            setInfo("Cannot confirm this delivery. Retrying…");
            return;
          }
          if (
            data.order_status !== "shipped" ||
            Date.parse(data.updated_at) !== Date.parse(updated)
          ) {
            ready = false;
            reset();
            setInfo("Dispatch closed.");
            connection.close("end");
            return;
          }
          if (!verified) setInfo(waiting);
          verified = Date.now();
        }
        lastRequest = Date.now();
        if (!(await connection.send("request")) && !closed && epoch === session)
          setInfo("Connection interrupted. Retrying…");
      } catch {
        if (!closed && epoch === session) setInfo("Connection interrupted. Retrying…");
      } finally {
        checking = false;
      }
    }
    async function listen() {
      const trip = await dispatch(id, updated);
      if (closed) return;
      if (trip.expires <= Date.now()) {
        setInfo("Sharing window expired.");
        return;
      }
      connection = await connectTrip(
        trip,
        (event) => {
          if (closed || document.hidden || event.type === "request" || event.type === "received")
            return;
          if (event.type === "ready") {
            if (Date.now() - lastRequest > 1000) void request();
            return;
          }
          if (event.type === "stop" || event.type === "end") {
            last = 0;
            setFix(undefined);
            setInfo("Location sharing stopped.");
            return;
          }
          if (!ready || !verified || Date.now() - verified > 20000 || event.sent < last) return;
          last = event.sent;
          if (event.type === "weak" || event.type === "locating") {
            setFix(undefined);
            setInfo(
              event.type === "weak"
                ? "The driver’s GPS signal is weak. Waiting for better accuracy…"
                : "Driver connected. Waiting for a GPS reading…",
            );
          }
          if (event.type === "fix") {
            setFix(event.fix);
            setNow(Date.now());
            setInfo("Last location is out of date. Waiting for fresh GPS…");
            if (!staff && event.ticket)
              void connection?.send("received", undefined, event.ticket).catch(() => false);
          }
        },
        (connected) => {
          if (closed) return;
          ready = connected;
          if (!ready) reset();
          setInfo(ready ? waiting : "Reconnecting…");
          if (ready) void request();
        },
      );
      if (closed) connection.close();
      else if (ready) void request();
    }
    void listen().catch(() => {
      if (!closed) setInfo("Tracking unavailable. Close and reopen to retry.");
    });
    const timer = setInterval(request, 5000);
    const clock = setInterval(() => {
      setNow(Date.now());
      if (Date.now() - verified > 20000) setFix(undefined);
      if (Date.now() >= Date.parse(updated) + lifetime) {
        setFix(undefined);
        setInfo("Sharing window expired.");
        if (ready) {
          ready = false;
          connection?.close();
        }
      }
    }, 2000);
    const change = () => {
      if (document.hidden) reset();
      else if (ready) {
        setInfo(waiting);
        void request();
      }
    };
    document.addEventListener("visibilitychange", change);
    return () => {
      closed = true;
      clearInterval(timer);
      clearInterval(clock);
      document.removeEventListener("visibilitychange", change);
      connection?.close();
    };
  }, [id, updated, open, waiting, staff]);
  return (
    <div className="trip-box">
      <strong className="trip-title">{staff ? "Delivery setup" : "Live delivery map"}</strong>
      {staff && mode === "setup" && (
        <>
          <p>Who is taking this order to the clinic?</p>
          <div className="trip-options">
            <Button disabled={!trip} onClick={() => setMode("own")}>
              <Smartphone />
              I’m delivering
            </Button>
            <Button disabled={!trip} variant="outline" onClick={() => setMode("invite")}>
              <Truck />
              Another driver
            </Button>
          </div>
        </>
      )}
      {staff && mode === "own" && trip && <ShareLocation owner trip={trip} />}
      {staff && mode === "invite" && trip && (
        <>
          <p>
            Send this private link only to your driver. They must open it and tap{" "}
            <b>Start sharing location</b>. No shop login needed.
          </p>
          <div className="trip-options">
            <Button onClick={() => invite(false)}>
              <Share2 />
              Share driver link
            </Button>
            <Button variant="outline" onClick={() => invite(true)}>
              <Link2 />
              Copy link
            </Button>
          </div>
          {manual && (
            <input
              readOnly
              aria-label="Private driver link"
              value={url}
              className="w-full"
              onFocus={(e) => e.target.select()}
            />
          )}
          <span>
            Expires{" "}
            {new Date(trip.expires).toLocaleString("en-IN", {
              timeZone: "Asia/Kolkata",
              dateStyle: "short",
              timeStyle: "short",
            })}{" "}
            IST
          </span>
        </>
      )}
      {problem && <p role="alert">{problem}</p>}
      {mode !== "own" && (
        <Button
          size="sm"
          variant={staff ? "ghost" : "default"}
          aria-expanded={open}
          onClick={() => {
            setFix(undefined);
            setInfo("Connecting…");
            setMode(open ? "setup" : "map");
          }}
        >
          <Navigation />
          {open ? "Hide map" : staff ? "View driver’s map" : "View live map"}
        </Button>
      )}
      {staff && (mode === "invite" || mode === "own") && (
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            setMode("setup");
            setManual(false);
          }}
        >
          Back to delivery setup
        </Button>
      )}
      {open &&
        (fix && fresh(fix, now) ? (
          <>
            <CourierMap fix={fix} />
            <div className="flex flex-wrap justify-between gap-2">
              <span>
                GPS · {Math.max(0, Math.floor((now - fix.time) / 1000))}s ago · ±
                {Math.ceil(fix.accuracy)} m
              </span>
              <a
                target="_blank"
                rel="noreferrer"
                className="underline"
                href={`https://www.google.com/maps?q=${fix.lat},${fix.lng}`}
              >
                Open in Maps
              </a>
            </div>
          </>
        ) : (
          <p role="status">{info}</p>
        ))}
    </div>
  );
}
