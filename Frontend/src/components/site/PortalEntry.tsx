import type { ReactNode } from "react";
import { Check } from "lucide-react";
import { PublicLayout } from "./PublicLayout";

export function PortalEntry({
  children,
  register = false,
  recovery = false,
}: {
  children: ReactNode;
  register?: boolean;
  recovery?: boolean;
}) {
  const benefits = register
    ? ["Direct depot pricing", "Clinic delivery across Vadodara", "GST invoices for your orders"]
    : [
        "Full order history with delivery status",
        "Download GST invoices",
        "Reorder your regular materials",
        "Depot pricing for registered clinics",
      ];

  return (
    <PublicLayout hideFooter>
      <div className="portal-entry clinic-entry">
        <aside className="portal-visual">
          <img
            src="/site/assets/img/clinic-entry.webp"
            srcSet="/site/assets/img/clinic-entry-small.webp 800w, /site/assets/img/clinic-entry.webp 1672w"
            sizes="(max-width: 900px) 100vw, 65vw"
            alt=""
            fetchPriority="high"
          />
          <div className="portal-story">
            <p>
              {register ? "Free registration" : recovery ? "Account recovery" : "Doctor portal"}
            </p>
            <h2>
              {register ? (
                <>
                  Join the <em>depot network.</em>
                </>
              ) : recovery ? (
                <>
                  Regain access to <em>your clinic portal.</em>
                </>
              ) : (
                <>
                  Your depot, <em>in your pocket.</em>
                </>
              )}
            </h2>
            <ul>
              {benefits.map((item) => (
                <li key={item}>
                  <Check size={18} aria-hidden="true" />
                  {item}
                </li>
              ))}
            </ul>
          </div>
        </aside>
        <div className={register ? "portal-form portal-form-register" : "portal-form"}>
          <div>{children}</div>
        </div>
      </div>
    </PublicLayout>
  );
}
