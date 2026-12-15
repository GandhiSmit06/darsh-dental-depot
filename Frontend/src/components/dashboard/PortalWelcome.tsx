import { ArrowUpRight, ClipboardList, PackageOpen } from "lucide-react";

export function PortalWelcome({
  doctor,
  clinic,
  onNavigate,
}: {
  doctor?: string;
  clinic?: string;
  onNavigate: (tab: string) => void;
}) {
  const isDoctor = doctor !== undefined;
  const Icon = isDoctor ? PackageOpen : ClipboardList;
  return (
    <header className="portal-welcome">
      <div className="portal-art" aria-hidden="true" />
      <div className="portal-copy">
        <div className="portal-kicker">
          {isDoctor ? clinic || "Doctor portal" : "Darsh Dental Depot"} <span /> Vadodara
        </div>
        <h1>{isDoctor ? "Welcome, " + doctor : "Shop overview"}</h1>
        <p>
          {isDoctor
            ? "Restock your clinic and track deliveries."
            : "Manage your catalogue, stock and deliveries."}
        </p>
        <div className="portal-actions">
          {!isDoctor && (
            <button type="button" onClick={() => onNavigate("books")}>
              Books & billing <ArrowUpRight size={17} />
            </button>
          )}
          <button type="button" onClick={() => onNavigate(isDoctor ? "browse" : "products")}>
            <Icon size={17} />
            {isDoctor ? "Browse products" : "Manage products"}
          </button>
          <button type="button" onClick={() => onNavigate("orders")}>
            {isDoctor ? "My orders" : "View orders"}
            <ArrowUpRight size={17} />
          </button>
        </div>
      </div>
    </header>
  );
}
