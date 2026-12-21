import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import type { Fix } from "@/lib/delivery/delivery";

export default function CourierMap({ fix }: { fix: Fix }) {
  const root = useRef<HTMLDivElement>(null);
  const layers = useRef<{ map: L.Map; pin: L.Marker; circle: L.Circle } | null>(null);
  useEffect(() => {
    const map = L.map(root.current!, {
      scrollWheelZoom: false,
      dragging: false,
      zoomControl: true,
    });
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(map);
    const pin = L.marker([0, 0], {
      icon: L.divIcon({ className: "courier-pin", iconSize: [26, 26] }),
      title: "Delivery partner",
    }).addTo(map);
    const circle = L.circle([0, 0], {
      radius: 0,
      color: "#107a63",
      weight: 1,
      fillOpacity: 0.14,
    }).addTo(map);
    layers.current = { map, pin, circle };
    const observer = new ResizeObserver(() => map.invalidateSize());
    observer.observe(root.current!);
    return () => {
      observer.disconnect();
      map.remove();
      layers.current = null;
    };
  }, []);
  useEffect(() => {
    const l = layers.current;
    if (!l) return;
    const point: L.LatLngTuple = [fix.lat, fix.lng];
    l.pin.setLatLng(point);
    l.circle.setLatLng(point).setRadius(fix.accuracy);
    l.map.setView(point, l.map.getZoom() ?? (fix.accuracy > 150 ? 14 : 16), {
      animate: !matchMedia("(prefers-reduced-motion: reduce)").matches,
    });
  }, [fix]);
  return (
    <div
      ref={root}
      role="region"
      aria-label="Delivery partner location"
      className="h-60 rounded-2xl isolate z-0"
    />
  );
}
