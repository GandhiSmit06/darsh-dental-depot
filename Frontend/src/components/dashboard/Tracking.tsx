import { useState, useEffect } from "react";
import dynamic from "next/dynamic";
import { Navigation, Link2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { connectTrip, dispatch, fresh, type Fix, type Connection } from "@/lib/delivery";
import { supabase } from "@/lib/supabase";
import { toast } from "sonner";
const CourierMap = dynamic(() => import("./CourierMap"), { ssr: false });
export function Tracking({ id, updated, staff }: { id: string; updated: string; staff: boolean }) {
  const [open, setOpen] = useState(false);
  const [fix, setFix] = useState<Fix>();
  const [now, setNow] = useState(Date.now);
  const [info, setInfo] = useState("Connecting…");
  const [link, setLink] = useState("");
  async function copy() {
    try {
      const trip = await dispatch(id, updated);
      if (trip.expires <= Date.now()) {
        toast.error("Sharing window expired. Dispatch again for a new link.");
        return;
      }
      const url = location.origin + "/delivery#key=" + trip.secret + "&until=" + trip.expires;
      try {
        await navigator.clipboard.writeText(url);
        toast.success("Private link copied. Send only to the delivery partner.");
      } catch {
        setLink(url);
      }
    } catch {
      toast.error("Unable to create link. Refresh the order.");
    }
  }
  useEffect(() => {
    if (!open) return;
    let closed = false,
      ready = false,
      checking = false,
      connection: Connection | undefined,
      verified = 0,
      last = 0;
    async function request() {
      if (document.hidden || !connection || !ready || checking || closed) return;
      checking = true;
      try {
        const { data, error } = await supabase
          .from("orders")
          .select("order_status,updated_at")
          .eq("id", id)
          .maybeSingle();
        if (closed) return;
        if (error || !data) {
          verified = 0;
          setFix(undefined);
          setInfo("Cannot confirm this delivery. Retrying…");
          return;
        }
        if (
          data.order_status !== "shipped" ||
          Date.parse(data.updated_at) !== Date.parse(updated)
        ) {
          ready = false;
          verified = 0;
          setFix(undefined);
          setInfo("Dispatch closed.");
          await connection.send("end");
          connection.close();
          return;
        }
        verified = Date.now();
        if (!(await connection.send("request"))) setInfo("Connection interrupted. Retrying…");
      } catch {
        if (!closed) setInfo("Connection interrupted. Retrying…");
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
          if (
            event.type === "request" ||
            closed ||
            document.hidden ||
            Date.now() - verified > 20000 ||
            event.sent < last
          )
            return;
          last = event.sent;
          if (event.type === "fix") {
            setFix(event.fix);
            setNow(Date.now());
            setInfo("Waiting for fresh GPS…");
          }
          if (event.type === "stop" || event.type === "end") {
            setFix(undefined);
            setInfo("Location sharing stopped.");
          }
        },
        (connected) => {
          ready = connected;
          setInfo(ready ? "Waiting for the partner to share GPS…" : "Reconnecting…");
          if (ready) void request();
        },
      );
      if (closed) connection.close();
    }
    void listen().catch(() => setInfo("Tracking unavailable. Close and reopen to retry."));
    const timer = setInterval(request, 10000);
    const clock = setInterval(() => {
      setNow(Date.now());
      if (Date.now() - verified > 20000) setFix(undefined);
    }, 2000);
    const change = () => {
      if (document.hidden) {
        verified = 0;
        setFix(undefined);
      } else void request();
    };
    document.addEventListener("visibilitychange", change);
    return () => {
      closed = true;
      clearInterval(timer);
      clearInterval(clock);
      document.removeEventListener("visibilitychange", change);
      connection?.close();
    };
  }, [id, updated, open]);
  return (
    <div className="trip-box">
      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          aria-expanded={open}
          onClick={() => {
            setFix(undefined);
            setInfo("Connecting…");
            setOpen(!open);
          }}
        >
          <Navigation />
          {open ? "Close tracking" : "Track delivery"}
        </Button>
        {staff && (
          <Button size="sm" variant="outline" onClick={copy}>
            <Link2 />
            Copy partner link
          </Button>
        )}
      </div>
      {link && (
        <input
          readOnly
          aria-label="Private partner link"
          value={link}
          className="w-full"
          onFocus={(e) => e.target.select()}
        />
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
