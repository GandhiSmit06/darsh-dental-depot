"use client";
import { useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import {
  Check,
  Download,
  Share2,
  ArrowUpRight,
  MonitorSmartphone,
  Copy,
  Bell,
  Smartphone,
} from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import styles from "./install.module.css";
type Prompt = Event & { prompt(): Promise<void>; userChoice: Promise<{ outcome: string }> };
const instructions = {
  iPhone: [
    "Open this page in Safari.",
    "Tap Share, then Add to Home Screen. Scroll down or choose Edit Actions if needed.",
    "Keep Open as Web App enabled if shown, then tap Add.",
  ],
  Android: [
    "Open this page in Chrome.",
    "Tap the menu ⋮ and choose Add to Home screen or Install app.",
    "Tap Install and open DDD from your home screen.",
  ],
  Desktop: [
    "Open this link in Chrome or Edge.",
    "Select the install icon in the address bar, or open the browser menu and choose Apps or Install.",
    "On a Mac, you can also use Safari → File → Add to Dock.",
  ],
};
export default function Install() {
  const [device, setDevice] = useState<keyof typeof instructions>("Desktop");
  const [url, setUrl] = useState(""),
    [installed, done] = useState(false),
    [app, setApp] = useState(false);
  const [prompt, offer] = useState<Prompt | null>(null),
    [note, say] = useState(""),
    [share, sharing] = useState(false);
  const { user } = useAuth();
  const [kind, choose] = useState<"cart" | "wishlist" | "lists">("cart"),
    [busy, wait] = useState(false);
  async function transfer(upload: boolean) {
    if (!user || busy) return;
    wait(true);
    try {
      const { sync } = await import("./sync");
      say(await sync(user._id, kind, upload));
    } catch {
      say("Could not sync. Check your account and connection, then retry.");
    } finally {
      wait(false);
    }
  }
  useEffect(() => {
    const start = requestAnimationFrame(() => {
      setUrl(location.origin + "/install");
      setApp(standalone);
      done(standalone);
      sharing(!!navigator.share);
      const ua = navigator.userAgent;
      setDevice(
        /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)
          ? "iPhone"
          : /Android/.test(ua)
            ? "Android"
            : "Desktop",
      );
    });
    const standalone =
      matchMedia("(display-mode: standalone)").matches ||
      !!(navigator as Navigator & { standalone?: boolean }).standalone;
    const before = (e: Event) => {
      e.preventDefault();
      offer(e as Prompt);
    };
    const success = () => {
      done(true);
      offer(null);
      say("Installed. Look for DDD on your device.");
    };
    window.addEventListener("beforeinstallprompt", before);
    window.addEventListener("appinstalled", success);
    if (!standalone && navigator.serviceWorker)
      navigator.serviceWorker
        .register("/ddd-worker.js", { updateViaCache: "none" })
        .catch(() => say("Offline recovery is unavailable. Check your connection and try again."));
    return () => {
      cancelAnimationFrame(start);
      window.removeEventListener("beforeinstallprompt", before);
      window.removeEventListener("appinstalled", success);
    };
  }, []);
  async function install() {
    if (!prompt) return;
    offer(null);
    try {
      await prompt.prompt();
      const result = await prompt.userChoice;
      if (result.outcome === "dismissed") say("You can install later from the browser menu.");
    } catch {
      say("Please use your browser menu to install.");
    }
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      say("Installation link copied.");
    } catch {
      say(url);
    }
  }
  async function alerts() {
    try {
      const { toggleAlerts } = await import("./alerts");
      say(await toggleAlerts());
    } catch {
      say("Could not change alerts. Check your connection and browser permissions.");
    }
  }
  return (
    <main className={styles.install}>
      <div className={styles.wrap}>
        <header>
          <span className={styles.logo} />{" "}
          <div>
            Darsh Dental Depot<small>VADODARA</small>
          </div>
          {/* The storefront is a full HTML route handler, not a React page. */}
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a href="/">
            Visit shop <ArrowUpRight size={16} />
          </a>
        </header>
        <section>
          <div>
            <div className={styles.tag}>
              <MonitorSmartphone size={17} /> {app ? "App settings" : "Get the app"}
            </div>
            <h1>
              {installed ? (
                "DDD is installed."
              ) : (
                <>
                  Your dental depot,
                  <br />
                  <em>one tap away.</em>
                </>
              )}
            </h1>
            <p>
              Browse supplies, track orders and manage your clinic or shop with your existing
              account.
            </p>
            {installed ? (
              <a
                className={styles.primary}
                href={
                  user
                    ? user.role === "shop_owner"
                      ? "/shop"
                      : user.role === "admin"
                        ? "/admin"
                        : "/doctor"
                    : "/login"
                }
              >
                <Check /> {user ? "Open dashboard" : "Sign in"}
              </a>
            ) : prompt ? (
              <button className={styles.primary} onClick={install}>
                <Download /> Install Darsh Dental Depot
              </button>
            ) : null}
            {!installed && (
              <>
                <div className={styles.tabs} aria-label="Device">
                  {Object.keys(instructions).map((k) => (
                    <button
                      key={k}
                      aria-pressed={device === k}
                      onClick={() => setDevice(k as keyof typeof instructions)}
                    >
                      {k}
                    </button>
                  ))}
                </div>
                <ol>
                  {instructions[device].map((line, i) => (
                    <li key={line}>
                      <b>{i + 1}</b>
                      <span>{line}</span>
                    </li>
                  ))}
                </ol>
              </>
            )}
            {app && user && process.env.NEXT_PUBLIC_DDD_VAPID && (
              <button onClick={alerts}>
                <Bell size={17} /> Manage push alerts
              </button>
            )}
            {process.env.NEXT_PUBLIC_DDD_SYNC === "1" && user?.role === "doctor" && (
              <details>
                <summary>Transfer shopping items between devices</summary>
                <p>
                  Save from the source device, then restore on the other. No orders will be placed.
                </p>
                <div className={styles.tools}>
                  <select
                    aria-label="Shopping data"
                    value={kind}
                    onChange={(e) => choose(e.target.value as typeof kind)}
                  >
                    <option value="cart">Cart</option>
                    <option value="wishlist">Wishlist</option>
                    <option value="lists">Clinic lists</option>
                  </select>
                  <button disabled={busy} onClick={() => transfer(true)}>
                    Save
                  </button>
                  <button disabled={busy} onClick={() => transfer(false)}>
                    Restore
                  </button>
                </div>
              </details>
            )}
            <div className={styles.tools}>
              {share && (
                <button
                  onClick={() =>
                    navigator.share({ title: "Darsh Dental Depot", url }).catch(() => {})
                  }
                >
                  <Share2 size={17} /> Share
                </button>
              )}
              <button onClick={copy}>
                <Copy size={17} /> Copy link
              </button>
            </div>
            <p role="status">{note}</p>
          </div>
          <aside>
            <div className={styles.code}>
              {url && <QRCodeSVG value={url} level="M" size={204} fgColor="#152a2c" />}
            </div>
            <h2>
              <Smartphone size={20} /> Install on your phone
            </h2>
            <p>Scan with your camera to open this guide.</p>
          </aside>
        </section>
        <footer>
          Internet required for live stock and orders. Open the app again to get the latest version.
        </footer>
      </div>
    </main>
  );
}
