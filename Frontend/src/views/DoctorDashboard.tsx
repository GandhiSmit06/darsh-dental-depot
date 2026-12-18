"use client";
import { Requests } from "@/components/counter/Requests";
import { catalogue, normalize } from "@/lib/darsh/search";
import { Voice, Addresses } from "@/components/counter/Convenience";
import { Lists } from "@/components/counter/Lists";
import { Suggestions, similar } from "@/components/counter/Suggestions";
import { MyKhata } from "@/components/counter/Ledger";
import { invoiceReady } from "@/lib/invoice-release";
import { QuietBell } from "@/components/dashboard/QuietBell";
import { DispatchCard } from "@/components/dashboard/DispatchCards";
import { visiblePoll } from "@/lib/visiblePoll";
import { SectionBanner } from "@/components/dashboard/SectionBanner";
import { PortalWelcome } from "@/components/dashboard/PortalWelcome";
import { usePages } from "@/components/dashboard/usePages";

import { ProfileSettings } from "@/components/dashboard/ProfileSettings";
import { RedirectTo } from "@/components/RedirectTo";
import { memo, useDeferredValue, useState, useEffect, useCallback, useRef, useMemo } from "react";
import { AccessDenied } from "@/components/dashboard/AccessDenied";
import {
  Search,
  SlidersHorizontal,
  Mic,
  ListChecks,
  LayoutDashboard,
  ShoppingCart,
  Heart,
  ShoppingBag,
  Bell,
  Settings,
  Package,
  CheckCircle2,
  Truck,
  Plus,
  Minus,
  Trash2,
  Loader2,
  Phone,
  MapPin,
  Clock,
  Sparkles,
  RefreshCw,
  Banknote,
  CreditCard,
  ShieldCheck,
  Building,
  QrCode,
  Smartphone,
  Landmark,
  Check,
  ChevronRight,
  FileText,
  MessageSquare,
} from "lucide-react";
import { DashboardLayout, type NavItem } from "@/components/dashboard/DashboardLayout";
import { StatCard, StatusBadge } from "@/components/dashboard/widgets";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PaymentPicker } from "@/components/dashboard/PaymentPicker";
import { usePayee } from "@/components/dashboard/Settlement";
import { choiceLabels, checkoutTerms, type CheckoutChoice } from "@/lib/delivery-payment";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";

import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { ProductCard } from "@/components/site/ProductCard";
import { toast } from "sonner";
import { useAuth } from "@/lib/auth-context";
import { notificationService, type AppNotification } from "@/lib/notifications";
import { openRazorpayCheckout } from "@/lib/razorpay";
import { InvoiceModal } from "@/components/invoice/InvoiceModal";
import { ClinicalLoader } from "@/components/ui/ClinicalLoader";
import type { InvoiceOrderData } from "@/components/invoice/TallyGstInvoice";
import { DEPOT_PHONE, openDoctorSupportWhatsApp, openWhatsApp } from "@/lib/whatsapp";
import {
  doctorApi,
  productsApi,
  type DoctorProfile,
  type DoctorStats,
  type DoctorCartItem,
  type DoctorWishlistItem,
  type DoctorActiveOrder,
  type DoctorOrderHistoryItem,
  type ProductResponse,
} from "@/lib/api";

const items: NavItem[] = [
  { key: "dashboard", label: "Overview", icon: LayoutDashboard },
  { key: "cart", label: "Cart", icon: ShoppingCart },
  { key: "requests", label: "Product requests", icon: Package },
  { key: "wishlist", label: "Wishlist", icon: Heart },
  { key: "orders", label: "Orders", icon: ShoppingBag },
  { key: "invoices", label: "Invoices & GST", icon: FileText },
  { key: "settings", label: "Clinic Profile", icon: Settings },
  { key: "browse", label: "Browse Products", icon: Package },
  { key: "notifications", label: "Notifications", icon: Bell },
];

// ─── Shared loading / error / empty helpers ─────────────────────────────────

function LoadingSpinner({ label }: { label?: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-muted-foreground gap-2">
      <Loader2 className="h-8 w-8 animate-spin" />
      {label && <span className="text-sm">{label}</span>}
    </div>
  );
}

function ErrorBanner({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center py-16 gap-3 text-muted-foreground">
      <p className="text-sm">Failed to load data. Please try again.</p>
      <Button variant="outline" size="sm" onClick={onRetry}>
        Retry
      </Button>
    </div>
  );
}

function EmptyBanner({ label, icon: Icon = Package }: { label: string; icon?: typeof Package }) {
  return (
    <div className="flex flex-col gap-3 items-center justify-center py-16 text-muted-foreground">
      <span className="empty-symbol rounded-full bg-primary/10 p-4 text-primary">
        <Icon aria-hidden="true" />
      </span>
      <p className="text-sm">{label}</p>
    </div>
  );
}

// ─── Generic fetch hook ─────────────────────────────────────────────────────

