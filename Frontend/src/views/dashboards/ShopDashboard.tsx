"use client";
import { catalogue } from "@/lib/darsh-ai/search";
import { Voice } from "@/components/chatbot/Voice";
import { Requests } from "@/components/products/ProductRequests";
import { StockPlan } from "@/components/inventory/StockPlan";
import { Counter } from "@/components/shop/ShopShortcuts";
import { Runs } from "@/components/delivery/DeliveryRuns";
import { Terms } from "@/components/billing/ClinicTermsAndHandoff";
import { invoiceReady } from "@/lib/billing/invoice-release";
import { PayeeSetup } from "@/components/dashboard/Settlement";
import { deliveryLabel } from "@/lib/delivery/delivery-payment";
import { QuietBell } from "@/components/dashboard/QuietBell";
import dynamic from "next/dynamic";
import { BookOpen } from "lucide-react";
import { DispatchCard, StockCard, stockGroup } from "@/components/dashboard/DispatchCards";
import { endDispatch } from "@/lib/delivery/delivery";
import { visiblePoll } from "@/lib/visiblePoll";
import { SectionBanner } from "@/components/dashboard/SectionBanner";
import { PortalWelcome } from "@/components/dashboard/PortalWelcome";
import { quotePrice } from "@darsh/backend/catalog";
import { ProductLookup } from "@/components/dashboard/ProductLookup";
import { ProductPricing } from "@/components/dashboard/ProductPricing";
import { ImportProducts } from "@/components/dashboard/ImportProducts";
import { usePages } from "@/components/dashboard/usePages";

import { ProfileSettings } from "@/components/dashboard/ProfileSettings";
import { RedirectTo } from "@/components/RedirectTo";
import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { AccessDenied } from "@/components/dashboard/AccessDenied";
import {
  LayoutDashboard,
  Package,
  Warehouse,
  ShoppingBag,
  Users,
  BarChart3,
  Bell,
  Settings,
  Plus,
  FileText,
  Loader2,
  Trash2,
  Edit,
  UploadCloud,
  Image as ImageIcon,
  X,
  CheckCircle2,
  XCircle,
  IndianRupee,
  TrendingUp,
  RefreshCw,
  CreditCard,
  Banknote,
  Building,
  Phone,
  Calendar,
  ShieldCheck,
  History,
  Eye,
  ArrowUpDown,
  UserCheck,
  MapPin,
  Mail,
  Receipt,
  Search,
  MessageSquare,
  Send,
  Globe,
} from "lucide-react";
import { DoctorAvatar, CustomerHistoryModal } from "@/components/dashboard/CustomerHistoryModal";
import { InvoiceModal } from "@/components/invoice/InvoiceModal";
import type { InvoiceOrderData } from "@/components/invoice/TallyGstInvoice";
import { ClinicalLoader } from "@/components/ui/ClinicalLoader";
import { buildDispatchWhatsAppMessage, openWhatsApp } from "@/lib/communication/whatsapp";
import {
  Bar,
  BarChart,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
  Legend,
} from "recharts";
import { WebsiteContentEditor } from "@/components/dashboard/WebsiteContentEditor";
import { DashboardLayout, type NavItem } from "@/components/dashboard/DashboardLayout";
import { StatCard, StatusBadge } from "@/components/dashboard/widgets";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { toast } from "sonner";
import { useAuth } from "@/lib/auth-context";
import { notificationService, type AppNotification } from "@/lib/communication/notifications";
import {
  shopApi,
  uploadApi,
  type ShopProduct,
  type ShopInventoryItem,
  type ShopOrder,
  type ShopCustomer,
  type ShopStats,
  type WeeklySalesItem,
  type MonthlyTrendItem,
  type CategoryShareItem,
  type ProductPerformanceItem,
} from "@/lib/api";

// Categories & brands for the Add Product form
const formCategories = [
  "Composites",
  "Impression Materials",
  "Endodontics",
  "Orthodontics",
  "Instruments",
  "Disposables",
  "Cements & Adhesives",
  "Whitening",
  "Other",
];
const formBrands = [
  "3M ESPE",
  "Ivoclar",
  "Dentsply Sirona",
  "GC",
  "Kerr",
  "Septodont",
  "VOCO",
  "Zhermack",
  "Mani",
  "Other",
];

const Books = dynamic(() => import("@/components/books/Books"), {
  loading: () => <p>Opening books…</p>,
});
const items: NavItem[] = [
  { key: "dashboard", label: "Overview", icon: LayoutDashboard },
  { key: "products", label: "Products", icon: Package },
  { key: "requests", label: "Clinic requests", icon: Package },
  { key: "inventory", label: "Inventory", icon: Warehouse },
  { key: "orders", label: "Orders", icon: ShoppingBag },
  { key: "books", label: "Books & billing", icon: BookOpen },
  { key: "customers", label: "Customers", icon: Users },
  { key: "analytics", label: "Analytics", icon: BarChart3 },
  { key: "notifications", label: "Notifications", icon: Bell },
  { key: "website", label: "Website Content", icon: Globe },
  { key: "settings", label: "Settings", icon: Settings },
];

