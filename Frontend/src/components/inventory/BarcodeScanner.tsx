import { useEffect, useRef, useState } from "react";
import { ScanBarcode } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
type Detector = new () => { detect: (video: HTMLVideoElement) => Promise<{ rawValue: string }[]> };
export function Scanner({ scan }: { scan: (value: string) => void }) {
  const [on, set] = useState(false),
    [message, warn] = useState("");
  const video = useRef<HTMLVideoElement>(null);
  const latest = useRef(scan);
  useEffect(() => {
    latest.current = scan;
  }, [scan]);
  useEffect(() => {
    if (!on) return;
    let dead = false,
      timer = 0,
      stream: MediaStream | undefined;
    const stop = () => {
      dead = true;
      clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
    async function read() {
      try {
        const Detector = (window as Window & { BarcodeDetector?: Detector }).BarcodeDetector;
        if (!Detector) throw Error();
        const decoder = new Detector();
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" } },
          audio: false,
        });
        const el = video.current;
        if (dead || !el) {
          stop();
          return;
        }
        el.srcObject = stream;
        await el.play();
        const check = async () => {
          if (dead) return;
          const hits = await decoder.detect(el);
          if (dead) return;
          if (hits.length === 1) {
            stop();
            set(false);
            latest.current(hits[0].rawValue.trim());
            return;
          }
          timer = window.setTimeout(() => void check().catch(fail), 250);
        };
        await check();
      } catch {
        fail();
      }
    }
    function fail() {
      if (!dead) {
        stop();
        set(false);
        warn(
          "Camera scanning unavailable. Check camera permission or use a USB scanner in the SKU field.",
        );
      }
    }
    void read();
    return stop;
  }, [on]);
  return (
    <div className="desk">
      <button
        type="button"
        onClick={() => {
          warn("");
          set(!on);
        }}
      >
        <ScanBarcode />
        {on ? "Stop camera" : "Scan SKU or QR"}
      </button>
      {on && <video className="max-h-56 rounded-xl" ref={video} muted playsInline />}
      <p role="status">
        {message || "Scan a code matching the product SKU. Each scan adds one unit."}
      </p>
    </div>
  );
}
export function Label({ sku, name }: { sku: string; name: string }) {
  const ref = useRef<HTMLDivElement>(null);
  return (
    <div ref={ref} className="line">
      <QRCodeSVG value={sku} marginSize={4} size={90} />
      <button
        type="button"
        onClick={() => {
          const win = window.open("", "_blank", "width=380,height=420");
          if (!win) return;
          win.opener = null;
          const node = ref.current?.querySelector("svg");
          if (node) {
            win.document.body.style.cssText = "text-align:center;font:14px sans-serif";
            win.document.body.append(
              node.cloneNode(true),
              win.document.createElement("br"),
              win.document.createTextNode(name + " · " + sku),
            );
            win.print();
          }
        }}
      >
        Print SKU label
      </button>
    </div>
  );
}