function useApiData<T>(fetcher: () => Promise<{ data: T } | { products: T }>) {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const fetcherRef = useRef(fetcher);
  useEffect(() => {
    fetcherRef.current = fetcher;
  }, [fetcher]);

  const running = useRef(0);
  const load = useCallback(async (isSilent = false) => {
    if (isSilent && running.current) return;
    running.current++;
    if (!isSilent) setLoading(true);
    setError(false);
    try {
      const res = await fetcherRef.current();
      setData("data" in res ? res.data : (res as any).products);
    } catch {
      setError(true);
    } finally {
      running.current--;
      if (!isSilent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    load(false);
  }, [load]);

  const silentRetry = useCallback(() => load(true), [load]);

  return { data, loading, error, retry: load, silentRetry, mutate: setData };
}

// ─── Main layout ────────────────────────────────────────────────────────────

export default function DoctorDashboard() {
  const [active, setActive] = useState("dashboard");
  const [initialQty, setInitialQty] = useState(1);
  const [seed, seedRequest] = useState<string>();
  useEffect(() => {
    function jump(e: Event) {
      const { tab, seed, qty } = (e as CustomEvent).detail;
      if (tab === "request-new") {
        seedRequest(seed || "");
        setInitialQty(qty || 1);
      }
      if (tab === "request-new" || items.some((i) => i.key === tab)) {
        setActive(tab);
        window.scrollTo(0, 0);
      }
    }
    window.addEventListener("darsh-go", jump);
    return () => window.removeEventListener("darsh-go", jump);
  }, []);

  useEffect(() => {
    const tab = new URLSearchParams(window.location.search).get("tab");
    if (tab === "cart" || tab === "invoices" || tab === "orders") setActive(tab);
  }, []);
  const { user, isAuthenticated, isLoading: authLoading } = useAuth();

  if (authLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <ClinicalLoader
          size="lg"
          text="Loading Doctor Portal..."
          subtext="Syncing practice inventory & orders"
        />
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <RedirectTo
        href={
          active === "cart" ? "/login?redirect=%2Fdoctor%3Ftab%3Dcart" : "/login?redirect=%2Fdoctor"
        }
      />
    );
  }

  if (user && user.role !== "doctor") {
    return <AccessDenied requiredRole="Doctor" currentRole={user.role} />;
  }

  return (
    <DashboardLayout
      title="Doctor"
      role="Doctor"
      items={items}
      active={active}
      onChange={setActive}
    >
      {active === "dashboard" && <Overview onNavigate={setActive} />}
      {active === "browse" && (
        <Browse
          request={(value) => {
            setInitialQty(1);
            seedRequest(value);
            setActive("request-new");
          }}
        />
      )}
      {(active === "requests" || active === "request-new") && user && (
        <Requests
          key={active + (seed || "") + initialQty}
          initialQty={initialQty}
          uid={user._id}
          seed={active === "request-new" ? seed : undefined}
          go={setActive}
        />
      )}
      {active === "cart" && <CartSection onNavigateToOrders={() => setActive("orders")} />}
      {active === "wishlist" && <Wishlist />}
      {(active === "orders" || active === "invoices") && (
        <OrdersSection key={active} invoicesOnly={active === "invoices"} />
      )}
      {active === "notifications" && <NotificationsSection onNavigate={setActive} />}
      {active === "settings" && <ProfileSettings />}
    </DashboardLayout>
  );
}

// ─── Mapping ProductResponse to ProductCard props ───────────────────────────

function mapToProductCardProps(p: ProductResponse | DoctorWishlistItem) {
  return {
    id: "productId" in p ? p.productId : p._id,
    name: p.name,
    sku: "sku" in p ? p.sku : undefined,
    brand: p.brand,
    category: "category" in p ? p.category : "",
    price: "sellingPrice" in p ? p.sellingPrice : p.price,
    discountPrice: "discountPrice" in p ? p.discountPrice : undefined,
    stock: p.stock,
    rating: p.rating,
    reviewCount: p.reviewCount,
    description: "description" in p ? p.description : "",
    image: "images" in p ? (Array.isArray(p.images) ? p.images[0] || "" : "") : p.imageUrl || "",
  };
}

// ─── PAGE 1: Dashboard ──────────────────────────────────────────────────────

function Overview({ onNavigate }: { onNavigate: (tab: string) => void }) {
  const orders = useApiData<DoctorOrderHistoryItem[]>(doctorApi.getOrderHistory);
  const profile = useApiData<DoctorProfile>(doctorApi.getProfile);
  const stats = useApiData<DoctorStats>(doctorApi.getStats);
  const { user } = useAuth();
  const [adding, setAdding] = useState<string | null>(null);
  const stages = ["pending", "processing", "shipped", "delivered"];
  const stageLabels = ["Order placed", "Packed", "Out for delivery", "Delivered"];
  const history = orders.data ?? [];
  const active = history.find((order) => stages.slice(0, 3).includes(order.status.toLowerCase()));
  const currentStage = active ? stages.indexOf(active.status.toLowerCase()) : -1;
  const reorderItems = Array.from(
    new Map(
      history
        .filter((order) => order.status === "delivered")
        .flatMap((order) => order.items ?? [])
        .reverse()
        .filter((item) => item.productId)
        .map((item) => [item.productId, item]),
    ).values(),
  )
    .reverse()
    .slice(0, 4);
  const refreshOrders = orders.silentRetry;

  useEffect(() => {
    return visiblePoll(refreshOrders, 10000);
  }, [refreshOrders]);

  async function reorder(productId: string) {
    setAdding(productId);
    try {
      await doctorApi.addToCart(productId, 1);
      toast.success("Added to your clinic cart");
      await stats.retry();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn’t add this material");
    } finally {
      setAdding(null);
    }
  }

  return (
    <div className="space-y-6">
      <PortalWelcome
        doctor={profile.data?.name || user?.fullName || "Doctor"}
        clinic={profile.data?.clinicName || undefined}
        onNavigate={onNavigate}
      />
      {stats.loading ? (
        <LoadingSpinner />
      ) : stats.error ? (
        <ErrorBanner onRetry={stats.retry} />
      ) : (
        stats.data && (
          <div className="depot-dash-stats">
            <StatCard
              label="Total depot spend"
              value={stats.data.totalSpent}
              prefix="₹"
              icon={ShoppingBag}
            />
            <StatCard label="Active orders" value={stats.data.activeOrders} icon={Package} />
            <StatCard label="Wishlist items" value={stats.data.wishlistCount} icon={Heart} />
            <StatCard label="Cart items" value={stats.data.cartItems} icon={ShoppingCart} />
          </div>
        )
      )}
      <div className="depot-dash-overview">
        <div className="space-y-4">
          <section className="depot-panel">
            <div className="depot-panel-heading">
              <h2>{active ? `Live order · ${active.orderId}` : "Live order tracking"}</h2>
              {active && <StatusBadge status={active.status} />}
            </div>
            {orders.loading ? (
              <LoadingSpinner />
            ) : orders.error ? (
              <ErrorBanner onRetry={orders.retry} />
            ) : active ? (
              <ol className="depot-tracker">
                {stageLabels.map((label, index) => (
                  <li
                    key={label}
                    data-reached={index <= currentStage}
                    aria-current={index === currentStage ? "step" : undefined}
                  >
                    <span>{index <= currentStage ? <Check size={14} /> : index + 1}</span>
                    {label}
                  </li>
                ))}
              </ol>
            ) : (
              <p className="text-sm text-muted-foreground">You have no orders in progress.</p>
            )}
          </section>
          <section className="depot-panel">
            <div className="depot-panel-heading">
              <h2>Recent orders</h2>
              <button className="depot-text-link" onClick={() => onNavigate("orders")}>
                View all
              </button>
            </div>
            {orders.loading ? (
              <LoadingSpinner />
            ) : orders.error ? (
              <ErrorBanner onRetry={orders.retry} />
            ) : history.length ? (
              <ul className="divide-y divide-border">
                {history.slice(0, 4).map((order) => (
                  <li
                    key={order.orderId}
                    className="flex flex-wrap items-center justify-between gap-2 py-3"
                  >
                    <div>
                      <strong className="text-sm">{order.orderId}</strong>
                      <p className="text-xs text-muted-foreground">{order.date}</p>
                    </div>
                    <StatusBadge status={order.status} />
                    <span className="text-sm">₹{order.total.toLocaleString("en-IN")}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">Your recent orders will appear here.</p>
            )}
          </section>
        </div>
        <section className="depot-panel">
          <div className="depot-panel-heading">
            <h2>Quick reorder</h2>
            <button className="depot-text-link" onClick={() => onNavigate("orders")}>
              History
            </button>
          </div>
          {orders.loading ? (
            <LoadingSpinner />
          ) : orders.error ? (
            <ErrorBanner onRetry={orders.retry} />
          ) : reorderItems.length ? (
            <ul className="divide-y divide-border">
              {reorderItems.map((item) => (
                <li key={item.productId} className="flex items-center justify-between gap-3 py-3">
                  <a
                    className="text-sm font-semibold hover:underline"
                    href={`/products/${encodeURIComponent(item.productId!)}`}
                  >
                    {item.name}
                  </a>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={adding !== null}
                    className="shrink-0 rounded-full"
                    onClick={() => void reorder(item.productId!)}
                  >
                    {adding === item.productId ? "Adding…" : "Add"}
                  </Button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">
              Materials from delivered orders will appear here.
            </p>
          )}
          <Button
            className="mt-4 w-full rounded-full"
            onClick={() => onNavigate(reorderItems.length ? "cart" : "browse")}
          >
            {reorderItems.length ? "Open clinic cart" : "Browse materials"}
          </Button>
        </section>
      </div>
    </div>
  );
}

const BrowseCard = memo(function BrowseCard({ p }: { p: ProductResponse }) {
  return (
    <ProductCard
      product={mapToProductCardProps(p)}
      onAdd={async () => {
        try {
          await doctorApi.addToCart(p._id, 1);
          toast.success(`${p.name} added to cart`);
        } catch {
          toast.error("Failed to add to cart");
        }
      }}
      onWishlist={async () => {
        try {
          await doctorApi.addToWishlist(p._id);
          toast.success("Added to wishlist");
        } catch {
          toast.error("Failed to add to wishlist");
        }
      }}
    />
  );
});
function Browse({ request }: { request: (value: string) => void }) {
  const {
    data: products,
    loading,
    error,
    retry,
  } = useApiData<ProductResponse[]>(() => productsApi.getProducts());

  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [available, setAvailable] = useState(false);
  const [sort, setSort] = useState("");
  const categories = useMemo(
    () => Array.from(new Set((products || []).map((p) => p.category).filter(Boolean))).sort(),
    [products],
  );
  const index = useMemo(
    () => (products || []).map((p) => [p.name, p.brand, p.category, p.sku].join(" ").toLowerCase()),
    [products],
  );
  const ranked = useMemo(() => catalogue(products || []), [products]);
  const deferredSearch = useDeferredValue(search);
  const matches = useMemo(() => {
    const term = deferredSearch.trim().toLowerCase();
    const rows = ranked(term).filter(
      (p) => (!available || p.stock > 0) && (!category || p.category === category),
    );
    if (sort)
      rows.sort(
        (a, b) =>
          ((a.price ?? a.sellingPrice) - (b.price ?? b.sellingPrice)) * (sort === "asc" ? 1 : -1),
      );
    return rows;
  }, [ranked, deferredSearch, available, category, sort]);
  const suggestion = useMemo(() => {
    if (matches.length) return "";
    const base = normalize(deferredSearch)
      .replace(/\b(?:shade )?[abcd][1-4]\b/, "")
      .trim();
    if (base && base !== normalize(deferredSearch) && ranked(base).length) return base;
    return similar(deferredSearch, index);
  }, [matches.length, deferredSearch, index, ranked]);
  const page = usePages(matches, JSON.stringify([deferredSearch, category, available, sort]));
  const [panel, setPanel] = useState("");
  const filterCount = Number(!!category) + Number(!!sort) + Number(available);
  function pick(term: string) {
    setSearch(term);
    setCategory("");
    setAvailable(false);
    setPanel("");
  }
  return (
    <div className="space-y-3 clinic-browse">
      <h1 className="sr-only">Browse products</h1>
      <div className="portal-filters">
        <div className="photo-input">
          <Search aria-hidden size={19} />
          <Input
            type="search"
            aria-label="Search products"
            placeholder="Product, brand or SKU"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <button
            type="button"
            data-photo-search=""
            aria-label="Search by photo"
            title="Search by photo"
            aria-haspopup="dialog"
          />
        </div>
        <div className="browse-actions">
          {[
            { id: "filters", icon: SlidersHorizontal, label: "Filters" },
            { id: "voice", icon: Mic, label: "Voice" },
            { id: "lists", icon: ListChecks, label: "Lists & recent" },
          ].map(({ id, icon: Icon, label }) => (
            <button
              type="button"
              key={id}
              aria-expanded={panel === id}
              aria-controls={"browse-" + id}
              onClick={() => setPanel(panel === id ? "" : id)}
            >
              <Icon size={16} aria-hidden />
              {label}
              {id === "filters" && filterCount > 0 && " (" + filterCount + ")"}
            </button>
          ))}
        </div>
        <div id="browse-filters" hidden={panel !== "filters"}>
          <div className="browse-options">
            <select
              aria-label="Category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            >
              <option value="">All categories</option>
              {categories.map((c) => (
                <option value={c} key={c}>
                  {c}
                </option>
              ))}
            </select>
            <select
              aria-label="Sort products"
              value={sort}
              onChange={(e) => setSort(e.target.value)}
            >
              <option value="">Newest first</option>
              <option value="asc">Price ↑</option>
              <option value="desc">Price ↓</option>
            </select>
            <label>
              <input
                type="checkbox"
                checked={available}
                onChange={(e) => setAvailable(e.target.checked)}
              />
              In stock
            </label>
            <button
              type="button"
              className="text-sm font-semibold"
              onClick={() => {
                setCategory("");
                setSort("");
                setAvailable(false);
              }}
            >
              Reset filters
            </button>
            <button
              type="button"
              className="rounded-full bg-primary text-primary-foreground font-semibold text-sm"
              onClick={() => setPanel("")}
            >
              Show results
            </button>
          </div>
        </div>
        <div id="browse-voice" hidden={panel !== "voice"}>
          {panel === "voice" && (
            <Voice
              write={(term) => {
                setSearch(term);
                setPanel("");
              }}
            />
          )}
        </div>
        <div id="browse-lists" className="space-y-2" hidden={panel !== "lists"}>
          {products && (
            <>
              <Lists products={products} />
              <Suggestions goods={products} select={pick} />
            </>
          )}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <h2 aria-live="polite" className="font-heading font-semibold text-lg">
          {loading || error
            ? "Products"
            : matches.length.toLocaleString("en-IN") +
              (matches.length === 1 ? " product" : " products")}
        </h2>
        <button type="button" className="rq-link" onClick={() => request(search.trim())}>
          <Plus size={15} />
          Request item
        </button>
        {(search || filterCount > 0) && (
          <button
            type="button"
            className="ml-auto text-sm font-medium underline underline-offset-4"
            onClick={() => {
              pick("");
              setSort("");
            }}
          >
            Clear all
          </button>
        )}
      </div>
      {suggestion && (
        <Button variant="outline" onClick={() => pick(suggestion)}>
          Did you mean {suggestion}?
        </Button>
      )}
      {loading ? (
        <LoadingSpinner label="Loading products..." />
      ) : error ? (
        <ErrorBanner onRetry={retry} />
      ) : !page.rows.length ? (
        <div className="rq rq-panel rq-empty">
          <Package />
          <strong>No products found</strong>
          <button className="rq-main" onClick={() => request(search.trim())}>
            Ask the shop to find it <ChevronRight />
          </button>
        </div>
      ) : (
        <div className="browse-results grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {page.rows.map((p) => (
            <BrowseCard key={p._id} p={p} />
          ))}
        </div>
      )}
      {page.controls}
    </div>
  );
}

// ─── PAGE 3: Cart ───────────────────────────────────────────────────────────

function usePaymentAvailable() {
  const [enabled, setEnabled] = useState(false);
  useEffect(() => {
    fetch("/api/create-razorpay-order", { cache: "no-store" })
      .then((r) => r.json())
      .then((data) => setEnabled(data.available === true))
      .catch(() => setEnabled(false));
  }, []);
  return enabled;
}
async function payForOrder(
  id: string,
  orderNumber: string,
  name: string,
  email: string,
  phone: string,
  refresh: () => void,
) {
  try {
    const { data } = await doctorApi.createRazorpayOrder(id);
    await openRazorpayCheckout({
      amount: data.amount / 100,
      keyId: data.keyId,
      orderNumber,
      dbOrderId: id,
      razorpayOrderId: data.razorpayOrderId,
      customerName: name,
      customerEmail: email,
      customerPhone: phone,
      onSuccess: async (payment) => {
        try {
          await doctorApi.verifyRazorpayPayment({ orderId: id, ...payment });
          toast.success("Payment verified");
        } catch {
          toast.error(
            "Contact the depot before paying again. Payment reference " + payment.razorpayPaymentId,
          );
        }
        refresh();
      },
      onDismiss: () => {
        toast.info("Your order is saved in Orders.");
        refresh();
      },
      onFailure: (message) => {
        toast.error(message);
        refresh();
      },
    });
  } catch (error) {
    toast.error(error instanceof Error ? error.message : "Payment unavailable");
    refresh();
  }
}
function CartSection({ onNavigateToOrders }: { onNavigateToOrders?: () => void }) {
  const {
    data: cart,
    loading,
    error,
    retry,
    mutate,
  } = useApiData<DoctorCartItem[]>(doctorApi.getCart);
  const [isCheckingOut, setIsCheckingOut] = useState(false);
  const { user } = useAuth();
  const profileData = useApiData<DoctorProfile>(doctorApi.getProfile);
  const [showCheckoutModal, setShowCheckoutModal] = useState(false);

  const updateQuantity = async (id: string, qty: number, maxStock?: number) => {
    if (maxStock !== undefined && qty > maxStock) {
      toast.warning(`Only ${maxStock} unit(s) available in depot stock`);
      return;
    }
    try {
      const res = await doctorApi.updateCartItem(id, qty);
      mutate(res.data);
    } catch (err: any) {
      toast.error(err.message || "Failed to update cart");
    }
  };

  const removeItem = async (id: string) => {
    try {
      const res = await doctorApi.removeFromCart(id);
      mutate(res.data);
      toast.success("Item removed from cart");
    } catch {
      toast.error("Failed to remove item");
    }
  };

  // Address & Payment state
  const [clinicName, setClinicName] = useState("");
  const [contactName, setContactName] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [streetAddress, setStreetAddress] = useState("");
  const [landmark, setLandmark] = useState("");
  const [pincode, setPincode] = useState("");
  const [gstin, setGstin] = useState("");
  const online = usePaymentAvailable();
  const [choice, setChoice] = useState<CheckoutChoice>("cash");
  const payee = usePayee();
  const { paymentMethod, collection, plan } = checkoutTerms(choice);
  const [slot, chooseSlot] = useState(""),
    [defaultClinic, makeDefault] = useState(false);
  const [deliveryNotes, setDeliveryNotes] = useState("");

  useEffect(() => {
    if (profileData.data) {
      if (profileData.data.clinicName) setClinicName(profileData.data.clinicName);
      if (profileData.data.name) setContactName(profileData.data.name);
      if (profileData.data.phone) setContactPhone(profileData.data.phone);
      if (profileData.data.address) setStreetAddress(profileData.data.address);
    }
  }, [profileData.data]);

  const total = cart?.reduce((sum, item) => sum + item.price * item.quantity, 0) || 0;

  const handleOpenCheckout = () => {
    if (!cart?.length) {
      toast.error("Your cart is empty. Add products before checking out.");
      return;
    }
    if (cart.some((i) => i.quantity > (i.stock ?? 0)))
      return toast.error("Review the highlighted stock changes first.");
    setShowCheckoutModal(true);
  };

  const handleProcessOrder = async () => {
    if (isCheckingOut) return;
    if (!streetAddress.trim()) {
      toast.error("Please enter your clinic street address in Vadodara");
      return;
    }
    if (!contactName.trim() && !clinicName.trim())
      return toast.error("Enter a doctor or clinic name.");
    if (!/^(?:\+?91)?[6-9]\d{9}$/.test(contactPhone.replace(/[\s-]/g, "")))
      return toast.error("Enter a valid mobile number.");
    if (!/^[1-9]\d{5}$/.test(pincode.trim())) return toast.error("Enter your six-digit PIN code.");
    if (gstin && !/^24[A-Z]{5}\d{4}[A-Z][A-Z0-9]Z[A-Z0-9]$/.test(gstin))
      return toast.error("Check the Gujarat GSTIN or leave it blank.");
    setIsCheckingOut(true);

    try {
      // 1. Submit order with address & payment method
      const res = await doctorApi.placeOrder({
        address: {
          clinicName: clinicName.trim() || undefined,
          collection,
          plan,
          contactName: contactName.trim() || undefined,
          contactPhone: contactPhone.trim(),
          street: streetAddress.trim(),
          landmark: landmark.trim() || undefined,
          city: "Vadodara",
          state: "Gujarat",
          pincode: pincode.trim(),
          gstin: gstin || undefined,
        },
        paymentMethod,
        reviewedItems: cart || [],
        notes:
          [slot && "Requested delivery · " + slot, deliveryNotes.trim()]
            .filter(Boolean)
            .join(" · ") || undefined,
      });

      // Only change the default clinic when explicitly selected.
      if (defaultClinic)
        doctorApi
          .updateProfile({
            clinicName: clinicName.trim() || undefined,
            address: streetAddress.trim(),
            phone: contactPhone.trim(),
          })
          .catch(() => {});

      // 2. If Cash on Delivery
      if (paymentMethod === "cod") {
        toast.success(
          plan === "later"
            ? "Pay Later requested. Track approval in Orders."
            : plan === "direct"
              ? "Order placed. Open Orders to pay and submit your UPI reference."
              : `🎉 Order ${res.data.orderId} confirmed. Pay by ${collection === "upi" ? "UPI" : "cash"} on delivery.`,
        );
        mutate([]);
        setShowCheckoutModal(false);
        if (onNavigateToOrders) onNavigateToOrders();
        return;
      }

      // 3. Real Razorpay Standard Checkout SDK
      setShowCheckoutModal(false);

      mutate([]);
      await payForOrder(
        res.data.dbOrderId,
        res.data.orderId,
        contactName,
        user?.email || "",
        contactPhone,
        () => onNavigateToOrders?.(),
      );
    } catch (err: any) {
      setShowCheckoutModal(false);
      retry();
      toast.error(err.message || "Failed to initiate checkout");
    } finally {
      setIsCheckingOut(false);
    }
  };

  return (
    <div className="space-y-5">
      <SectionBanner area="Shopping" title="Your cart">
        {cart?.length ? (
          <span className="text-xs text-muted-foreground bg-primary/10 text-primary font-bold px-3 py-1 rounded-full">
            {cart.length} product{cart.length > 1 ? "s" : ""}
          </span>
        ) : null}
      </SectionBanner>

      {loading ? (
        <LoadingSpinner label="Loading cart items..." />
      ) : error ? (
        <ErrorBanner onRetry={retry} />
      ) : !cart?.length ? (
        <EmptyBanner icon={ShoppingBag} label="Your cart is currently empty" />
      ) : (
        <div className="grid lg:grid-cols-3 gap-6">
          <Card className="lg:col-span-2 divide-y divide-border/60 dark:divide-white/10 rounded-3xl overflow-hidden shadow-sm dark:bg-card dark:border-white/10">
            {cart.map((item) => (
              <div
                key={item.cartItemId}
                className="p-4 flex flex-wrap items-center gap-4 hover:bg-muted/20 dark:hover:bg-white/5 transition-colors"
              >
                {item.imageUrl ? (
                  <img
                    src={item.imageUrl}
                    alt={item.name}
                    className="h-16 w-16 rounded-2xl object-cover border dark:border-white/10 shrink-0"
                  />
                ) : (
                  <div className="h-16 w-16 rounded-2xl bg-muted dark:bg-muted grid place-items-center text-muted-foreground dark:text-muted-foreground shrink-0">
                    <Package className="h-6 w-6" />
                  </div>
                )}
                <div className="flex-1 min-w-[130px]">
                  <div className="font-bold text-sm text-foreground">{item.name}</div>
                  {item.quantity > (item.stock ?? 0) && (
                    <p className="text-sm text-destructive">
                      Only {item.stock || 0} available. Update or remove.
                    </p>
                  )}
                  <div className="text-xs text-muted-foreground dark:text-muted-foreground">
                    {item.brand}
                  </div>
                  <div className="text-xs font-semibold text-primary dark:text-primary mt-1">
                    ₹{item.price.toFixed(2)} each
                  </div>
                </div>
                <div className="flex flex-col items-end gap-1">
                  <div className="flex items-center border dark:border-white/10 rounded-xl bg-background dark:bg-muted shadow-2xs overflow-hidden">
                    <button
                      className="px-2.5 py-1.5 hover:bg-muted dark:hover:bg-card text-muted-foreground dark:text-muted-foreground hover:text-foreground dark:hover:text-foreground transition-colors disabled:opacity-40"
                      onClick={() =>
                        updateQuantity(item.cartItemId, Math.max(1, item.quantity - 1))
                      }
                      disabled={item.quantity <= 1}
                    >
                      <Minus className="h-3 w-3" />
                    </button>
                    <span className="w-8 text-center text-xs font-bold text-foreground">
                      {item.quantity}
                    </span>
                    <button
                      className="px-2.5 py-1.5 hover:bg-muted dark:hover:bg-card text-muted-foreground dark:text-muted-foreground hover:text-foreground dark:hover:text-foreground transition-colors disabled:opacity-40"
                      onClick={() => updateQuantity(item.cartItemId, item.quantity + 1, item.stock)}
                      disabled={item.stock !== undefined && item.quantity >= item.stock}
                      title={
                        item.stock !== undefined && item.quantity >= item.stock
                          ? `Max stock available (${item.stock})`
                          : undefined
                      }
                    >
                      <Plus className="h-3 w-3" />
                    </button>
                  </div>
                  {item.stock !== undefined && (
                    <span className="text-[10px] text-muted-foreground dark:text-muted-foreground font-medium">
                      Max: {item.stock} in stock
                    </span>
                  )}
                </div>
                <div className="w-24 text-right font-black text-foreground">
                  ₹{(item.price * item.quantity).toFixed(2)}
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  className="text-muted-foreground dark:text-muted-foreground hover:text-destructive"
                  onClick={() => removeItem(item.cartItemId)}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            ))}
          </Card>

          {/* Cart Summary Card */}
          <Card className="p-6 h-fit rounded-3xl shadow-sm border border-border/80 dark:border-white/10 dark:bg-card space-y-4">
            <h3 className="font-bold text-lg text-foreground">Order Summary</h3>
            <div className="space-y-2.5 text-sm">
              <div className="flex justify-between text-muted-foreground dark:text-muted-foreground">
                <span>Subtotal ({cart.length} items)</span>
                <span className="font-semibold text-foreground">₹{total.toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-muted-foreground dark:text-muted-foreground">
                <span className="flex items-center gap-1">
                  <Truck className="h-3.5 w-3.5 text-primary dark:text-primary" /> Vadodara Delivery
                </span>
                <span className="text-emerald-800 dark:text-primary font-bold">FREE</span>
              </div>
              <div className="border-t border-border/60 dark:border-white/10 pt-2.5 flex justify-between font-bold text-base">
                <span className="text-foreground">Total Amount</span>
                <span className="text-primary dark:text-primary font-black">
                  ₹{total.toFixed(2)}
                </span>
              </div>
            </div>

            <Button
              className="w-full rounded-2xl h-12 text-sm font-bold bg-primary hover:bg-primary/90 text-primary-foreground shadow-md shadow-[#12A488]/20 transition-colors"
              onClick={handleOpenCheckout}
            >
              Proceed to Checkout
            </Button>
            <Button
              variant="outline"
              className="w-full rounded-2xl min-h-11"
              disabled={cart.some((line) => line.quantity > (line.stock ?? 0))}
              onClick={() => {
                const lines = cart.map(
                  (line) =>
                    `${line.quantity} × ${line.name} (₹${(line.price * line.quantity).toFixed(2)})`,
                );
                openWhatsApp(
                  DEPOT_PHONE,
                  [
                    "Hello Darsh Dental Depot, please confirm the following order.",
                    ...lines,
                    `Total including GST ₹${total.toFixed(2)}`,
                    clinicName,
                  ]
                    .filter(Boolean)
                    .join("\n"),
                );
              }}
            >
              <MessageSquare size={16} /> Share cart on WhatsApp
            </Button>

            <div className="p-3 rounded-2xl bg-secondary/50 dark:bg-muted border border-border/60 dark:border-white/10 text-[11px] text-muted-foreground dark:text-muted-foreground flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-emerald-800 dark:text-primary shrink-0" />
              <span>100% Genuine Dental Supplies • Direct Dispatch from Shiyabaug Depot</span>
            </div>
          </Card>
        </div>
      )}

      {/* ── Checkout & Address Dialog ── */}
      <Dialog
        open={showCheckoutModal}
        onOpenChange={(open) => {
          if (!isCheckingOut) setShowCheckoutModal(open);
        }}
      >
        <DialogContent
          className="depot-checkout w-[min(96vw,40rem)] max-w-none gap-0 p-0 overflow-hidden rounded-3xl sm:rounded-3xl"
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            e.currentTarget instanceof HTMLElement && e.currentTarget.focus();
          }}
        >
          <DialogHeader className="checkout-head text-left">
            <DialogTitle className="flex items-center gap-3 text-xl font-heading">
              <span className="choice-icon">
                <Truck size={22} />
              </span>
              Clinic checkout
            </DialogTitle>
            <DialogDescription>Vadodara delivery · GST included</DialogDescription>
          </DialogHeader>
          <div className="checkout-scroll">
            <fieldset disabled={isCheckingOut} className="min-w-0 space-y-5">
              <section>
                <h3 className="mb-3 flex gap-2 items-center font-heading font-semibold">
                  <MapPin size={18} />
                  Delivery details
                </h3>
                <Addresses
                  apply={(a) => {
                    setClinicName(a.clinicName || "");
                    setStreetAddress(a.street || "");
                    setPincode(a.pincode || "");
                    setLandmark(a.landmark || "");
                    setGstin(a.gstin || "");
                    setContactPhone(a.contactPhone || "");
                    setContactName(a.contactName || "");
                    makeDefault(false);
                  }}
                />
                <div className="checkout-fields">
                  <label>
                    Doctor or billing contact
                    <Input
                      autoComplete="name"
                      value={contactName}
                      onChange={(e) => setContactName(e.target.value)}
                      placeholder="Full name"
                    />
                  </label>
                  <label>
                    Clinic or hospital
                    <Input
                      autoComplete="organization"
                      value={clinicName}
                      onChange={(e) => setClinicName(e.target.value)}
                      placeholder="Clinic name"
                    />
                  </label>
                  <label>
                    Mobile number *
                    <Input
                      required
                      type="tel"
                      autoComplete="tel"
                      value={contactPhone}
                      onChange={(e) => setContactPhone(e.target.value)}
                      placeholder="10-digit number"
                    />
                  </label>
                  <label>
                    PIN code *
                    <Input
                      required
                      autoComplete="postal-code"
                      value={pincode}
                      onChange={(e) => setPincode(e.target.value)}
                      inputMode="numeric"
                      maxLength={6}
                      placeholder="6 digits"
                    />
                  </label>
                  <label className="col-span-full">
                    Clinic address *
                    <textarea
                      required
                      autoComplete="street-address"
                      rows={2}
                      value={streetAddress}
                      onChange={(e) => setStreetAddress(e.target.value)}
                      placeholder="Floor, building, street and area"
                    />
                  </label>
                  <label>
                    Landmark
                    <Input
                      value={landmark}
                      onChange={(e) => setLandmark(e.target.value)}
                      placeholder="Nearby landmark"
                    />
                  </label>
                  <label>
                    GSTIN (optional)
                    <Input
                      value={gstin}
                      maxLength={15}
                      onChange={(e) => setGstin(e.target.value.trim().toUpperCase())}
                      placeholder="15 characters"
                    />
                  </label>
                  <label className="col-span-full">
                    Delivery preference
                    <select
                      value={slot}
                      onChange={(e) => chooseSlot(e.target.value)}
                      className="w-full rounded-xl bg-card p-3"
                    >
                      <option value="">As soon as available</option>
                      {["10 am – 1 pm", "1 pm – 5 pm", "5 pm – 8 pm", "Urgent · Please call"].map(
                        (t) => (
                          <option key={t}>{t}</option>
                        ),
                      )}
                    </select>
                    <small>Subject to shop confirmation</small>
                  </label>
                  <label className="col-span-full">
                    <input
                      type="checkbox"
                      checked={defaultClinic}
                      onChange={(e) => makeDefault(e.target.checked)}
                    />{" "}
                    Update my profile’s clinic, street and phone
                  </label>
                  <label className="col-span-full">
                    Delivery instructions (optional)
                    <Input
                      value={deliveryNotes}
                      onChange={(e) => setDeliveryNotes(e.target.value)}
                      placeholder="e.g. Call when you arrive"
                    />
                  </label>
                </div>
              </section>
              <PaymentPicker
                total={total}
                direct={!!payee}
                choice={choice}
                online={online}
                onChange={setChoice}
              />
            </fieldset>
          </div>
          <div className="checkout-actions">
            <div aria-live="polite">
              <button
                type="button"
                className="block cursor-pointer text-xs text-primary underline underline-offset-4 mb-1"
                aria-label={`Change payment method, currently ${choiceLabels[choice]}`}
                disabled={isCheckingOut}
                onClick={(e) => {
                  const input = e.currentTarget
                    .closest("[role=dialog]")
                    ?.querySelector<HTMLInputElement>("input[name=payment]:checked");
                  input?.focus({ preventScroll: true });
                  input?.closest("fieldset")?.scrollIntoView({
                    block: "center",
                    behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
                      ? "instant"
                      : "smooth",
                  });
                }}
              >
                {choiceLabels[choice]}
              </button>
              <strong className="text-xl tabular-nums">
                ₹
                {total.toLocaleString("en-IN", {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                })}
              </strong>
            </div>
            <Button
              disabled={isCheckingOut}
              onClick={handleProcessOrder}
              className="rounded-full h-12 px-5 font-semibold"
            >
              {isCheckingOut ? (
                <>
                  <Loader2 className="animate-spin" />
                  Processing…
                </>
              ) : choice === "razorpay" ? (
                <>
                  <CreditCard />
                  Pay online
                </>
              ) : (
                <>
                  {choice === "upi" || choice === "direct" ? <QrCode /> : <Banknote />}
                  {choice === "later"
                    ? "Request order"
                    : choice === "direct"
                      ? "Order & pay"
                      : "Place order"}
                </>
              )}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

// ─── PAGE 4: Wishlist ───────────────────────────────────────────────────────

function Wishlist() {
  const {
    data: wishlist,
    loading,
    error,
    retry,
  } = useApiData<DoctorWishlistItem[]>(doctorApi.getWishlist);

  return (
    <div className="space-y-5">
      <SectionBanner area="Saved" title="Wishlist" />
      {loading ? (
        <LoadingSpinner label="Loading wishlist..." />
      ) : error ? (
        <ErrorBanner onRetry={retry} />
      ) : !wishlist?.length ? (
        <EmptyBanner icon={Heart} label="Wishlist is empty" />
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {wishlist.map((p) => (
            <ProductCard
              key={p.wishlistItemId}
              product={mapToProductCardProps(p)}
              onAdd={async () => {
                try {
                  await doctorApi.addToCart(p.productId, 1);
                  toast.success(`${p.name} added to cart`);
                } catch {
                  toast.error("Failed to add to cart");
                }
              }}
              onWishlist={async () => {
                try {
                  await doctorApi.removeFromWishlist(p.productId);
                  toast.success("Removed from wishlist");
                  retry(); // Refresh wishlist
                } catch {
                  toast.error("Failed to remove from wishlist");
                }
              }}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function OrdersSection({ invoicesOnly = false }: { invoicesOnly?: boolean }) {
  const online = usePaymentAvailable();
  const { user } = useAuth();
  const history = useApiData<DoctorActiveOrder[]>(doctorApi.getOrderHistory);
  const activeOrder = {
    ...history,
    data: history.data?.find((o) => !["delivered", "cancelled"].includes(o.status)) ?? null,
  };
  const [query, setQuery] = useState("");

  const [group, setGroup] = useState("All");
  const groups = ["All", "Unpaid", "On the way", "Preparing", "Delivered", "Cancelled"];
  const groupFor = (status: string) =>
    status === "shipped"
      ? "On the way"
      : status === "delivered"
        ? "Delivered"
        : status === "cancelled"
          ? "Cancelled"
          : "Preparing";
  const records = history.data
    ?.filter(
      (o) =>
        (!invoicesOnly || invoiceReady(o)) &&
        (group === "All" ||
          (group === "Unpaid" && o.status !== "cancelled" && o.paymentStatus === "pending") ||
          groupFor(o.status) === group) &&
        [
          o.orderId,
          o.status,
          groupFor(o.status),
          o.invoiceNumber,
          ...(o.items || []).map((item) => item.name),
        ]
          .join(" ")
          .toLowerCase()
          .includes(query.trim().toLowerCase()),
    )
    .sort(
      (a, b) =>
        Number(!!b.settlement && b.status !== "cancelled" && b.paymentStatus === "pending") -
          Number(!!a.settlement && a.status !== "cancelled" && a.paymentStatus === "pending") ||
        Number(b.status === "shipped") - Number(a.status === "shipped"),
    );
  const orderPage = usePages(
    records ?? [],
    JSON.stringify([query, group]),
    6,
    "Load more previous orders",
  );
  const [isCanceling, setIsCanceling] = useState(false);
  const [selectedInvoiceOrder, setSelectedInvoiceOrder] = useState<InvoiceOrderData | null>(null);
  const previousStatusRef = useRef<string | null>(null);

  // Real-time asynchronous live polling every 10 seconds (silent background refresh)
  const silentHistory = history.silentRetry;
  useEffect(() => visiblePoll(silentHistory, 10000), [silentHistory]);

  // Trigger real-time notifications on status transition
  useEffect(() => {
    if (activeOrder.data?.status) {
      const current = activeOrder.data.status.toLowerCase();
      if (previousStatusRef.current && previousStatusRef.current !== current) {
        if (current === "processing") {
          toast.info("⚙️ Darsh Dental Depot is now packaging your supplies!");
        } else if (current === "shipped") {
          toast.success("🛵 Out for Delivery! Courier is on the way to your clinic in Vadodara.");
        } else if (current === "delivered") {
          toast.success("🎉 Order delivered successfully to your clinic!");
        }
      }
      previousStatusRef.current = current;
    }
  }, [activeOrder.data?.status]);

  const handleCancelOrder = async (id: string) => {
    if (!confirm("Are you sure you want to cancel this order?")) return;
    setIsCanceling(true);
    try {
      await doctorApi.cancelOrder(id);
      toast.success("Order cancelled successfully");
      activeOrder.mutate(null);
      await history.retry();
    } catch (err: any) {
      toast.error(err.message || "Failed to cancel order");
    } finally {
      setIsCanceling(false);
    }
  };

  const stages = [
    { key: "pending", label: "Order Placed", desc: "Registered at Depot", icon: CheckCircle2 },
    { key: "processing", label: "Preparing Supplies", desc: "Packed at Shiyabaug", icon: Package },
    { key: "shipped", label: "Out for Delivery", desc: "En route in Vadodara", icon: Truck },
    { key: "delivered", label: "Delivered", desc: "Handed over to Clinic", icon: CheckCircle2 },
  ];

  const getProgressWidth = (status?: string) => {
    const s = (status || "pending").toLowerCase();
    switch (s) {
      case "pending":
        return "12%";
      case "processing":
        return "40%";
      case "shipped":
        return "72%";
      case "delivered":
        return "100%";
      default:
        return "0%";
    }
  };

  const isDone = (status: string | undefined, index: number) => {
    const s = (status || "pending").toLowerCase();
    const map: Record<string, number> = { pending: 0, processing: 1, shipped: 2, delivered: 3 };
    return (map[s] || 0) >= index;
  };

  const getStatusHeadline = (status?: string) => {
    const s = (status || "pending").toLowerCase();
    switch (s) {
      case "pending":
        return {
          title: "Order Received — Awaiting Depot Confirmation",
          description:
            "Darsh Dental Depot has received your clinic's request and is preparing the dispatch schedule.",
          color: "text-amber-500",
          badge: "bg-amber-500/10 text-amber-600 border-amber-500/20",
        };
      case "processing":
        return {
          title: "Packaging Supplies at Shiyabaug Depot",
          description:
            "Your materials are being safely inspected, packed, and sanitized for delivery.",
          color: "text-blue-500",
          badge: "bg-blue-500/10 text-blue-600 border-blue-500/20",
        };
      case "shipped":
        return {
          title: "Out for Delivery in Vadodara!",
          description:
            "Your delivery map is on the order card below. It updates when the driver shares GPS.",
          color: "text-emerald-500",
          badge: "bg-emerald-500/10 text-emerald-600 border-emerald-500/20",
        };
      case "delivered":
        return {
          title: "Delivered to Your Clinic! 🎉",
          description:
            "Package safely delivered to your dental clinic. Thank you for choosing Darsh Dental Depot!",
          color: "text-emerald-600",
          badge: "bg-emerald-500/10 text-emerald-700 border-emerald-500/30",
        };
      case "cancelled":
        return {
          title: "Order Cancelled",
          description: "This order was cancelled.",
          color: "text-rose-500",
          badge: "bg-rose-500/10 text-rose-600 border-rose-500/20",
        };
      default:
        return {
          title: "Processing Order",
          description: "Updating order tracking details...",
          color: "text-primary",
          badge: "bg-primary/10 text-primary border-primary/20",
        };
    }
  };

  const orderStatusInfo = getStatusHeadline(activeOrder.data?.status);

  return (
    <div className="space-y-6">
      <SectionBanner
        area={invoicesOnly ? "Billing" : "Fulfilment"}
        title={invoicesOnly ? "Invoices & GST" : "Your orders"}
        description={
          invoicesOnly
            ? "View and print GST invoices for your clinic."
            : "Track deliveries and review past purchases."
        }
      >
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            history.retry();
          }}
          className="text-xs"
        >
          <RefreshCw className="h-3.5 w-3.5 mr-1.5" /> Refresh
        </Button>
      </SectionBanner>

      {!invoicesOnly && history.data && <MyKhata orders={history.data} />}
      {!invoicesOnly &&
        history.data?.some(
          (o) => o.settlement && o.paymentStatus === "pending" && o.status !== "cancelled",
        ) && (
          <button
            className="bill-review text-left w-full"
            onClick={() => {
              setQuery("");
              setGroup("Unpaid");
              document.getElementById("clinicBills")?.scrollIntoView({ block: "center" });
            }}
          >
            <b>View unpaid orders →</b> · Check payment details or submit your UPI reference below.
          </button>
        )}
      {/* Current order and cancellation controls */}
      {!invoicesOnly &&
        (activeOrder.loading && !activeOrder.data ? (
          <LoadingSpinner label="Checking delivery status…" />
        ) : activeOrder.error ? (
          <ErrorBanner onRetry={activeOrder.retry} />
        ) : (
          activeOrder.data && (
            <Card className="overflow-hidden border border-border/80 dark:border-white/10 bg-gradient-to-b from-card via-background to-primary/5 dark:from-card dark:via-background dark:to-background rounded-3xl shadow-lg">
              {/* Top Live Bar */}
              <div className="bg-primary/10 dark:bg-primary/15 px-5 py-3 border-b border-primary/15 dark:border-white/10 flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center gap-2">
                  <span className="relative flex h-2.5 w-2.5">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 dark:bg-primary opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500 dark:bg-primary"></span>
                  </span>
                  <span className="text-xs font-bold text-foreground uppercase tracking-wider">
                    ORDER PROGRESS
                  </span>
                  <span className="text-xs text-muted-foreground dark:text-muted-foreground hidden sm:inline">
                    • Same-Day Vadodara Delivery
                  </span>
                </div>

                <Badge
                  className={`${orderStatusInfo.badge} font-bold text-xs capitalize py-1 px-3`}
                >
                  {activeOrder.data.status}
                </Badge>
              </div>

              <div className="p-6 space-y-6">
                {/* Header with Order ID & Cancel Option */}
                <div className="flex items-start justify-between flex-wrap gap-4">
                  <div>
                    <span className="text-xs font-mono font-bold text-primary dark:text-primary block">
                      ORDER #{activeOrder.data.orderId}
                    </span>
                    <h3
                      className={`text-lg sm:text-xl font-extrabold ${orderStatusInfo.color} mt-0.5`}
                    >
                      {orderStatusInfo.title}
                    </h3>
                    <p className="text-xs text-muted-foreground dark:text-muted-foreground mt-1 max-w-lg">
                      {orderStatusInfo.description}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap justify-end">
                    <div className="text-right mr-2">
                      <div className="text-xs text-muted-foreground dark:text-muted-foreground">
                        {activeOrder.data.itemCount} Items
                      </div>
                      <div className="text-lg font-black text-foreground">
                        ₹{activeOrder.data.total.toFixed(2)}
                      </div>
                    </div>

                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        openDoctorSupportWhatsApp(activeOrder.data!.orderId, user?.fullName)
                      }
                      className="text-xs h-9 font-bold border-emerald-500/30 dark:border-primary/30 text-emerald-700 dark:text-primary hover:bg-emerald-500/10 dark:hover:bg-primary/15 gap-1.5 shadow-xs"
                    >
                      <MessageSquare className="h-3.5 w-3.5 text-emerald-800 dark:text-primary" />
                      WhatsApp
                    </Button>

                    {activeOrder.data.status === "pending" &&
                      activeOrder.data.settlement?.review !== "submitted" &&
                      activeOrder.data.paymentStatus !== "paid" && (
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={isCanceling}
                          onClick={() => handleCancelOrder(activeOrder.data!.id)}
                          className="text-destructive border-destructive/30 hover:bg-destructive/10 text-xs h-9"
                        >
                          {isCanceling ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
                          ) : null}
                          Cancel Order
                        </Button>
                      )}
                  </div>
                </div>

                {/* Stepper Progress Bar */}
                <div className="py-2">
                  <div className="relative flex items-center justify-between max-w-2xl mx-auto">
                    {/* Background line */}
                    <div className="absolute top-5 left-6 right-6 h-1 bg-border/80 dark:bg-white/10 rounded-full" />
                    {/* Active animated fill line */}
                    <div
                      className="absolute top-5 left-6 h-1 bg-gradient-to-r from-primary via-sky-500 to-emerald-500 dark:from-primary dark:to-primary rounded-full transition-all duration-700 ease-out"
                      style={{ width: `calc(${getProgressWidth(activeOrder.data.status)} - 2rem)` }}
                    />

                    {stages.map((s, i) => {
                      const done = isDone(activeOrder.data?.status, i);
                      const isCurrent =
                        (activeOrder.data?.status || "pending").toLowerCase() === s.key;
                      return (
                        <div
                          key={s.key}
                          className="relative flex flex-col items-center gap-2 z-10 text-center w-28"
                        >
                          <div
                            className={`h-11 w-11 rounded-2xl grid place-items-center border-2 transition-all duration-500 ${
                              done
                                ? "bg-gradient-to-br from-primary to-sky-600 dark:from-primary dark:to-primary border-primary dark:border-primary text-white dark:text-primary-foreground shadow-md shadow-primary/20 dark:shadow-primary/20 scale-105"
                                : "bg-card dark:bg-muted border-border dark:border-white/10 text-muted-foreground dark:text-muted-foreground"
                            } ${isCurrent ? "ring-4 ring-primary/20 dark:ring-primary/30 animate-pulse" : ""}`}
                          >
                            <s.icon className="h-5 w-5" />
                          </div>
                          <div>
                            <span
                              className={`text-xs font-bold block ${done ? "text-foreground" : "text-muted-foreground dark:text-muted-foreground"}`}
                            >
                              {s.label}
                            </span>
                            <span className="text-[10px] text-muted-foreground dark:text-muted-foreground leading-tight hidden sm:block">
                              {s.desc}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Shop Depot Contact & Destination Info Card */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-border/60 dark:border-white/10">
                  <div className="p-3.5 rounded-2xl bg-muted/40 dark:bg-muted border border-border/60 dark:border-white/10 flex items-start gap-3">
                    <div className="h-9 w-9 rounded-xl bg-primary/10 dark:bg-primary/15 text-primary dark:text-primary grid place-items-center shrink-0">
                      <MapPin className="h-4 w-4" />
                    </div>
                    <div className="text-xs">
                      <span className="font-bold text-foreground block">Dispatched From:</span>
                      <p className="text-muted-foreground dark:text-muted-foreground">
                        Darsh Dental Depot, Shiyabaug, Vadodara
                      </p>
                      <p className="text-[11px] text-muted-foreground dark:text-muted-foreground mt-0.5">
                        Vraj Vihar Complex, Char Rasta
                      </p>
                    </div>
                  </div>

                  <div className="p-3.5 rounded-2xl bg-muted/40 dark:bg-muted border border-border/60 dark:border-white/10 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="h-9 w-9 rounded-xl bg-emerald-500/10 dark:bg-primary/15 text-emerald-800 dark:text-primary grid place-items-center shrink-0">
                        <Phone className="h-4 w-4" />
                      </div>
                      <div className="text-xs">
                        <span className="font-bold text-foreground block">Have a Question?</span>
                        <p className="text-muted-foreground dark:text-muted-foreground">
                          Direct Depot Helpline
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          openDoctorSupportWhatsApp(activeOrder.data!.orderId, user?.fullName)
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 dark:bg-primary dark:hover:bg-primary/90 text-white dark:text-primary-foreground font-bold text-xs shadow-xs transition-colors"
                      >
                        <MessageSquare className="h-3 w-3" /> WhatsApp
                      </button>
                      <a
                        href="tel:+919727076119"
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-primary hover:bg-primary/90 dark:bg-card dark:border dark:border-white/15 dark:text-foreground font-bold text-xs shadow-xs transition-colors"
                      >
                        <Phone className="h-3 w-3" /> Call
                      </a>
                    </div>
                  </div>
                </div>

                {/* Items inside this order breakdown */}
                {activeOrder.data.products && activeOrder.data.products.length > 0 && (
                  <div className="space-y-2 pt-2 border-t border-border/60 dark:border-white/10">
                    <span className="text-xs font-bold text-muted-foreground dark:text-muted-foreground uppercase tracking-wider block">
                      Items in this order:
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {activeOrder.data.products.map((item, idx) => (
                        <div
                          key={idx}
                          className="flex items-center gap-3 p-2.5 rounded-xl bg-background dark:bg-background border border-border/80 dark:border-white/10"
                        >
                          {item.image ? (
                            <img
                              src={item.image}
                              alt={item.name}
                              className="h-10 w-10 rounded-lg object-cover border dark:border-white/10 shrink-0"
                            />
                          ) : (
                            <div className="h-10 w-10 rounded-lg bg-muted dark:bg-muted grid place-items-center text-muted-foreground dark:text-muted-foreground shrink-0">
                              <Package className="h-5 w-5" />
                            </div>
                          )}
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-semibold truncate text-foreground">
                              {item.name}
                            </div>
                            <div className="text-[11px] text-muted-foreground dark:text-muted-foreground">
                              {item.brand} • Qty: {item.quantity}
                            </div>
                          </div>
                          <div className="text-xs font-bold text-foreground">
                            ₹{(item.price * item.quantity).toFixed(2)}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </Card>
          )
        ))}

      <div id="clinicBills" />
      {/* Order history */}
      <div className="space-y-3 pt-2">
        <Input
          type="search"
          aria-label="Search orders, invoices or status"
          placeholder="Search orders, invoices or status"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        {!invoicesOnly && (
          <div className="stock-groups">
            {groups.map((g) => (
              <button key={g} aria-pressed={group === g} onClick={() => setGroup(g)}>
                {g}{" "}
                <b>
                  {
                    (history.data || []).filter(
                      (o) =>
                        g === "All" ||
                        (g === "Unpaid" &&
                          o.status !== "cancelled" &&
                          o.paymentStatus === "pending") ||
                        groupFor(o.status) === g,
                    ).length
                  }
                </b>
              </button>
            ))}
          </div>
        )}
        {history.loading ? (
          <LoadingSpinner label="Loading records..." />
        ) : history.error ? (
          <ErrorBanner onRetry={history.retry} />
        ) : !records?.length ? (
          <EmptyBanner
            label={
              invoicesOnly
                ? query
                  ? "No matching invoices"
                  : "GST bills appear after delivery and payment confirmation."
                : query || group !== "All"
                  ? "No matching orders"
                  : "No past orders recorded"
            }
          />
        ) : (
          <>
            <div className="dispatch-grid">
              {orderPage.rows.map((o, index) => (
                <DispatchCard
                  refresh={history.silentRetry}
                  autoOpen={!invoicesOnly && index === 0}
                  key={o.orderId}
                  order={o}
                >
                  <div className="flex flex-wrap items-center gap-1.5">
                    {online &&
                      o.id &&
                      o.status === "pending" &&
                      o.paymentStatus === "pending" &&
                      o.paymentMethod === "razorpay" && (
                        <Button
                          size="sm"
                          onClick={() =>
                            payForOrder(
                              o.id!,
                              o.orderId,
                              user?.fullName || "",
                              user?.email || "",
                              user?.phone || "",
                              () => {
                                history.retry();
                              },
                            )
                          }
                        >
                          Pay now
                        </Button>
                      )}
                    {invoiceReady(o) && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setSelectedInvoiceOrder(o)}
                        className="text-xs h-8 font-semibold border-primary/30 dark:border-primary/30 text-primary dark:text-primary hover:bg-primary/10 dark:hover:bg-primary/15 gap-1 px-2.5"
                        title="View & Download Tally GST Invoice"
                      >
                        <FileText className="h-3.5 w-3.5" />
                        GST Bill
                      </Button>
                    )}
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => openDoctorSupportWhatsApp(o.orderId, user?.fullName)}
                      className="h-8 w-8 text-emerald-800 dark:text-primary hover:bg-emerald-500/10 dark:hover:bg-primary/15"
                      title="Inquire on WhatsApp"
                    >
                      <MessageSquare className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </DispatchCard>
              ))}
            </div>
            {orderPage.controls}
          </>
        )}
      </div>

      {/* Tally ERP GST Invoice Modal */}
      <InvoiceModal
        isOpen={!!selectedInvoiceOrder}
        onClose={() => setSelectedInvoiceOrder(null)}
        orderData={history.data?.find((o) => o.orderId === selectedInvoiceOrder?.orderId) ?? null}
      />
    </div>
  );
}

// ─── Notifications (Rich Real-Time Center) ──────────────────────────────────

function NotificationsSection({ onNavigate }: { onNavigate: (tab: string) => void }) {
  const { user } = useAuth();
  const [filter, setFilter] = useState<"all" | "order" | "stock">("all");
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const data = await notificationService.getNotifications(user);
      setNotifications(data);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    load();
  }, [load]);

  const handleMarkAllRead = () => {
    if (!user) return;
    notificationService.markAllAsRead(user.id || user._id, notifications);
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
  };

  const handleItemClick = (n: AppNotification) => {
    if (user) {
      notificationService.markAsRead(user.id || user._id, n.id);
      setNotifications((prev) =>
        prev.map((item) => (item.id === n.id ? { ...item, isRead: true } : item)),
      );
    }
    if (n.actionTab) {
      onNavigate(n.actionTab);
    }
  };

  const filtered = notifications.filter((n) => (filter === "all" ? true : n.type === filter));
  const unreadCount = notifications.filter((n) => !n.isRead).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold font-heading">Clinic Notifications</h1>
            {unreadCount > 0 && (
              <Badge className="bg-primary text-white font-bold text-xs px-2.5 py-0.5 rounded-full">
                {unreadCount} New
              </Badge>
            )}
          </div>
          <p className="text-xs text-muted-foreground mt-0.5">
            Live order tracking, clinic delivery milestones, and wishlist stock restock alerts.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {unreadCount > 0 && (
            <Button
              variant="outline"
              size="sm"
              onClick={handleMarkAllRead}
              className="text-xs rounded-xl h-9"
            >
              <Check className="h-3.5 w-3.5 mr-1.5" /> Mark all as read
            </Button>
          )}
          <Button variant="outline" size="sm" onClick={load} className="text-xs rounded-xl h-9">
            <RefreshCw className={`h-3.5 w-3.5 mr-1.5 ${loading ? "animate-spin" : ""}`} /> Refresh
          </Button>
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-border/50 dark:border-white/10 pb-3">
        <Button
          variant={filter === "all" ? "default" : "ghost"}
          size="sm"
          onClick={() => setFilter("all")}
          className={`rounded-xl text-xs h-8 px-3.5 ${
            filter === "all"
              ? "dark:bg-primary dark:text-primary-foreground font-bold"
              : "dark:text-muted-foreground hover:dark:text-foreground"
          }`}
        >
          All ({notifications.length})
        </Button>
        <Button
          variant={filter === "order" ? "default" : "ghost"}
          size="sm"
          onClick={() => setFilter("order")}
          className={`rounded-xl text-xs h-8 px-3.5 ${
            filter === "order"
              ? "dark:bg-primary dark:text-primary-foreground font-bold"
              : "dark:text-muted-foreground hover:dark:text-foreground"
          }`}
        >
          <ShoppingBag className="h-3.5 w-3.5 mr-1.5" /> Orders & Delivery (
          {notifications.filter((n) => n.type === "order").length})
        </Button>
        <Button
          variant={filter === "stock" ? "default" : "ghost"}
          size="sm"
          onClick={() => setFilter("stock")}
          className={`rounded-xl text-xs h-8 px-3.5 ${
            filter === "stock"
              ? "dark:bg-primary dark:text-primary-foreground font-bold"
              : "dark:text-muted-foreground hover:dark:text-foreground"
          }`}
        >
          <Package className="h-3.5 w-3.5 mr-1.5 text-amber-500" /> Wishlist & Restock (
          {notifications.filter((n) => n.type === "stock").length})
        </Button>
      </div>

      {/* Notifications List */}
      {loading ? (
        <LoadingSpinner label="Checking live alerts..." />
      ) : filtered.length === 0 ? (
        <Card className="p-12 text-center space-y-3 rounded-3xl border-dashed dark:border-white/10 dark:bg-card">
          <QuietBell key={filter} />
          <h3 className="font-bold text-lg text-foreground">No Notifications</h3>
          <p className="text-xs text-muted-foreground dark:text-muted-foreground max-w-sm mx-auto leading-relaxed">
            You're all caught up! New orders placed, Vadodara dispatch milestones, and restocked
            wishlist items will appear here automatically.
          </p>
        </Card>
      ) : (
        <div className="space-y-3">
          {filtered.map((n) => (
            <Card
              key={n.id}
              onClick={() => handleItemClick(n)}
              className={`p-4 rounded-2xl border transition-all cursor-pointer hover:shadow-md hover:border-primary/40 dark:hover:border-primary/40 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                !n.isRead
                  ? "bg-primary/5 dark:bg-card border-primary/30 dark:border-primary/40 shadow-xs"
                  : "bg-card dark:bg-background border-border/70 dark:border-white/10 opacity-90"
              }`}
            >
              <div className="flex items-start gap-3.5 min-w-0">
                <div
                  className={`h-11 w-11 rounded-2xl grid place-items-center shrink-0 ${
                    n.type === "order"
                      ? "bg-primary/15 dark:bg-primary/15 text-primary dark:text-primary"
                      : n.type === "stock"
                        ? "bg-amber-500/15 text-amber-800 dark:text-amber-400"
                        : "bg-secondary dark:bg-muted text-foreground"
                  }`}
                >
                  {n.type === "order" ? (
                    <ShoppingBag className="h-5 w-5" />
                  ) : n.type === "stock" ? (
                    <Package className="h-5 w-5" />
                  ) : (
                    <Bell className="h-5 w-5" />
                  )}
                </div>

                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-bold text-sm text-foreground">{n.title}</span>
                    {!n.isRead && (
                      <span className="h-2 w-2 rounded-full bg-primary dark:bg-primary animate-pulse" />
                    )}
                    <span className="text-[11px] text-muted-foreground dark:text-muted-foreground flex items-center gap-1">
                      <Clock className="h-3 w-3" /> {n.time}
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground dark:text-muted-foreground leading-relaxed">
                    {n.message}
                  </p>
                </div>
              </div>

              <div className="shrink-0 flex items-center gap-2 self-end sm:self-center">
                {n.actionTab && (
                  <Button
                    variant="secondary"
                    size="sm"
                    className="rounded-xl text-xs h-8 px-3 font-semibold dark:bg-muted dark:border dark:border-white/10 dark:text-foreground hover:dark:bg-card"
                  >
                    {n.actionTab === "orders"
                      ? "Track Order"
                      : n.actionTab === "wishlist"
                        ? "View Wishlist"
                        : "View"}
                    <ChevronRight className="h-3.5 w-3.5 ml-1" />
                  </Button>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

// ─── Settings ───────────────────────────────────────────────────────────────