const CHART_COLORS = [
  "var(--color-chart-1)",
  "var(--color-chart-2)",
  "var(--color-chart-3)",
  "var(--color-chart-4)",
  "var(--color-chart-5)",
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

function useApiData<T>(fetcher: () => Promise<{ data: T }>) {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const fetcherRef = useRef(fetcher);
  useEffect(() => {
    fetcherRef.current = fetcher;
  }, [fetcher]);

  const load = useCallback(async (isSilent = false) => {
    if (!isSilent) setLoading(true);
    setError(false);
    try {
      const res = await fetcherRef.current();
      setData(res.data);
    } catch {
      setError(true);
    } finally {
      if (!isSilent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    load(false);
  }, [load]);

  const silentRetry = useCallback(() => load(true), [load]);

  return { data, loading, error, retry: load, silentRetry };
}

// ─── Main layout ────────────────────────────────────────────────────────────

export default function ShopDashboard() {
  const [active, setActive] = useState("dashboard");
  const [shortcut, openShortcut] = useState("");
  const [prepared, prepare] = useState<{
    lines?: import("@/lib/darsh-ai/tools").Line[];
    seed?: string;
    key: number;
  }>();
  useEffect(() => {
    function jump(e: Event) {
      const { tab, lines, seed } = (e as CustomEvent).detail;
      if (tab === "sale" || tab === "purchase" || tab === "newProduct") {
        if (
          document.querySelector(".books form, [role=dialog]:not(.da-panel)") &&
          !confirm("Leave the current form and open a new draft?")
        )
          return;
        prepare({ lines, seed: tab === "newProduct" ? seed || "" : undefined, key: Date.now() });
        openShortcut(tab === "newProduct" ? "" : tab);
        setActive(tab === "newProduct" ? "products" : "books");
      } else if (["dues", "reports", ...items.map((i) => i.key)].includes(tab)) navigate(tab);
      window.scrollTo(0, 0);
    }
    window.addEventListener("darsh-go", jump);
    return () => window.removeEventListener("darsh-go", jump);
  }, []);
  function navigate(tab: string) {
    prepare(undefined);
    const book =
      /^closing-\d{4}-\d{2}-\d{2}$/.test(tab) ||
      ["sale", "purchase", "ledger", "dues", "today", "reports"].includes(tab);
    openShortcut(book ? tab : "");
    setActive(book ? "books" : tab);
    window.scrollTo(0, 0);
  }

  const { user, isAuthenticated, isLoading: authLoading } = useAuth();

  if (authLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <ClinicalLoader
          size="lg"
          text="Loading Depot Management..."
          subtext="Syncing catalog & analytics"
        />
      </div>
    );
  }

  if (!isAuthenticated) {
    return <RedirectTo href="/login?redirect=%2Fshop" />;
  }

  if (user?.role !== "shop_owner" && user?.role !== "admin") {
    return <AccessDenied requiredRole="Shop Owner / Depot Admin" currentRole={user?.role} />;
  }

  return (
    <DashboardLayout
      title="Shop Owner"
      role="Shop Owner"
      items={user.role === "admin" ? items.filter((i) => i.key !== "requests") : items}
      active={active}
      onChange={navigate}
    >
      {active === "dashboard" &&
        (user.role === "shop_owner" ? (
          <Counter uid={user._id} go={navigate}>
            <DashboardSection onNavigate={navigate} />
          </Counter>
        ) : (
          <DashboardSection onNavigate={navigate} />
        ))}
      {active === "requests" && user.role === "shop_owner" && (
        <Requests owner uid={user._id} go={navigate} />
      )}
      {active === "products" && <ProductsSection key={prepared?.key} seed={prepared?.seed} />}
      {active === "inventory" && <InventorySection />}
      {active === "books" && (
        <Books
          key={prepared?.key || shortcut}
          prepared={prepared?.lines}
          shortcut={shortcut}
          navigate={navigate}
        />
      )}
      {active === "orders" && <OrdersSection />}
      {active === "customers" && <CustomersSection />}
      {active === "analytics" && <AnalyticsSection />}
      {active === "notifications" && <NotificationsSection onNavigate={navigate} />}
      {active === "website" && <WebsiteContentEditor />}
      {active === "settings" && <ProfileSettings openWebsite={() => setActive("website")} />}
    </DashboardLayout>
  );
}

// ─── PAGE 1: Dashboard ──────────────────────────────────────────────────────

function DashboardSection({ onNavigate }: { onNavigate: (tab: string) => void }) {
  const stats = useApiData<ShopStats>(shopApi.getStats);
  const weekly = useApiData<WeeklySalesItem[]>(shopApi.getWeeklySales);
  const catShare = useApiData<CategoryShareItem[]>(shopApi.getCategoryShare);
  const monthly = useApiData<MonthlyTrendItem[]>(shopApi.getMonthlyTrend);

  return (
    <div className="space-y-6">
      <PortalWelcome onNavigate={onNavigate} />

      {/* Stat Cards */}
      {stats.loading ? (
        <LoadingSpinner />
      ) : stats.error ? (
        <ErrorBanner onRetry={stats.retry} />
      ) : (
        stats.data && (
          <div className="depot-dash-stats">
            <StatCard
              label="Non-cancelled orders"
              value={stats.data.totalSales.toLocaleString()}
              change={stats.data.weeklyChanges.sales}
              icon={IndianRupee}
            />
            <StatCard
              label="Revenue"
              value={stats.data.revenue.toLocaleString()}
              prefix="₹"
              change={stats.data.weeklyChanges.revenue}
              icon={TrendingUp}
            />
            <StatCard
              label="Orders"
              value={String(stats.data.orders)}
              change={stats.data.weeklyChanges.orders}
              icon={ShoppingBag}
            />
            <StatCard label="Customers" value={String(stats.data.customers)} icon={Users} />
          </div>
        )
      )}

      {/* Charts row */}
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="depot-panel lg:col-span-2 shadow-none">
          <h3 className="font-semibold mb-4">Weekly sales</h3>
          {weekly.loading ? (
            <LoadingSpinner />
          ) : weekly.error ? (
            <ErrorBanner onRetry={weekly.retry} />
          ) : !weekly.data?.length ? (
            <EmptyBanner label="No sales data yet" />
          ) : (
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={weekly.data}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" />
                  <XAxis dataKey="day" stroke="var(--color-muted-foreground)" fontSize={12} />
                  <YAxis stroke="var(--color-muted-foreground)" fontSize={12} />
                  <Tooltip
                    contentStyle={{
                      background: "var(--color-card)",
                      border: "1px solid var(--color-border)",
                    }}
                  />
                  <Bar dataKey="sales" fill="var(--color-primary)" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>
        <Card className="p-5">
          <h3 className="font-semibold mb-4">Category share</h3>
          {catShare.loading ? (
            <LoadingSpinner />
          ) : catShare.error ? (
            <ErrorBanner onRetry={catShare.retry} />
          ) : !catShare.data?.length ? (
            <EmptyBanner label="No products yet" />
          ) : (
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={catShare.data}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={50}
                    outerRadius={90}
                  >
                    {catShare.data.map((_, i) => (
                      <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>
      </div>

      {/* Monthly trend */}
      <Card className="p-5">
        <h3 className="font-semibold mb-4">Monthly sales trend</h3>
        {monthly.loading ? (
          <LoadingSpinner />
        ) : monthly.error ? (
          <ErrorBanner onRetry={monthly.retry} />
        ) : !monthly.data?.length ? (
          <EmptyBanner label="No sales data yet" />
        ) : (
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={monthly.data}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" />
                <XAxis dataKey="month" stroke="var(--color-muted-foreground)" fontSize={12} />
                <YAxis stroke="var(--color-muted-foreground)" fontSize={12} />
                <Tooltip
                  contentStyle={{
                    background: "var(--color-card)",
                    border: "1px solid var(--color-border)",
                  }}
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Line
                  type="monotone"
                  dataKey="sales"
                  stroke="var(--color-chart-1)"
                  strokeWidth={2}
                />
                <Line
                  type="monotone"
                  dataKey="orders"
                  stroke="var(--color-chart-2)"
                  strokeWidth={2}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </Card>
    </div>
  );
}

// ─── PAGE 2: Products ───────────────────────────────────────────────────────

function ProductForm({
  seed,
  onClose,
  onSuccess,
  initialData,
}: {
  onClose: () => void;
  onSuccess: (addNext: boolean) => void;
  initialData?: ShopProduct | null;
  seed?: string;
}) {
  const [loading, setLoading] = useState(false);

  // Check if initialData has a category/brand in predefined lists or custom
  const isPredefinedCategory = initialData?.category
    ? formCategories.slice(0, -1).includes(initialData.category)
    : true;
  const initialCategoryVal = initialData?.category
    ? isPredefinedCategory
      ? initialData.category
      : "Other"
    : "";
  const [pickedCategory, setCategory] = useState<string>(initialCategoryVal);
  const [customCategory, setCustomCategory] = useState<string>(
    initialData?.category && !isPredefinedCategory ? initialData.category : "",
  );

  const isPredefinedBrand = initialData?.brand
    ? formBrands.slice(0, -1).includes(initialData.brand)
    : true;
  const initialBrandVal = initialData?.brand
    ? isPredefinedBrand
      ? initialData.brand
      : "Other"
    : "";
  const [pickedBrand, setBrand] = useState<string>(initialBrandVal);
  const [customBrand, setCustomBrand] = useState<string>(
    initialData?.brand && !isPredefinedBrand ? initialData.brand : "",
  );

  const [productName, setProductName] = useState(initialData?.name ?? seed ?? "");

  // Suggestions follow the name only until a seller chooses their own value.
  const brand =
    pickedBrand ||
    formBrands
      .slice(0, -1)
      .find((b) => new RegExp("\\b" + b.split(" ")[0] + "\\b", "i").test(productName)) ||
    (/\bfiltek\b/i.test(productName)
      ? "3M ESPE"
      : /\b(tropicalgin|hydrogum)\b/i.test(productName)
        ? "Zhermack"
        : "");
  const category =
    pickedCategory ||
    (/\b(alginate|tropicalgin|hydrogum|impression)\b/i.test(productName)
      ? "Impression Materials"
      : /\b(filtek|composite|tetric)\b/i.test(productName)
        ? "Composites"
        : /\b(cement|adhesive|glass ionomer)\b/i.test(productName)
          ? "Cements & Adhesives"
          : /\b(endo|endodontic|gutta percha)\b/i.test(productName)
            ? "Endodontics"
            : "");

  // Product Images state
  const [images, setImages] = useState<string[]>(
    initialData?.images && initialData.images.length > 0
      ? initialData.images
      : initialData?.imageUrl
        ? [initialData.imageUrl]
        : [],
  );
  const [uploadingImage, setUploadingImage] = useState(false);
  const [imageUrlInput, setImageUrlInput] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    setUploadingImage(true);
    try {
      const fileList = Array.from(files);
      const uploadedUrls = await uploadApi.uploadMultiple(fileList);
      setImages((prev) => [...prev, ...uploadedUrls]);
      toast.success(`${uploadedUrls.length} image(s) uploaded successfully!`);
    } catch (err: unknown) {
      toast.error((err as Error).message || "Failed to upload image");
    } finally {
      setUploadingImage(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleAddImageUrl = () => {
    if (!imageUrlInput.trim()) return;
    if (!imageUrlInput.startsWith("http://") && !imageUrlInput.startsWith("https://")) {
      toast.error("Please enter a valid image URL starting with http:// or https://");
      return;
    }
    setImages((prev) => [...prev, imageUrlInput.trim()]);
    setImageUrlInput("");
    toast.success("Image URL added!");
  };

  const handleRemoveImage = (indexToRemove: number) => {
    setImages((prev) => prev.filter((_, i) => i !== indexToRemove));
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const addNext =
      !initialData && (e.nativeEvent as SubmitEvent).submitter?.getAttribute("value") === "next";
    const formData = new FormData(e.currentTarget);

    // Resolve final category and brand
    const finalCategory = category === "Other" ? customCategory.trim() : category;

    if (!finalCategory) {
      toast.error("Please enter a category name");
      return;
    }

    const finalBrand = brand === "Other" ? customBrand.trim() : brand || "";

    const name = productName.trim();
    if (!name) return toast.error("Enter a product name.");
    const rate = String(formData.get("gst") ?? "");
    const quote = quotePrice(
      String(formData.get("priceEntry") ?? ""),
      rate,
      formData.get("inclusive") === "true",
    );
    if (!quote)
      return toast.error("Enter a valid price and GST percentage with up to two decimal places.");
    const selected = String(formData.get("suggestedPhoto") || "");
    const photos = images.length || !selected ? images : [selected];
    const unchanged = !!initialData && formData.get("priceChanged") !== "true";
    const payload = {
      name,
      category: finalCategory,
      brand: finalBrand,
      ...(unchanged
        ? {}
        : {
            sellingPrice: quote.gross,
            priceBeforeGst: quote.priceBeforeGst,
            gstPercentage: Number(rate),
          }),
      ...(formData.has("costInput") ? { costInput: Number(formData.get("costInput")) } : {}),
      sku: String(formData.get("sku") || "").trim() || undefined,
      expiryDate: String(formData.get("expiryDate") || ""),
      unit: String(formData.get("unit") || "").trim() || "Unit",
      stock: Number(formData.get("stock") || 1),
      images: photos,
      imageUrl: photos[0] || "",
      hsnCode: String(formData.get("hsnCode") || "").trim(),
      batchNumber: formData.get("batchNumber") as string,
      description: formData.get("description") as string,
    };

    setLoading(true);
    try {
      if (initialData) {
        await shopApi.updateProduct(initialData._id, payload, initialData.stock);
        toast.success("Product updated successfully!");
      } else {
        await shopApi.createProduct({ ...payload, sellingPrice: quote.gross });
        toast.success("Product created successfully!");
      }
      onSuccess(addNext);
      if (!addNext) onClose();
    } catch (err: unknown) {
      toast.error(
        (err as Error).message ||
          (initialData ? "Failed to update product" : "Failed to create product"),
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <form
      className="grid grid-cols-2 gap-3 max-h-[70vh] overflow-y-auto px-1 pb-1"
      onSubmit={handleSubmit}
    >
      <div className="col-span-2">
        <Label className="mb-1.5 font-semibold text-xs">Product Name *</Label>
        <Input
          name="name"
          value={productName}
          onChange={(e) => setProductName(e.target.value)}
          maxLength={160}
          placeholder="e.g. Zhermack Tropicalgin Alginate 450g"
          required
        />
      </div>

      <ProductLookup
        name={productName}
        initialHsn={initialData?.hsnCode}
        hasImages={images.length > 0}
        unchanged={!!initialData && productName === initialData.name}
      />
      <div>
        <Label className="mb-1.5 font-semibold text-xs">Category *</Label>
        <Select value={category} onValueChange={(val) => setCategory(val)}>
          <SelectTrigger>
            <SelectValue placeholder="Select Category" />
          </SelectTrigger>
          <SelectContent>
            {formCategories.map((c) => (
              <SelectItem key={c} value={c}>
                {c === "Other" ? "✨ Other (Specify custom category)" : c}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div>
        <Label className="mb-1.5 font-semibold text-xs">Brand</Label>
        <Select value={brand} onValueChange={(val) => setBrand(val)}>
          <SelectTrigger>
            <SelectValue placeholder="Select Brand" />
          </SelectTrigger>
          <SelectContent>
            {formBrands.map((b) => (
              <SelectItem key={b} value={b}>
                {b === "Other" ? "✨ Other (Specify custom brand)" : b}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Conditionally rendered Custom Category Input */}
      {category === "Other" && (
        <div className="col-span-2 sm:col-span-1 bg-primary/5 p-2.5 rounded-xl border border-primary/20">
          <Label className="mb-1.5 text-primary font-semibold block text-xs">
            Enter Custom Category Name *
          </Label>
          <Input
            value={customCategory}
            onChange={(e) => setCustomCategory(e.target.value)}
            placeholder="e.g. Alginates, Prosthodontics..."
            required
            autoFocus
            className="bg-background text-sm"
          />
        </div>
      )}

      {/* Conditionally rendered Custom Brand Input */}
      {brand === "Other" && (
        <div className="col-span-2 sm:col-span-1 bg-primary/5 p-2.5 rounded-xl border border-primary/20">
          <Label className="mb-1.5 text-primary font-semibold block text-xs">
            Enter Custom Brand Name *
          </Label>
          <Input
            value={customBrand}
            onChange={(e) => setCustomBrand(e.target.value)}
            placeholder="e.g. Zhermack, Kulzer, Mani..."
            required
            autoFocus
            className="bg-background text-sm"
          />
        </div>
      )}

      <div className="col-span-2 sm:col-span-1">
        <Label className="mb-1.5 font-semibold text-xs">Stock Available *</Label>
        <Input
          name="stock"
          defaultValue={initialData?.stock ?? 1}
          type="number"
          required
          min="0"
          placeholder="e.g. 10"
        />
      </div>

      <label className="text-sm">
        Unit *
        <Input name="unit" defaultValue={initialData?.unit || "PCS"} maxLength={12} required />
      </label>
      <ProductPricing product={initialData} />
      <label className="text-sm">
        SKU
        <Input name="sku" defaultValue={initialData?.sku} placeholder="Auto-generated" />
      </label>
      <label className="text-sm">
        Batch expiry
        <Input name="expiryDate" type="date" defaultValue={initialData?.expiryDate} />
      </label>
      {/* Product Images Upload Section */}
      <div className="col-span-2 space-y-2.5 border border-border/80 rounded-2xl p-3.5 bg-muted/20">
        <div className="flex items-center justify-between">
          <Label className="font-semibold text-xs flex items-center gap-1.5">
            <ImageIcon className="h-4 w-4 text-primary" /> Your own photos
          </Label>
          <span className="text-[11px] text-muted-foreground">
            {images.length} {images.length === 1 ? "image" : "images"} attached
          </span>
        </div>

        {/* Upload box & action buttons */}
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="file"
            ref={fileInputRef}
            onChange={handleFileUpload}
            accept="image/png, image/jpeg, image/webp, image/gif"
            multiple
            className="hidden"
            id="product-image-file-input"
          />
          <Button
            type="button"
            variant="outline"
            disabled={uploadingImage}
            onClick={() => fileInputRef.current?.click()}
            className="min-w-0 whitespace-normal flex-1 border-dashed border-2 hover:border-primary hover:bg-primary/5 py-4 h-auto text-xs flex items-center justify-center gap-2"
          >
            {uploadingImage ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin text-primary" />
                <span>Uploading to Cloud Storage...</span>
              </>
            ) : (
              <>
                <UploadCloud className="h-4 w-4 text-primary" />
                <span>Upload photos</span>
              </>
            )}
          </Button>

          <div className="flex gap-1.5 sm:w-64">
            <Input
              value={imageUrlInput}
              onChange={(e) => setImageUrlInput(e.target.value)}
              placeholder="Or paste image URL"
              className="text-xs h-9"
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleAddImageUrl();
                }
              }}
            />
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={handleAddImageUrl}
              className="text-xs h-9 px-3"
            >
              Add
            </Button>
          </div>
        </div>

        {/* Uploaded Images Preview Thumbnails */}
        {images.length > 0 && (
          <div className="flex flex-wrap gap-2.5 pt-2">
            {images.map((imgUrl, idx) => (
              <div
                key={idx}
                className="relative group rounded-xl overflow-hidden border border-border/80 bg-background shadow-xs w-20 h-20 flex-shrink-0"
              >
                <img
                  src={imgUrl}
                  alt={`Product ${idx + 1}`}
                  className="w-full h-full object-cover"
                />
                {idx === 0 && (
                  <span className="absolute bottom-0 inset-x-0 bg-primary/90 text-white text-[9px] font-bold text-center py-0.5 backdrop-blur-xs">
                    Cover
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => handleRemoveImage(idx)}
                  className="absolute top-1 right-1 bg-black/70 hover:bg-destructive text-white rounded-full p-1 transition-all opacity-90 group-hover:opacity-100 cursor-pointer"
                  title="Remove image"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="col-span-2">
        <Label className="mb-1.5 font-semibold text-xs">Batch Number (optional)</Label>
        <Input
          name="batchNumber"
          defaultValue={initialData?.batchNumber}
          placeholder="e.g. BATCH-2026-01"
        />
      </div>

      <div className="col-span-2">
        <Label className="mb-1.5 font-semibold text-xs">Description (optional)</Label>
        <Textarea
          name="description"
          defaultValue={initialData?.description}
          rows={2}
          placeholder="Pack size, shade or other details"
        />
      </div>

      <div className="col-span-2 flex flex-wrap justify-end gap-2 mt-2">
        <Button
          type="button"
          variant="outline"
          onClick={onClose}
          disabled={loading || uploadingImage}
        >
          Cancel
        </Button>
        <Button
          type="submit"
          disabled={loading || uploadingImage}
          className="bg-gradient-to-r from-primary to-sky-600 text-white font-semibold"
        >
          {loading ? "Saving..." : initialData ? "Update Product" : "Save Product"}
        </Button>
        {!initialData && (
          <Button type="submit" value="next" variant="outline" disabled={loading || uploadingImage}>
            Save &amp; add another
          </Button>
        )}
      </div>
    </form>
  );
}

function needsRestock(p: ShopProduct) {
  return !p.sample && p.status !== "inactive" && p.stock < 5;
}

export function ProductsSection({ search: external, seed }: { search?: string; seed?: string }) {
  const [local, setLocal] = useState("");
  const search = external ?? local;
  const [initialSeed, clearSeed] = useState(seed);
  const [open, setOpen] = useState(seed !== undefined);
  const [draft, setDraft] = useState(0);
  const [editingProduct, setEditingProduct] = useState<ShopProduct | null>(null);
  const { data: products, loading, error, retry } = useApiData<ShopProduct[]>(shopApi.getProducts);

  const [scope, setScope] = useState("All");
  const [preview, setPreview] = useState<ShopProduct | null>(null);
  const lowCount = useMemo(() => products?.filter(needsRestock).length ?? 0, [products]);
  const demoCount = useMemo(() => products?.filter((p) => p.sample).length || 0, [products]);
  const rank = useMemo(() => catalogue(products || []), [products]);
  const filteredProducts = useMemo(
    () =>
      rank(search).filter((p) =>
        scope === "Low"
          ? needsRestock(p)
          : scope === "All" || Boolean(p.sample) === (scope === "Training"),
      ),
    [rank, scope, search],
  );
  const page = usePages(filteredProducts, JSON.stringify([scope, search]));
  const handleEdit = (p: ShopProduct) => {
    setEditingProduct(p);
    setOpen(true);
  };

  const handleClose = () => {
    clearSeed(undefined);
    setOpen(false);
    setTimeout(() => setEditingProduct(null), 300);
  };

  return (
    <div className="space-y-5">
      <SectionBanner
        area="Catalogue"
        title="Products"
        description={
          products && !error
            ? products.length +
              (products.length === 1 ? " product" : " products") +
              " in your catalogue"
            : undefined
        }
      >
        {products && !error && (
          <ImportProducts
            existing={products.filter((p) => !p.sample).map((p) => p.sku || "")}
            onImported={() => retry()}
          />
        )}
        <Dialog
          open={open}
          onOpenChange={(v) => {
            if (!v) handleClose();
            else setOpen(true);
          }}
        >
          <DialogTrigger asChild>
            <Button onClick={() => setEditingProduct(null)}>
              <Plus className="h-4 w-4 mr-2" />
              Add Product
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-2xl">
            <DialogHeader>
              <DialogTitle>{editingProduct ? "Edit Product" : "Add product"}</DialogTitle>
            </DialogHeader>
            <ProductForm
              key={draft}
              seed={initialSeed}
              initialData={editingProduct}
              onClose={handleClose}
              onSuccess={(addNext) => {
                if (addNext) setDraft((n) => n + 1);
                retry();
              }}
            />
          </DialogContent>
        </Dialog>
      </SectionBanner>
      {(lowCount > 0 || scope === "Low") && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-500/40 bg-amber-500/10 px-4 py-3">
          <span role="status" className="text-sm font-semibold">
            {lowCount} shop {lowCount === 1 ? "product" : "products"} below 5 units
          </span>
          <Button
            size="sm"
            variant="outline"
            aria-pressed={scope === "Low"}
            onClick={() => {
              setScope(scope === "Low" ? "All" : "Low");
              setLocal("");
            }}
          >
            {scope === "Low" ? "Show all" : "View low stock"}
          </Button>
        </div>
      )}
      {demoCount > 0 && (
        <div className="space-y-2">
          <div className="stock-groups">
            {["All", "Shop", "Training"].map((label) => (
              <button key={label} aria-pressed={scope === label} onClick={() => setScope(label)}>
                {label}{" "}
                <b>
                  {label === "All"
                    ? products?.length
                    : label === "Training"
                      ? demoCount
                      : (products?.length ?? 0) - demoCount}
                </b>
              </button>
            ))}
          </div>
          <p className="text-sm text-muted-foreground">
            Training prices and quantities are simulated. Only shop products can be sold or billed.
          </p>
        </div>
      )}
      <Dialog
        open={!!preview}
        onOpenChange={(open) => {
          if (!open) setPreview(null);
        }}
      >
        <DialogContent className="max-h-[90dvh] overflow-y-auto">
          {preview && (
            <>
              <DialogHeader>
                <DialogTitle>{preview.name}</DialogTitle>
              </DialogHeader>
              <img
                src={preview.imageUrl}
                alt={preview.name}
                referrerPolicy="no-referrer"
                className="h-48 w-full rounded-xl bg-white object-contain p-3"
              />
              <p className="text-sm text-muted-foreground">
                Training · {preview.category} · {preview.sku}
              </p>
              <p>{preview.description}</p>
              <div className="flex flex-wrap justify-between gap-2 font-semibold">
                <span>₹{preview.sellingPrice.toLocaleString("en-IN")}</span>
                <span>{preview.stock} in practice stock</span>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
      {external === undefined && (
        <>
          <Input
            type="search"
            aria-label="Search records"
            placeholder="Find by SKU, product, brand or category"
            value={local}
            onChange={(e) => setLocal(e.target.value)}
          />
          <Voice write={setLocal} />
        </>
      )}
      {loading ? (
        <LoadingSpinner label="Loading products..." />
      ) : error ? (
        <ErrorBanner onRetry={retry} />
      ) : !filteredProducts.length ? (
        <EmptyBanner
          label={
            search
              ? "No products found matching your search."
              : "No products yet. Add your first product!"
          }
        />
      ) : (
        <Card data-catalog="true" className="overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Product</TableHead>
                <TableHead>Category</TableHead>
                <TableHead>Brand</TableHead>
                <TableHead>Price incl. GST</TableHead>
                <TableHead>Stock</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {page.rows.map((p) => (
                <TableRow key={p._id}>
                  <TableCell className="flex items-center gap-3 min-w-[220px]">
                    {p.imageUrl || (p.images && p.images[0]) ? (
                      <img
                        src={p.imageUrl || (p.images && p.images[0])}
                        alt=""
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        className="catalog-photo"
                      />
                    ) : (
                      <div className="h-10 w-10 rounded-lg bg-muted flex items-center justify-center text-muted-foreground border flex-shrink-0">
                        <ImageIcon className="h-5 w-5" />
                      </div>
                    )}
                    <div className="min-w-0 whitespace-normal font-semibold">
                      {p.sample ? (
                        <button className="text-left hover:underline" onClick={() => setPreview(p)}>
                          {p.name}
                        </button>
                      ) : (
                        p.name
                      )}
                      {p.sku && (
                        <div className="mt-1 text-xs font-normal text-muted-foreground">
                          {p.sample && "Training · "}
                          {p.sku}
                        </div>
                      )}
                    </div>
                  </TableCell>
                  <TableCell>{p.category}</TableCell>
                  <TableCell>{p.brand}</TableCell>
                  <TableCell>₹{(p.price ?? p.sellingPrice ?? 0).toFixed(2)}</TableCell>
                  <TableCell>
                    <span className="stock-count" data-low={needsRestock(p)} data-empty={!p.stock}>
                      {p.stock}
                      {needsRestock(p) && (p.stock === 0 ? " · Empty" : " · Low")}
                    </span>
                  </TableCell>
                  <TableCell className="text-right">
                    {p.sample ? (
                      <Button size="sm" variant="outline" onClick={() => setPreview(p)}>
                        View details
                      </Button>
                    ) : (
                      <>
                        <Button size="sm" variant="ghost" onClick={() => handleEdit(p)}>
                          <Edit className="h-4 w-4 mr-2" />
                          Edit
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="text-destructive hover:text-destructive"
                          onClick={async () => {
                            if (confirm("Are you sure you want to delete this product?")) {
                              try {
                                await shopApi.deleteProduct(p._id);
                                toast.success("Product deleted successfully");
                                retry();
                              } catch (e: unknown) {
                                toast.error((e as Error).message || "Failed to delete product");
                              }
                            }
                          }}
                        >
                          <Trash2 className="h-4 w-4 mr-2" />
                          Delete
                        </Button>
                      </>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          {page.controls}
        </Card>
      )}
    </div>
  );
}

// ─── PAGE 3: Inventory ──────────────────────────────────────────────────────

function InventorySection() {
  const [group, setGroup] = useState("All");
  const [search, setSearch] = useState("");
  const {
    data: allInventory,
    loading,
    error,
    retry,
  } = useApiData<ShopInventoryItem[]>(shopApi.getInventory);

  const [shopOnly, setShopOnly] = useState(false);
  const inventory = useMemo(
    () => (shopOnly ? allInventory?.filter((p) => p.status !== "Training") : allInventory),
    [allInventory, shopOnly],
  );
  const counts = useMemo(() => {
    const totals: Record<string, number> = { All: inventory?.length || 0 };
    for (const item of inventory || []) {
      const key = stockGroup(item);
      totals[key] = (totals[key] || 0) + 1;
    }
    return totals;
  }, [inventory]);
  const filteredInventory = useMemo(() => {
    const term = search.toLowerCase();
    return (
      inventory?.filter(
        (p) =>
          (group === "All" || group === stockGroup(p)) &&
          (!term ||
            p.productName.toLowerCase().includes(term) ||
            p.sku?.toLowerCase().includes(term)),
      ) || []
    );
  }, [inventory, group, search]);
  const page = usePages(filteredInventory, JSON.stringify([group, search, shopOnly]));
  return (
    <div className="space-y-5">
      <SectionBanner
        area="Inventory"
        title="Stock levels"
        description={
          inventory &&
          inventory.reduce((total, p) => total + p.stock, 0).toLocaleString("en-IN") +
            " units across " +
            inventory.length +
            " products"
        }
      />{" "}
      {allInventory && <StockPlan items={allInventory} />}
      {allInventory?.some((p) => p.status === "Training") && (
        <label className="flex gap-2 text-sm">
          <input
            type="checkbox"
            checked={shopOnly}
            onChange={(e) => setShopOnly(e.target.checked)}
          />{" "}
          {shopOnly
            ? "Showing shop stock only"
            : "Show shop stock only · totals include simulated stock"}
        </label>
      )}
      <div className="stock-groups">
        {["All", "In stock", "Low stock", "Empty"].map((label) => (
          <button key={label} aria-pressed={group === label} onClick={() => setGroup(label)}>
            {label} <b>{counts[label] || 0}</b>
          </button>
        ))}
      </div>
      <Input
        type="search"
        aria-label="Search inventory"
        placeholder="Search inventory"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />
      {loading ? (
        <LoadingSpinner label="Loading inventory..." />
      ) : error ? (
        <ErrorBanner onRetry={retry} />
      ) : !filteredInventory.length ? (
        <EmptyBanner
          label={
            search ? "No inventory items found matching your search." : "No inventory in this group"
          }
        />
      ) : (
        <>
          <div className="dispatch-grid">
            {page.rows.map((p) => (
              <StockCard key={p._id} product={p} />
            ))}
          </div>
          {page.controls}
        </>
      )}
    </div>
  );
}

export function OrdersSection({ search: external }: { search?: string }) {
  const [local, setLocal] = useState("");
  const search = external ?? local;
  async function collect(order: ShopOrder) {
    if (
      !confirm(
        "Confirm that the depot received ₹" +
          order.total.toFixed(2) +
          " via " +
          deliveryLabel(order) +
          " for " +
          order.orderId +
          "? This records payment in full.",
      )
    )
      return;
    setUpdatingId(order._id);
    try {
      await shopApi.collectCod(order);
      toast.success("Payment recorded");
      await retry();
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setUpdatingId(null);
    }
  }
  const {
    data: orders,
    loading,
    error,
    retry,
    silentRetry,
  } = useApiData<ShopOrder[]>(shopApi.getOrders);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [selectedInvoiceOrder, setSelectedInvoiceOrder] = useState<InvoiceOrderData | null>(null);
  const [paymentFilter, setPaymentFilter] = useState<
    "all" | "razorpay" | "cod" | "review" | "paid" | "pending" | "shipped"
  >("all");

  // Real-time live polling every 10 seconds (silent background refresh)
  const silentOrders = silentRetry;
  useEffect(() => {
    return visiblePoll(() => {
      silentOrders();
    }, 10000);
  }, [silentOrders]);

  const handleStatusChange = async (
    orderId: string,
    orderNumber: string,
    newStatus: string,
    orderObj?: ShopOrder,
  ) => {
    if (
      newStatus === "cancelled" &&
      !confirm("Cancel " + orderNumber + " and return these units to stock?")
    )
      return;
    setUpdatingId(orderId);
    try {
      await shopApi.updateOrderStatus(orderId, newStatus);
      if (orderObj?.status === "shipped" && orderObj.dispatchVersion)
        void endDispatch(orderId, orderObj.dispatchVersion).catch(() => {});
      toast.success(`Order ${orderNumber} is now "${newStatus.toUpperCase()}"!`, {
        action: orderObj?.contactPhone
          ? {
              label: "WhatsApp Doctor",
              onClick: () => {
                const msg = buildDispatchWhatsAppMessage({
                  orderNumber: orderObj.orderId,
                  customerName: orderObj.customerName,
                  clinicName: orderObj.clinicName,
                  customerPhone: orderObj.contactPhone,
                  street: orderObj.shippingAddress?.street,
                  city: orderObj.shippingAddress?.city,
                  status: newStatus,
                  paymentMethod: orderObj.paymentMethod,
                  collection: orderObj.shippingAddress?.collection,
                  plan: orderObj.settlement?.plan,
                  paymentStatus: orderObj.paymentStatus,
                  totalAmount: orderObj.total,
                  items: orderObj.items,
                });
                openWhatsApp(orderObj.contactPhone || "", msg);
              },
            }
          : undefined,
      });
      retry();
    } catch (err: unknown) {
      toast.error((err as Error).message || "Failed to update order status");
    } finally {
      setUpdatingId(null);
    }
  };

  const allOrders = orders || [];

  // Real-time payment metrics calculation
  const totalOrdersCount = allOrders.length;
  const razorpayOrders = allOrders.filter((o) => o.paymentMethod?.toLowerCase() === "razorpay");
  const codOrders = allOrders.filter(
    (o) => o.paymentMethod?.toLowerCase() === "cod" && !o.settlement,
  );
  const paidOrders = allOrders.filter((o) => o.paymentStatus?.toLowerCase() === "paid");
  const pendingPaymentOrders = allOrders.filter(
    (o) => o.status !== "cancelled" && o.paymentStatus?.toLowerCase() === "pending",
  );

  const totalRevenue = allOrders.reduce(
    (sum, o) => sum + (o.status !== "cancelled" ? o.total : 0),
    0,
  );
  const razorpayPaidRevenue = razorpayOrders
    .filter((o) => o.paymentStatus?.toLowerCase() === "paid")
    .reduce((sum, o) => sum + o.total, 0);
  const codRevenue = codOrders
    .filter((o) => o.status !== "cancelled")
    .reduce((sum, o) => sum + o.total, 0);

  const filteredOrders = allOrders.filter((o) => {
    if (paymentFilter === "shipped" && o.status !== "shipped") return false;
    if (paymentFilter === "razorpay" && o.paymentMethod?.toLowerCase() !== "razorpay") return false;
    if (paymentFilter === "review" && !o.settlement) return false;
    if (paymentFilter === "cod" && (o.settlement || o.paymentMethod?.toLowerCase() !== "cod"))
      return false;
    if (paymentFilter === "paid" && o.paymentStatus?.toLowerCase() !== "paid") return false;
    if (
      paymentFilter === "pending" &&
      (o.status === "cancelled" || o.paymentStatus?.toLowerCase() !== "pending")
    )
      return false;

    if (!search) return true;
    const s = search.toLowerCase();
    return (
      o.orderId.toLowerCase().includes(s) ||
      o.invoiceNumber?.toLowerCase().includes(s) ||
      o.customerName.toLowerCase().includes(s) ||
      o.customerEmail.toLowerCase().includes(s) ||
      (o.clinicName && o.clinicName.toLowerCase().includes(s)) ||
      (o.paymentId && o.paymentId.toLowerCase().includes(s))
    );
  });

  filteredOrders.sort((a, b) => Number(b.status === "shipped") - Number(a.status === "shipped"));
  const orderPage = usePages(filteredOrders, JSON.stringify([search, paymentFilter]));
  return (
    <div className="space-y-5">
      <SectionBanner
        area="Fulfilment"
        title="Orders & payments"
        description="Refreshes every 10 seconds while this page is open."
      >
        <Button
          variant="outline"
          size="sm"
          onClick={() => retry()}
          className="text-xs rounded-xl gap-1.5"
        >
          <RefreshCw className="h-3.5 w-3.5" /> Refresh
        </Button>
      </SectionBanner>

      <PayeeSetup />
      {external === undefined && (
        <Input
          type="search"
          aria-label="Search records"
          placeholder="Find an order, invoice or clinic"
          value={local}
          onChange={(e) => setLocal(e.target.value)}
        />
      )}
      {/* Payment & Order Summary KPI Cards */}
      <div className="payment-metrics grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="p-4 rounded-2xl border bg-card shadow-2xs space-y-1.5">
          <div className="flex items-center justify-between text-xs text-muted-foreground font-semibold">
            <span>Total Orders Placed</span>
            <ShoppingBag className="h-4 w-4 text-primary" />
          </div>
          <div className="text-2xl font-extrabold font-heading text-foreground">
            {totalOrdersCount}
          </div>
          <div className="text-[11px] text-muted-foreground">
            Gross Total:{" "}
            <span className="font-bold text-foreground">
              ₹{totalRevenue.toLocaleString("en-IN")}
            </span>
          </div>
        </Card>

        <Card className="p-4 rounded-2xl border border-sky-500/20 bg-sky-500/5 shadow-2xs space-y-1.5">
          <div className="flex items-center justify-between text-xs text-sky-700 dark:text-sky-400 font-semibold">
            <span>Razorpay Online Paid</span>
            <CreditCard className="h-4 w-4 text-sky-600" />
          </div>
          <div className="text-2xl font-extrabold font-heading text-sky-800 dark:text-sky-300">
            ₹{razorpayPaidRevenue.toLocaleString("en-IN")}
          </div>
          <div className="text-[11px] text-sky-700/80 dark:text-sky-400">
            <span className="font-bold">{paidOrders.length}</span> verified online transaction
            {paidOrders.length !== 1 ? "s" : ""}
          </div>
        </Card>

        <Card className="p-4 rounded-2xl border border-emerald-500/20 bg-emerald-500/5 shadow-2xs space-y-1.5">
          <div className="flex items-center justify-between text-xs text-emerald-700 dark:text-emerald-400 font-semibold">
            <span>Pay on delivery</span>
            <Banknote className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-extrabold font-heading text-emerald-800 dark:text-emerald-300">
            ₹{codRevenue.toLocaleString("en-IN")}
          </div>
          <div className="text-[11px] text-emerald-700/80 dark:text-emerald-400">
            <span className="font-bold">{codOrders.length}</span> delivery order
            {codOrders.length !== 1 ? "s" : ""}
          </div>
        </Card>

        <Card className="p-4 rounded-2xl border border-amber-500/20 bg-amber-500/5 shadow-2xs space-y-1.5">
          <div className="flex items-center justify-between text-xs text-amber-700 dark:text-amber-400 font-semibold">
            <span>Pending Payments</span>
            <span className="h-2 w-2 rounded-full bg-amber-500" />
          </div>
          <div className="text-2xl font-extrabold font-heading text-amber-800 dark:text-amber-300">
            {pendingPaymentOrders.length}
          </div>
          <div className="text-[11px] text-amber-700/80 dark:text-amber-400">
            Awaiting delivery settlement or retry
          </div>
        </Card>
      </div>

      <Runs orders={allOrders} />
      {/* Filter Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 text-xs">
        {[
          { key: "all", label: `All Orders (${allOrders.length})` },
          {
            key: "shipped",
            label: `On the way (${allOrders.filter((o) => o.status === "shipped").length})`,
          },
          { key: "razorpay", label: `Razorpay Online (${razorpayOrders.length})` },
          { key: "review", label: "Direct UPI & Pay Later" },
          { key: "cod", label: `Pay on Delivery (${codOrders.length})` },
          { key: "paid", label: `Paid (${paidOrders.length})` },
          { key: "pending", label: `Pending (${pendingPaymentOrders.length})` },
        ].map((tab) => (
          <button
            key={tab.key}
            aria-pressed={paymentFilter === tab.key}
            onClick={() => setPaymentFilter(tab.key as any)}
            className={`px-3 py-1.5 rounded-xl font-bold whitespace-nowrap transition-all ${
              paymentFilter === tab.key
                ? "bg-primary text-primary-foreground shadow-xs"
                : "bg-muted/60 text-muted-foreground hover:bg-muted hover:text-foreground"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {loading ? (
        <LoadingSpinner label="Loading orders and payment logs..." />
      ) : error ? (
        <ErrorBanner onRetry={retry} />
      ) : !filteredOrders.length ? (
        <EmptyBanner
          label={
            search ? "No orders found matching your search." : "No orders found for this filter."
          }
        />
      ) : (
        <>
          <div className="dispatch-grid">
            {orderPage.rows.map((o) => (
              <DispatchCard refresh={retry} manage key={o.orderId} order={o}>
                {!o.settlement &&
                  o.invoiceNumber &&
                  o.paymentMethod === "cod" &&
                  o.status === "delivered" &&
                  o.paymentStatus === "pending" && (
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={updatingId === o._id}
                      onClick={() => void collect(o)}
                    >
                      Record {o.shippingAddress?.collection === "upi" ? "UPI" : "cash"} payment
                    </Button>
                  )}
                {!["delivered", "cancelled"].includes(o.status) && (
                  <Select
                    value={o.status.toLowerCase()}
                    disabled={updatingId === o._id}
                    onValueChange={(val) => handleStatusChange(o._id, o.orderId, val, o)}
                  >
                    <SelectTrigger
                      aria-label={"Status for " + o.orderId}
                      className="h-8 w-38 text-xs font-semibold rounded-xl bg-background border-border/80 shadow-2xs"
                    >
                      <SelectValue placeholder="Update status" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="pending"> Pending</SelectItem>
                      <SelectItem value="processing"> Packing</SelectItem>
                      <SelectItem
                        disabled={
                          o.settlement?.plan === "direct"
                            ? o.paymentStatus !== "paid"
                            : o.settlement?.plan === "later" && !o.settlement.creditAt
                        }
                        value="shipped"
                      >
                        {" "}
                        Out for delivery
                      </SelectItem>
                      <SelectItem
                        disabled={
                          o.settlement?.plan === "direct"
                            ? o.paymentStatus !== "paid"
                            : o.settlement?.plan === "later" && !o.settlement.creditAt
                        }
                        value="delivered"
                      >
                        {" "}
                        Delivered
                      </SelectItem>
                      <SelectItem
                        disabled={
                          o.paymentStatus === "paid" || o.settlement?.review === "submitted"
                        }
                        value="cancelled"
                      >
                        Cancelled
                      </SelectItem>
                    </SelectContent>
                  </Select>
                )}
                <div className="flex flex-wrap items-center gap-1.5">
                  {invoiceReady(o) && (
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-8 text-xs px-2.5 rounded-xl gap-1 border-primary/30 text-primary hover:bg-primary/10"
                      onClick={() => setSelectedInvoiceOrder(o)}
                      title="Open GST invoice"
                    >
                      <FileText className="h-3.5 w-3.5" />
                      GST Bill
                    </Button>
                  )}

                  <Button
                    size="sm"
                    variant="outline"
                    className="h-8 text-xs px-2 rounded-xl gap-1 border-emerald-500/30 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/10"
                    onClick={() => {
                      const msg = buildDispatchWhatsAppMessage({
                        orderNumber: o.orderId,
                        customerName: o.customerName,
                        clinicName: o.clinicName,
                        customerPhone: o.contactPhone,
                        street: o.shippingAddress?.street,
                        city: o.shippingAddress?.city,
                        status: o.status,
                        paymentMethod: o.paymentMethod,
                        collection: o.shippingAddress?.collection,
                        plan: o.settlement?.plan,
                        paymentStatus: o.paymentStatus,
                        totalAmount: o.total,
                        items: o.items,
                      });
                      openWhatsApp(o.contactPhone || "", msg);
                    }}
                    title="Send WhatsApp Dispatch Notice to Doctor"
                  >
                    <MessageSquare className="h-3.5 w-3.5 text-emerald-600" />
                    WhatsApp
                  </Button>
                </div>
              </DispatchCard>
            ))}
          </div>
          {orderPage.controls}
        </>
      )}

      {/* Tally ERP GST Invoice Modal */}
      <InvoiceModal
        isOpen={!!selectedInvoiceOrder}
        onClose={() => setSelectedInvoiceOrder(null)}
        orderData={selectedInvoiceOrder}
      />
    </div>
  );
}

// ─── Customers (Real API Data with 360° History Ledger) ─────────────────────

function CustomersSection() {
  const {
    data: customers,
    loading,
    error,
    retry,
  } = useApiData<ShopCustomer[]>(shopApi.getCustomers);

  const [localSearch, setLocalSearch] = useState("");
  const [filterType, setFilterType] = useState<"all" | "active" | "high_value" | "new">("all");
  const [sortBy, setSortBy] = useState<"spent" | "orders" | "newest" | "name">("spent");
  const [customerTab, setCustomerTab] = useState<"ledger" | "profile">("ledger");
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null);

  const activeSearch = localSearch;

  // Summary Metrics
  const totalClinics = customers?.length || 0;
  const activeClinics = customers?.filter((c) => (c.orders ?? 0) > 0).length || 0;
  const totalSpentAll = customers?.reduce((sum, c) => sum + (c.spent ?? 0), 0) || 0;
  const avgClinicValue = activeClinics > 0 ? Math.round(totalSpentAll / activeClinics) : 0;

  const filteredAndSortedCustomers = useMemo(() => {
    if (!customers) return [];

    const list = customers.filter((c) => {
      // Search filter
      if (activeSearch) {
        const s = activeSearch.toLowerCase();
        const matchesName = c.name?.toLowerCase().includes(s);
        const matchesEmail = c.email?.toLowerCase().includes(s);
        const matchesClinic = c.clinicName?.toLowerCase().includes(s);
        const matchesPhone = c.phone?.includes(s);
        const matchesAddress = c.address?.toLowerCase().includes(s);
        if (!matchesName && !matchesEmail && !matchesClinic && !matchesPhone && !matchesAddress) {
          return false;
        }
      }

      // Tab filter
      if (filterType === "active") return (c.orders ?? 0) > 0;
      if (filterType === "high_value") return (c.spent ?? 0) >= 2000;
      if (filterType === "new") return (c.orders ?? 0) === 0;
      return true;
    });

    // Sorting
    list.sort((a, b) => {
      if (sortBy === "spent") return (b.spent ?? 0) - (a.spent ?? 0);
      if (sortBy === "orders") return (b.orders ?? 0) - (a.orders ?? 0);
      if (sortBy === "newest") {
        const dateA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
        const dateB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
        return dateB - dateA;
      }
      if (sortBy === "name") return (a.name || "").localeCompare(b.name || "");
      return 0;
    });

    return list;
  }, [customers, activeSearch, filterType, sortBy]);

  return (
    <div className="space-y-6">
      {/* Top Header & Vadodara Tag */}
      <SectionBanner
        area="Account"
        title="Doctors & clinics"
        description="Contact details and purchase history."
      >
        <div className="flex items-center gap-2">
          <Badge
            variant="outline"
            className="border-primary/40 bg-primary/5 text-primary font-mono text-xs py-1 px-3"
          >
            <Building className="h-3 w-3 mr-1.5" /> Vadodara Dental Network
          </Badge>
          <Button
            variant="outline"
            size="sm"
            onClick={() => retry()}
            className="text-xs rounded-xl h-8"
          >
            <RefreshCw className={`h-3.5 w-3.5 mr-1.5 ${loading ? "animate-spin" : ""}`} /> Refresh
          </Button>
        </div>
      </SectionBanner>

      {/* Overview Stat Ribbons */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <Card className="p-4 rounded-2xl bg-card border border-border shadow-xs">
          <div className="text-xs text-muted-foreground font-medium">Total Registered Clinics</div>
          <div className="text-2xl font-extrabold font-heading text-foreground mt-1">
            {totalClinics}
          </div>
          <div className="text-[11px] text-muted-foreground mt-0.5">Verified dental doctors</div>
        </Card>

        <Card className="p-4 rounded-2xl bg-card border border-border shadow-xs">
          <div className="text-xs text-muted-foreground font-medium">Active Depot Buyers</div>
          <div className="text-2xl font-extrabold font-heading text-primary mt-1">
            {activeClinics}
          </div>
          <div className="text-[11px] text-emerald-800 dark:text-emerald-400 font-semibold mt-0.5">
            {totalClinics > 0
              ? `${Math.round((activeClinics / totalClinics) * 100)}% active rate`
              : "0%"}
          </div>
        </Card>

        <Card className="p-4 rounded-2xl bg-gradient-to-br from-primary/10 via-background to-background border border-primary/20 shadow-xs">
          <div className="text-xs text-muted-foreground font-medium">Total Customer LTV</div>
          <div className="text-2xl font-extrabold font-heading text-foreground mt-1">
            ₹{totalSpentAll.toFixed(2)}
          </div>
          <div className="text-[11px] text-muted-foreground mt-0.5">All-time clinic purchases</div>
        </Card>

        <Card className="p-4 rounded-2xl bg-card border border-border shadow-xs">
          <div className="text-xs text-muted-foreground font-medium">Avg. Active Clinic Value</div>
          <div className="text-2xl font-extrabold font-heading text-foreground mt-1">
            ₹{avgClinicValue.toFixed(2)}
          </div>
          <div className="text-[11px] text-muted-foreground mt-0.5">
            Mean spend per active buyer
          </div>
        </Card>
      </div>

      {/* Search, Filter Pills & Sort Controls */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-card p-3 rounded-2xl border border-border/70">
        {/* Search Bar */}
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
          <Input
            value={localSearch}
            onChange={(e) => setLocalSearch(e.target.value)}
            placeholder="Search by Doctor name, Clinic name, Phone, Email, or Address..."
            className="pl-8.5 text-xs h-9 rounded-xl bg-background border-border/60"
          />
        </div>

        {/* Filter Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0 text-xs">
          <Button
            size="sm"
            variant={filterType === "all" ? "default" : "ghost"}
            onClick={() => setFilterType("all")}
            className="rounded-xl text-xs h-8 px-3"
          >
            All ({totalClinics})
          </Button>
          <Button
            size="sm"
            variant={filterType === "active" ? "default" : "ghost"}
            onClick={() => setFilterType("active")}
            className="rounded-xl text-xs h-8 px-3"
          >
            Active Buyers ({activeClinics})
          </Button>
          <Button
            size="sm"
            variant={filterType === "high_value" ? "default" : "ghost"}
            onClick={() => setFilterType("high_value")}
            className="rounded-xl text-xs h-8 px-3"
          >
            High Value ({customers?.filter((c: ShopCustomer) => (c.spent ?? 0) >= 2000).length || 0}
            )
          </Button>
          <Button
            size="sm"
            variant={filterType === "new" ? "default" : "ghost"}
            onClick={() => setFilterType("new")}
            className="rounded-xl text-xs h-8 px-3"
          >
            New ({customers?.filter((c: ShopCustomer) => (c.orders ?? 0) === 0).length || 0})
          </Button>
        </div>

        {/* Sort Selector */}
        <div className="flex items-center gap-2 shrink-0">
          <span className="text-xs font-semibold text-muted-foreground whitespace-nowrap">
            Sort:
          </span>
          <Select value={sortBy} onValueChange={(val: any) => setSortBy(val)}>
            <SelectTrigger className="h-8.5 w-40 text-xs font-semibold rounded-xl bg-background border-border/60">
              <SelectValue placeholder="Sort By" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="spent">💰 Highest Spent (LTV)</SelectItem>
              <SelectItem value="orders">📦 Most Orders Placed</SelectItem>
              <SelectItem value="newest">🕒 Newest Registered</SelectItem>
              <SelectItem value="name">🔤 Doctor Name (A-Z)</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Customer Directory Table */}
      {loading ? (
        <LoadingSpinner label="Loading clinic accounts and historical ledgers..." />
      ) : error ? (
        <ErrorBanner onRetry={retry} />
      ) : !filteredAndSortedCustomers.length ? (
        <EmptyBanner
          label={
            activeSearch || filterType !== "all"
              ? "No clinics found matching your search and filter criteria."
              : "No registered doctors yet."
          }
        />
      ) : (
        <Card className="overflow-hidden rounded-2xl border border-border/80 shadow-xs">
          <Table className="depot-records">
            <TableHeader>
              <TableRow className="bg-muted/30">
                <TableHead className="font-bold text-xs">Doctor & Clinic</TableHead>
                <TableHead className="font-bold text-xs">Contact Details</TableHead>
                <TableHead className="font-bold text-xs">Member Since</TableHead>
                <TableHead className="font-bold text-xs">Order Summary</TableHead>
                <TableHead className="font-bold text-xs">Total Lifetime Spent</TableHead>
                <TableHead className="text-right font-bold text-xs">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredAndSortedCustomers.map((c: ShopCustomer) => {
                const ordersCount = c.orders ?? 0;
                const spentAmount = c.spent ?? 0;
                const aov = c.aov ?? (ordersCount > 0 ? Math.round(spentAmount / ordersCount) : 0);

                return (
                  <TableRow
                    key={c._id}
                    className="hover:bg-muted/30 transition-colors cursor-pointer"
                    onClick={() => {
                      setCustomerTab("ledger");
                      setSelectedCustomerId(c._id);
                    }}
                  >
                    {/* Doctor & Clinic */}
                    <TableCell data-label="Doctor & Clinic">
                      <div className="flex items-center gap-3">
                        <DoctorAvatar photo={c.profileImage} name={c.name} />
                        <div className="space-y-0.5 min-w-0">
                          <div className="font-bold text-sm text-foreground flex items-center gap-1.5">
                            <span className="truncate">{c.name || "Doctor"}</span>
                            {c.isVerified && (
                              <span title="Verified Doctor">
                                <ShieldCheck className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-primary font-semibold flex items-center gap-1">
                            <Building className="h-3 w-3 shrink-0" />
                            <span className="truncate">{c.clinicName || "Dental Practice"}</span>
                          </div>
                          {c.address && (
                            <div className="text-[11px] text-muted-foreground flex items-center gap-1 truncate max-w-xs">
                              <MapPin className="h-2.5 w-2.5 shrink-0" />
                              <span className="truncate">{c.address}</span>
                            </div>
                          )}
                        </div>
                      </div>
                    </TableCell>

                    {/* Contact Details */}
                    <TableCell data-label="Contact Details" onClick={(e) => e.stopPropagation()}>
                      <div className="space-y-1">
                        {c.phone ? (
                          <div className="flex items-center gap-1.5 text-xs font-mono font-medium text-foreground">
                            <Phone className="h-3 w-3 text-muted-foreground shrink-0" />
                            <a
                              href={`tel:${c.phone}`}
                              className="hover:text-primary hover:underline"
                            >
                              {c.phone}
                            </a>
                            <a
                              href={`https://wa.me/91${c.phone.replace(/[^0-9]/g, "").replace(/^91/, "")}`}
                              target="_blank"
                              rel="noreferrer"
                              className="text-[10px] font-bold bg-emerald-500/10 text-emerald-800 dark:text-emerald-400 px-1.5 py-0.5 rounded hover:bg-emerald-500/20"
                              title="Chat on WhatsApp"
                            >
                              WA
                            </a>
                          </div>
                        ) : (
                          <span className="text-xs text-muted-foreground">—</span>
                        )}
                        {c.email && (
                          <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground truncate max-w-xs">
                            <Mail className="h-3 w-3 shrink-0" />
                            <a
                              href={`mailto:${c.email}`}
                              className="hover:text-foreground truncate"
                            >
                              {c.email}
                            </a>
                          </div>
                        )}
                      </div>
                    </TableCell>

                    {/* Member Since */}
                    <TableCell
                      data-label="Member Since"
                      className="text-xs text-muted-foreground whitespace-nowrap"
                    >
                      <div className="flex items-center gap-1.5">
                        <Calendar className="h-3.5 w-3.5 text-muted-foreground/70" />
                        <span>{c.memberSince || "—"}</span>
                      </div>
                    </TableCell>

                    {/* Order Summary */}
                    <TableCell data-label="Order Summary">
                      <div className="space-y-1">
                        <div className="flex items-center gap-1.5">
                          <Badge
                            variant={ordersCount > 0 ? "default" : "secondary"}
                            className="text-xs font-bold px-2 py-0.5 rounded-lg"
                          >
                            {ordersCount} {ordersCount === 1 ? "Order" : "Orders"}
                          </Badge>
                        </div>
                        {c.lastOrderDate && (
                          <div className="text-[10px] text-muted-foreground">
                            Last: {c.lastOrderDate}
                          </div>
                        )}
                      </div>
                    </TableCell>

                    {/* Total Spent (LTV) */}
                    <TableCell data-label="Total Lifetime Spent">
                      <div>
                        <div className="font-extrabold text-sm text-foreground font-heading">
                          ₹{spentAmount.toFixed(2)}
                        </div>
                        {ordersCount > 0 && (
                          <div className="text-[10px] text-muted-foreground">
                            AOV: ₹{aov.toFixed(2)}
                          </div>
                        )}
                      </div>
                    </TableCell>

                    {/* Action */}
                    <TableCell
                      data-label="Action"
                      className="text-right"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="flex flex-wrap justify-end gap-2">
                        <Button
                          size="sm"
                          className="rounded-xl text-xs"
                          onClick={() => {
                            setCustomerTab("profile");
                            setSelectedCustomerId(c._id);
                          }}
                        >
                          View profile
                        </Button>
                        <Terms id={c._id} name={c.clinicName || c.name} />
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setCustomerTab("ledger");
                            setSelectedCustomerId(c._id);
                          }}
                          className="rounded-xl text-xs h-8 px-3 gap-1.5 font-semibold hover:bg-primary hover:text-white hover:border-primary transition-colors"
                        >
                          <History className="h-3.5 w-3.5 text-primary group-hover:text-white" />
                          <span>View History</span>
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </Card>
      )}

      {/* Customer Full Purchase History Modal */}
      <CustomerHistoryModal
        key={selectedCustomerId ?? "closed"}
        initialTab={customerTab}
        customerId={selectedCustomerId}
        isOpen={!!selectedCustomerId}
        onClose={() => setSelectedCustomerId(null)}
      />
    </div>
  );
}

// ─── PAGE 5: Analytics ──────────────────────────────────────────────────────

function AnalyticsSection() {
  const perf = useApiData<ProductPerformanceItem[]>(shopApi.getProductPerformance);
  const trend = useApiData<MonthlyTrendItem[]>(shopApi.getMonthlyTrend);

  return (
    <div className="space-y-5">
      <SectionBanner area="Reports" title="Analytics" />
      <div className="grid lg:grid-cols-2 gap-4">
        <Card className="p-5">
          <h3 className="font-semibold mb-4">Product performance</h3>
          {perf.loading ? (
            <LoadingSpinner />
          ) : perf.error ? (
            <ErrorBanner onRetry={perf.retry} />
          ) : !perf.data?.length ? (
            <EmptyBanner label="No sales data yet" />
          ) : (
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={perf.data.map((p) => ({ name: p.productName, sales: p.unitsSold }))}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" />
                  <XAxis dataKey="name" stroke="var(--color-muted-foreground)" fontSize={11} />
                  <YAxis stroke="var(--color-muted-foreground)" fontSize={11} />
                  <Tooltip
                    contentStyle={{
                      background: "var(--color-card)",
                      border: "1px solid var(--color-border)",
                    }}
                  />
                  <Bar dataKey="sales" fill="var(--color-chart-2)" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>
        <Card className="p-5">
          <h3 className="font-semibold mb-4">Revenue trend</h3>
          {trend.loading ? (
            <LoadingSpinner />
          ) : trend.error ? (
            <ErrorBanner onRetry={trend.retry} />
          ) : !trend.data?.length ? (
            <EmptyBanner label="No revenue data yet" />
          ) : (
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={trend.data}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" />
                  <XAxis dataKey="month" stroke="var(--color-muted-foreground)" fontSize={11} />
                  <YAxis stroke="var(--color-muted-foreground)" fontSize={11} />
                  <Tooltip
                    contentStyle={{
                      background: "var(--color-card)",
                      border: "1px solid var(--color-border)",
                    }}
                  />
                  <Line
                    type="monotone"
                    dataKey="sales"
                    stroke="var(--color-chart-1)"
                    strokeWidth={2}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}

// ─── Notifications (Rich Real-Time Center) ──────────────────────────────────

function NotificationsSection({ onNavigate }: { onNavigate: (tab: string) => void }) {
  const { user } = useAuth();
  const [filter, setFilter] = useState<"all" | "order" | "stock" | "user">("all");
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(
    async (quiet = false) => {
      if (!user) return;
      if (!quiet) setLoading(true);
      try {
        const data = await notificationService.getNotifications(user);
        setNotifications(data);
      } catch (e) {
        console.error(e);
      } finally {
        setLoading(false);
      }
    },
    [user],
  );

  useEffect(() => {
    load();
    const timer = setInterval(() => {
      if (!document.hidden) void load(true);
    }, 30000);
    return () => clearInterval(timer);
  }, [load]);

  const handleMarkAllRead = () => {
    if (!user) return;
    notificationService.markAllAsRead(user.id || user._id, notifications);
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    toast.success("All notifications marked as read");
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
            <h1 className="text-2xl font-bold font-heading">Shop Alerts & Notifications</h1>
            {unreadCount > 0 && (
              <Badge className="bg-primary text-primary-foreground font-bold text-xs px-2.5 py-0.5 rounded-full">
                {unreadCount} New
              </Badge>
            )}
          </div>
          <p className="text-xs text-muted-foreground mt-0.5">
            Real-time notifications for incoming clinic orders, low stock warnings, and doctor
            registrations.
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
              <CheckCircle2 className="h-3.5 w-3.5 mr-1.5" /> Mark all as read
            </Button>
          )}
          <Button
            variant="outline"
            size="sm"
            onClick={() => load()}
            className="text-xs rounded-xl h-9"
          >
            <RefreshCw className={`h-3.5 w-3.5 mr-1.5 ${loading ? "animate-spin" : ""}`} /> Refresh
          </Button>
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="flex items-center gap-2 border-b border-border/50 pb-3 flex-wrap">
        <Button
          variant={filter === "all" ? "default" : "ghost"}
          size="sm"
          onClick={() => setFilter("all")}
          className="rounded-xl text-xs h-8 px-3.5"
        >
          All ({notifications.length})
        </Button>
        <Button
          variant={filter === "order" ? "default" : "ghost"}
          size="sm"
          onClick={() => setFilter("order")}
          className="rounded-xl text-xs h-8 px-3.5"
        >
          <ShoppingBag className="h-3.5 w-3.5 mr-1.5" /> Clinic Orders (
          {notifications.filter((n) => n.type === "order").length})
        </Button>
        <Button
          variant={filter === "stock" ? "default" : "ghost"}
          size="sm"
          onClick={() => setFilter("stock")}
          className="rounded-xl text-xs h-8 px-3.5"
        >
          <Package className="h-3.5 w-3.5 mr-1.5 text-amber-500" /> Low Stock (
          {notifications.filter((n) => n.type === "stock").length})
        </Button>
        <Button
          variant={filter === "user" ? "default" : "ghost"}
          size="sm"
          onClick={() => setFilter("user")}
          className="rounded-xl text-xs h-8 px-3.5"
        >
          <Users className="h-3.5 w-3.5 mr-1.5 text-emerald-500" /> New Clinics (
          {notifications.filter((n) => n.type === "user").length})
        </Button>
      </div>

      {filter === "stock" && (
        <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4">
          <h2 className="font-bold">Low stock alerts</h2>
          <p className="text-sm text-muted-foreground">
            Shop products with fewer than 5 units, including empty stock. Training items are
            excluded.
          </p>
        </div>
      )}
      {/* Notifications List */}
      {loading ? (
        <div className="py-12 flex justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      ) : filtered.length === 0 ? (
        <Card className="p-12 text-center space-y-3 rounded-3xl border-dashed">
          <QuietBell key={filter} />
          <h3 className="font-bold text-lg">No Notifications</h3>
          <p className="text-xs text-muted-foreground max-w-sm mx-auto leading-relaxed">
            All caught up! New orders placed by Vadodara dental clinics and low-stock alerts will
            appear here in real time.
          </p>
        </Card>
      ) : (
        <div className="space-y-3">
          {filtered.map((n) => (
            <Card
              key={n.id}
              onClick={() => handleItemClick(n)}
              className={`p-4 rounded-2xl border transition-all cursor-pointer hover:shadow-md hover:border-primary/40 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                !n.isRead
                  ? "bg-primary/5 border-primary/30 shadow-xs"
                  : "bg-card border-border/70 opacity-90"
              }`}
            >
              <div className="flex items-start gap-3.5 min-w-0">
                <div
                  className={`h-11 w-11 rounded-2xl grid place-items-center shrink-0 ${
                    n.type === "order"
                      ? "bg-primary/15 text-primary"
                      : n.type === "stock"
                        ? "bg-amber-500/15 text-amber-800 dark:text-amber-400"
                        : "bg-emerald-500/15 text-emerald-800 dark:text-emerald-400"
                  }`}
                >
                  {n.type === "order" ? (
                    <ShoppingBag className="h-5 w-5" />
                  ) : n.type === "stock" ? (
                    <Package className="h-5 w-5" />
                  ) : (
                    <Users className="h-5 w-5" />
                  )}
                </div>

                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-bold text-sm text-foreground">{n.title}</span>
                    {!n.isRead && (
                      <span className="h-2 w-2 rounded-full bg-primary animate-pulse" />
                    )}
                    <span className="text-[11px] text-muted-foreground flex items-center gap-1">
                      {n.time}
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground leading-relaxed">{n.message}</p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 self-end sm:self-center">
                {n.type === "stock" && (
                  <a
                    className="rounded-xl px-3 py-2 text-xs font-bold text-emerald-800 dark:text-emerald-300 bg-emerald-500/10"
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => e.stopPropagation()}
                    href={
                      "https://wa.me/919727076119?text=" +
                      encodeURIComponent("Darsh Dental Depot · " + n.message)
                    }
                  >
                    Open WhatsApp
                  </a>
                )}
                {n.actionTab && (
                  <Button
                    variant="secondary"
                    size="sm"
                    className="rounded-xl text-xs h-8 px-3 font-semibold"
                  >
                    {n.actionTab === "orders"
                      ? "Process Order"
                      : n.actionTab === "inventory"
                        ? "Manage Stock"
                        : n.actionTab === "customers"
                          ? "View Clinic"
                          : "View Details"}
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
