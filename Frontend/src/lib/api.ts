// ─── Centralized Supabase API Client ──────────────────────────────────────────
// Direct client-side connection to Supabase for Auth, Database (PostgreSQL), and Storage.

import { invoiceReady } from "@/lib/billing/invoice-release";
import { supabase, type Profile, type Product as SupabaseProduct } from "./supabase";

export class ApiError extends Error {
  status: number;
  errors?: Array<{ field: string; message: string }>;

  constructor(status: number, message: string, errors?: Array<{ field: string; message: string }>) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.errors = errors;
  }
}

export function setTokens(accessToken: string, refreshToken: string) {
  if (typeof window === "undefined") return;
  localStorage.setItem("sb-token", accessToken);
  if (refreshToken) localStorage.setItem("sb-refresh-token", refreshToken);
}

export function clearTokens() {
  if (typeof window === "undefined") return;
  localStorage.removeItem("sb-token");
  localStorage.removeItem("sb-refresh-token");
  localStorage.removeItem("ddd_current_user_id");
  localStorage.removeItem("ddd_portal_role");
}

// ─── Types & Interfaces ─────────────────────────────────────────────────────

export interface AuthUser {
  _id: string;
  id?: string;
  fullName: string;
  email: string;
  role: "admin" | "shop_owner" | "doctor";
  profileImage?: string;
  isVerified: boolean;
  phone?: string;
  clinicName?: string;
  address?: string;
  medicalRegistrationNumber?: string;
}

export interface RegisterPayload {
  fullName: string;
  email: string;
  phone: string;
  password: string;
  confirmPassword?: string;
  clinicName?: string;
  address?: string;
  medicalRegistrationNumber?: string;
  role?: "doctor" | "shop_owner" | "admin";
}

export interface LoginPayload {
  email?: string;
  phone?: string;
  identifier?: string;
  password?: string;
}

export interface ProductResponse {
  sample?: boolean;
  _id: string;
  id?: string;
  name: string;
  brand: string;
  category: string;
  sellingPrice: number;
  priceBeforeGst?: number;
  unit?: string;
  mrp?: number;
  price?: number;
  purchasePrice?: number;
  stock: number;
  rating: number;
  reviewCount: number;
  images: string[];
  imageUrl?: string;
  SKU?: string;
  sku?: string;
  description?: string;
  batchNumber?: string;
  hsnCode?: string;
  gstPercentage?: number;
  manufacturer?: string;
  discountPrice?: number;
  expiryDate?: string;
  status?: string;
}

export interface ApiOk<T> {
  success: true;
  message: string;
  data: T;
}

export interface DoctorProfile {
  profileImage?: string | null;
  medicalRegistrationNumber?: string;
  name: string;
  email: string;
  clinicName: string;
  phone: string;
  address?: string;
}

export interface DoctorStats {
  activeOrders: number;
  wishlistCount: number;
  totalSpent: number;
  cartItems: number;
  spentChangePercent: number;
}

export interface DoctorCartItem {
  cartItemId: string;
  productId: string;
  name: string;
  brand: string;
  imageUrl: string;
  price: number;
  quantity: number;
  stock?: number;
}

export interface DoctorWishlistItem {
  wishlistItemId: string;
  productId: string;
  name: string;
  brand: string;
  price: number;
  stock: number;
  rating: number;
  reviewCount: number;
  imageUrl: string;
}

export interface DoctorActiveOrder extends DoctorOrderHistoryItem {
  id: string;
  orderId: string;
  itemCount: number;
  total: number;
  status: string;
  products?: Array<{
    name: string;
    brand: string;
    image?: string;
    quantity: number;
    price: number;
  }>;
  createdAt?: string;
}

export interface DoctorOrderHistoryItem {
  settlement?: import("./delivery/delivery-payment").PaymentReview;
  dispatchVersion?: string;
  id?: string;
  orderId: string;
  itemCount: number;
  total: number;
  subtotal?: number;
  taxAmount?: number;
  status: string;
  paymentStatus: string;
  paymentMethod: string;
  paymentId?: string;
  date: string;
  rawDate?: string;
  invoiceNumber?: string;
  invoiceDate?: string;
  shippingAddress?: {
    plan?: "direct" | "later";
    collection?: "upi" | "cash";
    gstin?: string;
    clinicName?: string;
    contactName?: string;
    contactPhone?: string;
    street?: string;
    landmark?: string;
    city?: string;
    state?: string;
    pincode?: string;
  };
  items?: ShopOrderItem[];
}

export interface PlaceOrderPayload {
  reviewedItems: DoctorCartItem[];
  address: {
    plan?: "direct" | "later";
    collection?: "upi" | "cash";
    gstin?: string;
    clinicName?: string;
    contactName?: string;
    contactPhone?: string;
    street: string;
    landmark?: string;
    city?: string;
    state?: string;
    pincode?: string;
  };
  paymentMethod: "razorpay" | "cod";
  notes?: string;
}

export interface PlaceOrderResponse {
  orderId: string;
  dbOrderId: string;
  razorpayOrderId?: string;
  amount?: number;
  currency?: string;
  keyId?: string;
  total?: number;
  paymentMethod: "razorpay" | "cod";
  message?: string;
}

export type ShopProduct = ProductResponse;
export interface ShopInventoryItem {
  batch?: string;
  image?: string;
  category?: string;
  brand?: string;
  threshold?: number;
  expiry?: string;
  unit?: string;
  _id: string;
  sku: string;
  productName: string;
  stock: number;
  status: string;
}
export type InventoryItem = ShopInventoryItem;

export interface ShopOrderItem {
  productId?: string;
  taxableAmount?: number;
  id?: string;
  name: string;
  brand?: string;
  hsn?: string;
  gstRate?: number;
  price: number;
  quantity: number;
  image?: string;
  unit?: string;
}

export interface ShopOrder {
  notes?: string;
  collectedAt?: string;
  settlement?: import("./delivery/delivery-payment").PaymentReview;
  dispatchVersion?: string;
  _id: string;
  orderId: string;
  customerName: string;
  customerEmail: string;
  clinicName?: string;
  contactPhone?: string;
  itemCount: number;
  subtotal?: number;
  taxAmount?: number;
  total: number;
  status: string;
  paymentStatus: string;
  paymentMethod: string;
  paymentId?: string;
  date: string;
  rawDate?: string;
  invoiceNumber?: string;
  invoiceDate?: string;
  shippingAddress?: {
    plan?: "direct" | "later";
    collection?: "upi" | "cash";
    contactName?: string;
    clinicName?: string;
    landmark?: string;
    street?: string;
    city?: string;
    state?: string;
    pincode?: string;
    gstin?: string;
  };
  items?: ShopOrderItem[];
}

export interface CustomerTransactionItem {
  id?: string;
  productId?: string;
  name: string;
  quantity: number;
  price: number;
  total: number;
  image?: string;
}

export interface CustomerOrderTransaction {
  invoiceNumber?: string;
  id: string;
  orderId: string;
  date: string;
  rawDate: string;
  totalPrice: number;
  subtotal: number;
  taxAmount: number;
  orderStatus: string;
  paymentStatus: string;
  paymentMethod: string;
  paymentId?: string;
  shippingAddress?: any;
  notes?: string;
  items: CustomerTransactionItem[];
}

export interface CustomerMonthlySpending {
  year: number;
  month: number;
  monthName: string;
  label: string;
  totalSpent: number;
  ordersCount: number;
  itemsPurchased: Array<{
    name: string;
    quantity: number;
    total: number;
  }>;
}

export interface CustomerYearlySpending {
  year: number;
  totalSpent: number;
  ordersCount: number;
  months: CustomerMonthlySpending[];
}

export interface CustomerHistoryData {
  profile: ShopCustomer;
  lifetimeStats: {
    ltv: number;
    totalOrders: number;
    aov: number;
    firstOrderDate?: string;
    lastOrderDate?: string;
    completedOrders: number;
    pendingOrders: number;
    cancelledOrders: number;
    preferredPaymentMethod?: string;
  };
  yearlyBreakdown: CustomerYearlySpending[];
  monthlyTimeline: CustomerMonthlySpending[];
  transactions: CustomerOrderTransaction[];
}

export interface ShopCustomer {
  profileImage?: string;
  _id: string;
  name: string;
  email: string;
  phone?: string;
  clinicName?: string;
  address?: string;
  medicalRegistrationNumber?: string;
  isVerified?: boolean;
  createdAt?: string;
  memberSince?: string;
  orders: number;
  spent: number;
  aov?: number;
  lastOrderDate?: string;
  statusBreakdown?: {
    delivered: number;
    pending: number;
    processing: number;
    shipped: number;
    cancelled: number;
  };
}
export type CustomerItem = ShopCustomer;

export interface WeeklySalesItem {
  day: string;
  sales: number;
}

export interface MonthlyTrendItem {
  month: string;
  sales: number;
  orders: number;
}

export interface CategoryShareItem {
  name: string;
  value: number;
}

export interface ProductPerformanceItem {
  productName: string;
  unitsSold: number;
}

export interface ShopStats {
  totalSales: number;
  revenue: number;
  orders: number;
  customers: number;
  weeklyChanges: {
    sales: number;
    revenue: number;
    orders: number;
    customers: number;
  };
}
export interface CreateProductPayload {
  name: string;
  category: string;
  description?: string;
  SKU?: string;
  sku?: string;
  stock: number;
  costInput?: number;
  sellingPrice: number;
  priceBeforeGst?: number | null;
  unit?: string;
  mrp?: number;
  price?: number;
  brand?: string;
  manufacturer?: string;
  images?: string[];
  imageUrl?: string;
  hsnCode?: string;
  gstPercentage?: number;
  batchNumber?: string;
  expiryDate?: string;
}

export interface User {
  _id: string;
  id?: string;
  fullName: string;
  email: string;
  role: "admin" | "shop_owner" | "doctor";
  phone: string;
  clinicName?: string;
  address?: string;
  profileImage?: string;
  isVerified: boolean;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

// ─── Helper: Format Product ─────────────────────────────────────────────────
async function readPages(
  query: (
    start: number,
    end: number,
  ) => PromiseLike<{ data: any[] | null; count: number | null; error: { message: string } | null }>,
) {
  const rows: any[] = [];
  for (;;) {
    const { data, error, count } = await query(rows.length, rows.length + 499);
    if (error) throw new ApiError(503, error.message);
    if (!data?.length) break;
    rows.push(...data);
    if (count != null && rows.length >= count) break;
  }
  return rows;
}
// The public schema can lag behind a frontend deployment. Track only
// whether the write-only cost input exists, never a seller's private cost.
let privateCostsAvailable: boolean | undefined;
let trainingCache: { until: number; rows: Promise<ProductResponse[]> } | undefined;
function trainingProducts() {
  if (!trainingCache || trainingCache.until < Date.now()) {
    const rows = loadTrainingProducts().catch((error) => {
      if (trainingCache?.rows === rows) trainingCache = undefined;
      throw error;
    });
    trainingCache = { rows, until: Date.now() + 300000 };
  }
  return trainingCache.rows;
}
async function loadTrainingProducts(): Promise<ProductResponse[]> {
  const response = await fetch("/site-data.js?format=training");
  if (!response.ok) throw new Error("Could not load training products");
  const rows: {
    id: string;
    name: string;
    sku: string;
    category: string;
    brand: string;
    description: string;
    price: number;
    available: number;
    img: string;
  }[] = await response.json();
  return rows.map((p) => ({
    _id: p.id,
    sku: p.sku,
    brand: p.brand,
    name: p.name,
    category: p.category,
    description: p.description,
    price: p.price,
    sellingPrice: p.price,
    stock: p.available,
    images: [p.img],
    imageUrl: p.img,
    sample: true,
    rating: 0,
    reviewCount: 0,
  }));
}
async function withTraining(staff = false) {
  const [real, practice] = await Promise.all([catalog(staff), trainingProducts().catch(() => [])]);
  return [...real, ...practice];
}
async function catalog(staff = false) {
  const data = await readPages((from, to) => {
    let query = supabase.from("products").select("*", { count: "exact" });
    if (!staff) query = query.neq("status", "inactive");
    return query.order("created_at", { ascending: false }).order("id").range(from, to);
  });
  if (staff && data.length) privateCostsAvailable = Object.hasOwn(data[0], "cost_input");
  return data.map((p) => mapProduct(p, staff));
}
const orderDate = new Intl.DateTimeFormat("en-IN", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Kolkata",
});
function clinicOrder(o: any) {
  const item = orderSummary(o);
  if (!invoiceReady(item)) {
    item.invoiceNumber = undefined;
    item.invoiceDate = undefined;
  }
  return item;
}

function orderSummary(o: any) {
  const items: ShopOrderItem[] = (o.order_items || [])
    .sort((a: any, b: any) => a.line_number - b.line_number)
    .map((line: any) => ({
      id: line.id,
      productId: line.product_id,
      name: line.name,
      brand: line.brand,
      hsn: line.hsn_code,
      gstRate: line.gst_percentage == null ? undefined : Number(line.gst_percentage),
      unit: line.unit,
      taxableAmount: line.taxable_amount == null ? undefined : Number(line.taxable_amount),
      price: Number(line.price),
      quantity: Number(line.quantity),
      image: line.image,
    }));
  const a = o.shipping_address || {};
  return {
    id: o.id,
    _id: o.id,
    orderId: o.order_number,
    notes: o.notes,
    settlement: o.pay_plan
      ? {
          plan: o.pay_plan,
          days: o.credit_days ?? 4,
          creditAt: o.credit_at,
          dueAt: o.due_at,
          overdue: Date.parse(o.due_at) < Date.now(),
          reference: o.upi_ref,
          review: o.review_state,
        }
      : undefined,
    dispatchVersion: o.updated_at,
    collectedAt: o.cod_collected_at,
    invoiceNumber: o.invoice_number,
    invoiceDate: o.invoice_date,
    customerName: a.contactName || o.profiles?.full_name || "Doctor",
    customerEmail: o.profiles?.email || "",
    clinicName: a.clinicName || o.profiles?.clinic_name,
    contactPhone: a.contactPhone || o.profiles?.phone,
    itemCount: items.reduce((n, i) => n + i.quantity, 0),
    subtotal: Number(o.subtotal),
    taxAmount: Number(o.tax_amount),
    total: Number(o.total_price),
    status: o.order_status,
    paymentStatus: o.payment_status,
    paymentMethod: o.payment_method,
    paymentId: o.payment_id,
    rawDate: o.created_at,
    createdAt: o.created_at,
    date: orderDate.format(new Date(o.created_at)),
    items,
    products: items.map((i) => ({ ...i, brand: i.brand || "" })),
    shippingAddress: { ...a, street: a.street || a.address },
  };
}
function mapProduct(p: any, staff = false): ProductResponse {
  const expired =
    p.expiry_date && p.expiry_date < new Date(Date.now() + 19800000).toISOString().slice(0, 10);
  return {
    _id: p.id,
    id: p.id,
    name: p.name,
    brand: p.brand || "Darsh Dental Depot",
    category: p.category,
    sellingPrice: Number(p.selling_price || 0),
    price: Number(
      p.discount_price > 0 && p.discount_price < p.selling_price
        ? p.discount_price
        : p.selling_price,
    ),
    priceBeforeGst: p.price_before_gst ?? undefined,
    unit: p.unit,
    mrp: p.mrp,
    discountPrice: p.discount_price ? Number(p.discount_price) : undefined,
    stock: !staff && (expired || p.status !== "active") ? 0 : Number(p.stock || 0),
    rating: Number(p.rating || 0),
    reviewCount: Number(p.review_count || 0),
    images:
      Array.isArray(p.images) && p.images.length > 0
        ? p.images
        : ["/site/assets/img/brand/logo-mark-512.png"],
    imageUrl:
      Array.isArray(p.images) && p.images.length > 0
        ? p.images[0]
        : "/site/assets/img/brand/logo-mark-512.png",
    SKU: p.sku || `DDD-${p.id.slice(0, 6).toUpperCase()}`,
    sku: p.sku || `DDD-${p.id.slice(0, 6).toUpperCase()}`,
    description: p.description || "",
    batchNumber: p.batch_number,
    hsnCode: p.hsn_code,
    gstPercentage: Number(p.gst_percentage ?? 0),
    manufacturer: p.manufacturer,
    expiryDate: p.expiry_date,
    status: p.status || "active",
  };
}

// ─── Helper: Map Profile to AuthUser ────────────────────────────────────────
function mapProfileToUser(profile: any, authEmail?: string): AuthUser {
  return {
    _id: profile.id,
    id: profile.id,
    fullName: profile.full_name || "Doctor",
    email: profile.email || authEmail || "",
    role: (profile.role as any) || "doctor",
    profileImage: profile.profile_image,
    isVerified: profile.is_verified ?? true,
    phone: profile.phone,
    clinicName: profile.clinic_name,
    address: profile.address,
    medicalRegistrationNumber: profile.medical_registration_number,
  };
}

// ─── User-Scoped Cart & Wishlist Storage ───────────────────────────────────────
function getCurrentUserScope(): string {
  if (typeof window === "undefined") return "guest";
  try {
    const directUserId = localStorage.getItem("ddd_current_user_id");
    if (directUserId) return directUserId.toLowerCase().trim();
  } catch {
    // ignore
  }
  return "guest";
}

function getCartKey(): string {
  return `ddd_cart_${getCurrentUserScope()}`;
}

function getWishlistKey(): string {
  return `ddd_wishlist_${getCurrentUserScope()}`;
}

export function selectPortalAccount(user: AuthUser) {
  const id = user._id || user.id;
  if (!id) return;
  localStorage.setItem("ddd_current_user_id", id);
  localStorage.setItem("ddd_portal_role", user.role);
  if (user.role !== "doctor") return;
  const guest = readCart("ddd_cart_guest");
  if (!guest.length) return;
  const cart = getLocalCart();
  for (const item of guest) {
    const existing = cart.find((line) => line.productId === item.productId);
    if (existing) existing.quantity += item.quantity;
    else cart.push(item);
  }
  saveLocalCart(cart);
  localStorage.removeItem("ddd_cart_guest");
}

function getLocalCart(): DoctorCartItem[] {
  return readCart(getCartKey());
}

function readCart(key: string): DoctorCartItem[] {
  if (typeof window === "undefined") return [];
  try {
    const items = JSON.parse(localStorage.getItem(key) || "[]");
    return Array.isArray(items)
      ? items.filter(
          (item) =>
            typeof item?.productId === "string" &&
            Number.isSafeInteger(item.quantity) &&
            item.quantity > 0,
        )
      : [];
  } catch {
    return [];
  }
}

function saveLocalCart(items: DoctorCartItem[]) {
  if (typeof window === "undefined") return;
  localStorage.setItem(getCartKey(), JSON.stringify(items));
  try {
    window.dispatchEvent(
      new CustomEvent("ddd_cart_updated", {
        detail: { count: items.reduce((s, i) => s + (i.quantity || 1), 0) },
      }),
    );
  } catch {}
}

export function getLocalWishlist(): DoctorWishlistItem[] {
  if (typeof window === "undefined") return [];
  try {
    const items = JSON.parse(localStorage.getItem(getWishlistKey()) || "[]");
    return Array.isArray(items) ? items.filter(item => typeof item?.productId === "string") : [];
  } catch {
    return [];
  }
}

function saveLocalWishlist(items: DoctorWishlistItem[]) {
  if (typeof window === "undefined") return;
  localStorage.setItem(getWishlistKey(), JSON.stringify(items));
  window.dispatchEvent(new Event("ddd_wishlist_updated"));
}

// ─── Authentication API (Supabase Auth) ─────────────────────────────────────

async function registeredEmail(identifier: string) {
  const value = identifier.trim().toLowerCase();
  if (value.includes("@")) return value;
  throw new ApiError(400, "Use the email address registered to your clinic.");
}

async function activeProfile(id: string, email?: string) {
  const { data: profile, error } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", id)
    .single();
  if (error || !profile) throw new ApiError(503, "Unable to load your account. Please try again.");
  if (profile.is_active === false) {
    await supabase.auth.signOut({ scope: "local" });
    throw new ApiError(403, "This account is inactive. Please contact the depot.");
  }
  return mapProfileToUser(profile, email);
}

async function verifyEmailCode(email: string, code: string, type: "signup" | "email") {
  const { data, error } = await supabase.auth.verifyOtp({ email, token: code.trim(), type });
  if (error || !data.session)
    throw new ApiError(400, "Invalid or expired code. Request a new one.");
  const user = await activeProfile(data.session.user.id, data.session.user.email);
  return {
    success: true,
    message: "Email verified",
    data: {
      user,
      accessToken: data.session.access_token,
      refreshToken: data.session.refresh_token,
    },
  };
}

export const authApi = {
  // Sign up doctor and create profile in Supabase
  register: async (data: RegisterPayload) => {
    const { data: authData, error } = await supabase.auth.signUp({
      email: data.email.toLowerCase().trim(),
      password: data.password,
      options: {
        data: {
          fullName: data.fullName,
          phone: data.phone,
          clinicName: data.clinicName || "",
          address: data.address || "",
          medicalRegistrationNumber: data.medicalRegistrationNumber || "",
          role: "doctor",
        },
      },
    });

    if (error) {
      throw new ApiError(400, error.message);
    }

    // The database signup trigger creates a doctor profile, including when email confirmation is required.
    return {
      success: true,
      needsConfirmation: !authData.session,
      message: authData.session
        ? "Clinic registered."
        : "Check your email to confirm registration.",
    };
  },

  sendRegisterOtp: async (data: RegisterPayload) => {
    const { error } = await supabase.auth.resend({ type: "signup", email: data.email });
    if (error) throw new ApiError(400, error.message);
    return { success: true, message: "Check your email for the new confirmation." };
  },

  verifyRegisterOtp: async (data: { email: string; otp: string }) =>
    verifyEmailCode(data.email, data.otp, "signup"),

  login: async (data: LoginPayload) => {
    const emailToUse = await registeredEmail(data.email || data.identifier || data.phone || "");
    if (!data.password) {
      throw new ApiError(400, "Password is required");
    }

    const { data: authData, error } = await supabase.auth.signInWithPassword({
      email: emailToUse,
      password: data.password,
    });

    if (error) {
      throw new ApiError(401, error.message || "Invalid email or password");
    }

    if (!authData.user) {
      throw new ApiError(401, "User not found");
    }

    const user = await activeProfile(authData.user.id, authData.user.email);
    setTokens(authData.session.access_token, authData.session.refresh_token);

    return {
      success: true,
      message: "Login successful",
      data: {
        user,
        accessToken: authData.session.access_token,
        refreshToken: authData.session.refresh_token,
      },
    };
  },

  sendLoginOtp: async (data: { identifier: string }) => {
    const email = await registeredEmail(data.identifier);
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: {
        shouldCreateUser: false,
        emailRedirectTo: window.location.href,
      },
    });
    if (error) throw new ApiError(400, error.message);
    return {
      success: true,
      target: email.replace(/(.{2})(.*)(?=@)/, "$1***"),
      message: "Check your registered email for a sign-in link or code.",
    };
  },

  verifyLoginOtp: async (data: { identifier: string; otp: string }) =>
    verifyEmailCode(await registeredEmail(data.identifier), data.otp, "email"),

  logout: async () => {
    await supabase.auth.signOut();

    clearTokens();
    return { success: true };
  },

  refreshToken: async (token: string) => {
    const { data, error } = await supabase.auth.refreshSession();
    if (error || !data.session) {
      throw new ApiError(401, "Session expired");
    }
    const profileRes = await supabase
      .from("profiles")
      .select("*")
      .eq("id", data.session.user.id)
      .maybeSingle();
    const user = mapProfileToUser(profileRes.data || {}, data.session.user.email);
    return {
      success: true,
      message: "Refreshed",
      data: {
        user,
        accessToken: data.session.access_token,
      },
    };
  },

  getMe: async () => {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) throw new ApiError(401, "Please sign in.");
    return {
      success: true,
      message: "Profile loaded",
      data: await activeProfile(user.id, user.email),
    };
  },

  forgotPassword: async (email: string) => {
    const redirectUrl =
      typeof window !== "undefined"
        ? `${window.location.origin}/reset-password`
        : "https://darsh-dental-depot.gsmit5605.workers.dev/reset-password";

    const { error } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
      redirectTo: redirectUrl,
    });
    if (error) throw new ApiError(400, error.message);
    return { success: true, message: "Password reset OTP sent to your email." };
  },

  sendPasswordResetOtp: async (identifier: string) => {
    const email = await registeredEmail(identifier);
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: window.location.origin + "/reset-password",
    });
    if (error) throw new ApiError(400, error.message);
    return {
      success: true,
      type: "email" as const,
      target: email.replace(/(.{2})(.*)(?=@)/, "$1***"),
      message: "Check your email for a recovery link or code.",
    };
  },

  verifyPasswordResetOtp: async (data: { identifier: string; otp: string; password: string }) => {
    const email = await registeredEmail(data.identifier);
    const { data: result, error } = await supabase.auth.verifyOtp({
      email,
      token: data.otp.trim(),
      type: "recovery",
    });
    if (error || !result.session) throw new ApiError(400, "Invalid or expired recovery code.");
    const update = await supabase.auth.updateUser({ password: data.password });
    if (update.error) throw new ApiError(400, update.error.message);
    return { success: true, message: "Your password has been reset." };
  },

  resetPassword: async (_token: string, password: string, _confirm: string) => {
    const { error } = await supabase.auth.updateUser({ password });
    if (error) throw new ApiError(400, error.message);
    return { success: true, message: "Password updated successfully!" };
  },
};

// ─── Products API (Supabase Database) ───────────────────────────────────────

export const productsApi = {
  getProducts: async (_recommended = false) => {
    return { success: true as const, message: "OK", data: await withTraining() };
  },
  related: async (id: string, category: string) => {
    const { data, error } = await supabase
      .from("products")
      .select("*")
      .eq("status", "active")
      .eq("category", category)
      .neq("id", id)
      .limit(4);
    if (error) throw new ApiError(503, error.message);
    return data.map((p) => mapProduct(p));
  },

  getProductById: async (id: string) => {
    const { data, error } = await supabase
      .from("products")
      .select("*")
      .neq("status", "inactive")
      .eq("id", id)
      .single();

    if (error || !data) {
      throw new ApiError(404, "Product not found");
    }

    return { success: true as const, message: "OK", data: mapProduct(data) };
  },
};

// ─── Doctor API ─────────────────────────────────────────────────────────────

export async function liveCatalog(inventory = false) {
  return catalog(inventory);
}
export async function confirmDraftCart(
  uid: string,
  lines: { id: string; quantity: number; price: number }[],
) {
  if (!lines.length || lines.length > 50) throw Error();
  const { data, error } = await supabase
    .from("products")
    .select("id,name,brand,images,stock,status,expiry_date,selling_price,discount_price")
    .in(
      "id",
      lines.map((l) => l.id),
    );
  if (error || !data || getCurrentUserScope() !== uid) throw Error();
  const cart = getLocalCart();
  for (const line of lines) {
    const raw = data.find((p) => p.id === line.id);
    if (!raw) throw Error();
    const p = mapProduct(raw),
      existing = cart.find((c) => c.productId === line.id),
      total = line.quantity + (existing?.quantity || 0);
    if (
      !Number.isInteger(line.quantity) ||
      line.quantity < 1 ||
      total > 1000 ||
      p.stock < total ||
      p.price !== line.price
    )
      throw Error();
    if (existing) Object.assign(existing, { quantity: total, price: line.price, stock: p.stock });
    else
      cart.push({
        cartItemId: "cart-" + crypto.randomUUID(),
        productId: p._id,
        name: p.name,
        brand: p.brand,
        imageUrl: p.imageUrl || "",
        quantity: total,
        price: line.price,
        stock: p.stock,
      });
  }
  if (cart.length > 50) throw Error();
  saveLocalCart(cart);
}

export const doctorApi = {
  getProfile: async () => {
    const me = await authApi.getMe();
    return {
      success: true as const,
      message: "OK",
      data: {
        name: me.data.fullName,
        email: me.data.email,
        clinicName: me.data.clinicName || "",
        phone: me.data.phone || "",
        address: me.data.address || "",
      },
    };
  },

  updateProfile: async (data: Partial<DoctorProfile>) => {
    const { data: userData } = await supabase.auth.getUser();
    if (!userData.user) throw new ApiError(401, "Not logged in");

    const { error } = await supabase
      .from("profiles")
      .update({
        full_name: data.name,
        profile_image: data.profileImage,
        medical_registration_number: data.medicalRegistrationNumber,
        clinic_name: data.clinicName,
        phone: data.phone,
        address: data.address,
      })
      .eq("id", userData.user.id)
      .select("id")
      .single();
    if (error) throw new ApiError(400, "Profile update failed");

    return { success: true as const, message: "Profile updated" };
  },

  getStats: async () => {
    const { data: userData } = await supabase.auth.getUser();
    const cart = getLocalCart();
    const wishlist = getLocalWishlist();

    let activeOrdersCount = 0;
    let totalSpent = 0;

    if (userData?.user) {
      const orders = await readPages((from, to) =>
        supabase
          .from("orders")
          .select("total_price, order_status", { count: "exact" })
          .eq("user_id", userData.user.id)
          .order("id")
          .range(from, to),
      );

      if (orders) {
        orders.forEach((o) => {
          if (o.order_status !== "cancelled") totalSpent += Number(o.total_price || 0);
          if (o.order_status !== "delivered" && o.order_status !== "cancelled") {
            activeOrdersCount += 1;
          }
        });
      }
    }

    return {
      success: true as const,
      message: "OK",
      data: {
        activeOrders: activeOrdersCount,
        wishlistCount: wishlist.length,
        totalSpent,
        cartItems: cart.reduce((sum, item) => sum + item.quantity, 0),
        spentChangePercent: 0,
      },
    };
  },

  getCart: async () => {
    const items = getLocalCart();
    if (items.length) {
      const before = JSON.stringify(items);
      const { data, error } = await supabase
        .from("products")
        .select("*")
        .in(
          "id",
          items.map((i) => i.productId),
        );
      if (error) throw new ApiError(503, "Unable to refresh prices. Please retry.");
      for (const i of items) {
        const row = data.find((p) => p.id === i.productId);
        if (!row) {
          i.stock = 0;
          continue;
        }
        const product = mapProduct(row);
        Object.assign(i, {
          price: product.price,
          stock: product.stock,
          name: product.name,
          brand: product.brand,
          imageUrl: product.imageUrl,
        });
      }
      if (JSON.stringify(getLocalCart()) !== before)
        return { success: true as const, message: "Cart updated", data: getLocalCart() };
      if (JSON.stringify(items) !== before) saveLocalCart(items);
    }
    return { success: true as const, message: "OK", data: items };
  },

  getCartCount: (): number => {
    const items = getLocalCart();
    return items.reduce((sum, item) => sum + (item.quantity || 1), 0);
  },

  addToCart: async (productId: string, quantity = 1, expectedPrice?: number) => {
    const scope = getCurrentUserScope();
    const productRes = await productsApi.getProductById(productId);
    if (scope !== getCurrentUserScope()) throw new ApiError(409, "Account changed. Try again.");
    const p = productRes.data;
    const cart = getLocalCart();
    const existing = cart.find((i) => i.productId === productId);

    if (
      (!existing && cart.length >= 50) ||
      !Number.isInteger(quantity) ||
      quantity < 1 ||
      quantity + (existing?.quantity ?? 0) > 1000 ||
      p.status !== "active" ||
      p.stock < quantity + (existing?.quantity ?? 0)
    ) {
      throw new ApiError(400, "The requested quantity is unavailable.");
    }
    const price =
      p.discountPrice && p.discountPrice > 0 && p.discountPrice < p.sellingPrice
        ? p.discountPrice
        : p.sellingPrice;
    if (expectedPrice !== undefined && expectedPrice !== price)
      throw new ApiError(409, "Price changed. Review the product again.");
    if (existing) {
      existing.quantity += quantity;
      existing.stock = p.stock;
      existing.price = price;
    } else {
      cart.push({
        cartItemId: "cart-" + Math.random().toString(36).substr(2, 9),
        productId: p._id,
        name: p.name,
        brand: p.brand,
        imageUrl: p.imageUrl || p.images[0] || "",
        price,
        quantity,
        stock: p.stock,
      });
    }

    saveLocalCart(cart);
    return { success: true as const, message: "Added to cart", data: cart };
  },

  updateCartItem: async (id: string, quantity: number) => {
    let cart = getLocalCart();
    const line = cart.find((i) => i.cartItemId === id || i.productId === id);
    if (
      !Number.isInteger(quantity) ||
      quantity > 1000 ||
      (quantity > (line?.stock ?? 1000) && quantity > (line?.quantity ?? 0))
    )
      throw new ApiError(400, "Requested quantity is unavailable.");
    if (quantity <= 0) {
      cart = cart.filter((i) => i.cartItemId !== id && i.productId !== id);
    } else {
      cart = cart.map((i) => (i.cartItemId === id || i.productId === id ? { ...i, quantity } : i));
    }
    saveLocalCart(cart);
    return { success: true as const, message: "Cart updated", data: cart };
  },

  removeFromCart: async (id: string) => {
    const cart = getLocalCart().filter((i) => i.cartItemId !== id && i.productId !== id);
    saveLocalCart(cart);
    return { success: true as const, message: "Removed from cart", data: cart };
  },

  getWishlist: async () => {
    const items = getLocalWishlist();
    return { success: true as const, message: "OK", data: items };
  },

  addToWishlist: async (productId: string) => {
    const scope = getCurrentUserScope();
    const productRes = await productsApi.getProductById(productId);
    if (scope !== getCurrentUserScope()) throw new ApiError(409, "Account changed. Try again.");
    const p = productRes.data;
    const wishlist = getLocalWishlist();

    if (!wishlist.find((w) => w.productId === productId)) {
      wishlist.push({
        wishlistItemId: "wish-" + Math.random().toString(36).substr(2, 9),
        productId: p._id,
        name: p.name,
        brand: p.brand,
        price: p.discountPrice || p.sellingPrice || 0,
        stock: p.stock,
        rating: p.rating,
        reviewCount: p.reviewCount,
        imageUrl: p.imageUrl || p.images[0] || "",
      });
    }

    saveLocalWishlist(wishlist);
    return { success: true as const, message: "Added to wishlist", data: wishlist };
  },

  removeFromWishlist: async (id: string) => {
    const wishlist = getLocalWishlist().filter(
      (w) => w.wishlistItemId !== id && w.productId !== id,
    );
    saveLocalWishlist(wishlist);
    return { success: true as const, message: "Removed from wishlist", data: wishlist };
  },

  getActiveOrder: async () => {
    const { data: userData } = await supabase.auth.getUser();
    if (!userData?.user) return { success: true as const, message: "OK", data: null };

    const { data, error } = await supabase
      .from("orders")
      .select("*,order_items(*)")
      .eq("user_id", userData.user.id)
      .not("order_status", "in", "(delivered,cancelled)")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) throw new ApiError(503, error.message);
    return { success: true as const, message: "OK", data: data ? clinicOrder(data) : null };
  },
  getOrderHistory: async () => {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (!session) throw Error("Please sign in again.");
    const rows = await readPages((from, to) =>
      supabase
        .from("orders")
        .select("*,order_items(*)", { count: "exact" })
        .eq("user_id", session.user.id)
        .order("created_at", { ascending: false })
        .order("id")
        .range(from, to),
    );
    return { success: true as const, message: "OK", data: rows.map(clinicOrder) };
  },
  placeOrder: async (payload: PlaceOrderPayload) => {
    const { data: userData } = await supabase.auth.getUser();
    if (!userData?.user) throw new ApiError(401, "Please log in to place an order");

    const cart = getLocalCart();
    if (cart.length === 0) throw new ApiError(400, "Your cart is empty");

    if (JSON.stringify(cart) !== JSON.stringify(payload.reviewedItems))
      throw new ApiError(409, "Your cart changed. Review the latest total before ordering.");
    const items = cart.map((item) => ({
      product_id: item.productId,
      quantity: item.quantity,
      expected_price: item.price,
    }));
    const key = getCartKey() + "_checkout";
    const fingerprint = JSON.stringify([
      items,
      payload.address,
      payload.paymentMethod,
      payload.notes,
    ]);
    const previous = sessionStorage.getItem(key);
    const requestId =
      previous?.slice(36) === fingerprint ? previous.slice(0, 36) : crypto.randomUUID();
    sessionStorage.setItem(key, requestId + fingerprint);
    // 1. Primary: Use secure server-side RPC to create order with database-verified prices and atomic stock deduction
    const { data: rpcData, error: rpcErr } = await supabase.rpc("create_doctor_order", {
      p_items: items,
      p_payment_method: payload.paymentMethod,
      p_shipping_address: { ...payload.address, requestId },
      p_notes: payload.notes || "",
    });

    if (rpcErr || !rpcData || !rpcData.success) {
      const msg =
        rpcData?.message ||
        rpcErr?.message ||
        "Secure checkout is currently unavailable. Please contact depot support.";
      console.error("Order creation failed:", msg, rpcErr);
      throw new ApiError(400, msg);
    }

    // Clear cart only upon verified order creation
    if (JSON.stringify(cart) === JSON.stringify(getLocalCart())) saveLocalCart([]);
    sessionStorage.removeItem(key);

    return {
      success: true as const,
      message: "Order placed successfully!",
      data: {
        orderId: rpcData.order_number,
        dbOrderId: rpcData.order_id,
        amount: Number(rpcData.total_price) * 100,
        currency: "INR",
        total: Number(rpcData.total_price),
        paymentMethod: payload.paymentMethod,
        message: "Order confirmed for Vadodara clinic dispatch!",
      },
    };
  },

  cancelOrder: async (id: string) => {
    // Invoke secure atomic PostgreSQL RPC
    const { data, error } = await supabase.rpc("cancel_doctor_order", { p_order_id: id });

    if (error) {
      console.error("Cancel order error:", error);
      throw new ApiError(400, error.message || "Failed to cancel order");
    }

    if (data && !data.success) {
      throw new ApiError(400, data.message || "Failed to cancel order");
    }

    return { success: true as const, message: data?.message || "Order cancelled successfully" };
  },

  createRazorpayOrder: async (orderId: string) => {
    const { data: sessionData } = await supabase.auth.getSession();
    const token = sessionData?.session?.access_token;

    const res = await fetch("/api/create-razorpay-order", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ orderId }),
    });

    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json.success) {
      const msg = json.message || "Failed to initialize payment gateway order";
      console.error("Create Razorpay order error:", msg);
      throw new ApiError(res.status || 500, msg);
    }

    return {
      success: true as const,
      data: {
        razorpayOrderId: json.razorpayOrderId as string,
        amount: json.amount as number,
        currency: (json.currency || "INR") as string,
        keyId: (json.keyId || "") as string,
      },
    };
  },

  verifyRazorpayPayment: async (data: {
    orderId: string;
    razorpayOrderId?: string;
    razorpayPaymentId: string;
    razorpaySignature?: string;
  }) => {
    // Call server-side verification endpoint on Cloudflare Worker
    const { data: sessionData } = await supabase.auth.getSession();
    const token = sessionData?.session?.access_token;

    const res = await fetch("/api/verify-razorpay-payment", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(data),
    });

    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json.success) {
      const msg = json.message || "Failed to verify payment with server";
      console.error("Payment verification server error:", msg);
      throw new ApiError(res.status || 500, msg);
    }

    return { success: true as const, message: "Payment verified successfully" };
  },
};

// ─── Shop & Admin API ───────────────────────────────────────────────────────

export const shopApi = {
  // A missing private table must never route purchase costs into the public catalog.
  getProductCost: async (id?: string) => {
    if (privateCostsAvailable === false) return null;
    const query = supabase.from("product_costs").select("cost");
    const { data, error } = await (id ? query.eq("product_id", id) : query.limit(0)).maybeSingle();
    if (error) return null;
    return { cost: Number(data?.cost || 0) };
  },
  getProducts: async () => {
    return { success: true as const, message: "OK", data: await withTraining(true) };
  },

  createProduct: async (data: CreateProductPayload) => {
    const { data: prod, error } = await supabase
      .from("products")
      .insert([
        {
          name: data.name,
          category: data.category,
          description: data.description || "",
          brand: data.brand || "Darsh Dental Depot",
          manufacturer: data.manufacturer || "",
          ...(data.costInput !== undefined ? { cost_input: data.costInput } : {}),
          selling_price: data.sellingPrice || data.price || 0,
          stock: data.stock || 0,
          images: data.images || (data.imageUrl ? [data.imageUrl] : []),
          hsn_code: data.hsnCode,
          gst_percentage: data.gstPercentage,
          price_before_gst: data.priceBeforeGst,
          expiry_date: data.expiryDate || null,
          sku: data.sku || undefined,
          unit: data.unit,
          mrp: data.mrp ?? null,
          batch_number: data.batchNumber,
          status: data.stock > 0 ? "active" : "out_of_stock",
        },
      ])
      .select()
      .single();

    if (error || !prod) throw new ApiError(400, error?.message || "Failed to create product");
    void siteContentApi.refreshPublicSite();
    return { success: true as const, message: "Product created", data: mapProduct(prod) };
  },

  updateProduct: async (
    id: string,
    data: Partial<CreateProductPayload>,
    previousStock?: number,
  ) => {
    const updateObj: any = {};
    if (data.priceBeforeGst !== undefined) updateObj.price_before_gst = data.priceBeforeGst;
    if (data.unit) updateObj.unit = data.unit;
    if (data.sku) updateObj.sku = data.sku;
    if (data.expiryDate !== undefined) updateObj.expiry_date = data.expiryDate || null;
    if ("mrp" in data) updateObj.mrp = data.mrp ?? null;
    if (data.name) updateObj.name = data.name;
    if (data.category) updateObj.category = data.category;
    if (data.description !== undefined) updateObj.description = data.description;
    if (data.brand !== undefined) updateObj.brand = data.brand;
    if (data.manufacturer !== undefined) updateObj.manufacturer = data.manufacturer;
    if (data.costInput !== undefined) updateObj.cost_input = data.costInput;
    if (data.priceBeforeGst !== undefined) updateObj.discount_price = null;
    if (data.sellingPrice !== undefined) updateObj.selling_price = data.sellingPrice;
    if (data.stock !== undefined) {
      updateObj.stock = data.stock;
      updateObj.status = data.stock > 0 ? "active" : "out_of_stock";
    }
    if (data.images !== undefined) updateObj.images = data.images;
    if (data.hsnCode !== undefined) updateObj.hsn_code = data.hsnCode;
    if (data.gstPercentage !== undefined) updateObj.gst_percentage = data.gstPercentage;
    if (data.batchNumber !== undefined) updateObj.batch_number = data.batchNumber;

    let update = supabase.from("products").update(updateObj).eq("id", id);
    if (previousStock != null) update = update.eq("stock", previousStock);
    const { data: prod, error } = await update.select().maybeSingle();
    if (!error && !prod)
      throw new ApiError(409, "Stock changed while editing. Reload products before saving.");

    if (error || !prod) throw new ApiError(400, error?.message || "Failed to update product");
    void siteContentApi.refreshPublicSite();
    return { success: true as const, message: "Product updated", data: mapProduct(prod) };
  },

  deleteProduct: async (id: string) => {
    const { error } = await supabase.from("products").delete().eq("id", id).select("id").single();
    if (error) throw new ApiError(400, error.message);
    void siteContentApi.refreshPublicSite();
    return { success: true as const, message: "Product deleted", data: null };
  },

  getBookOrder: async (id: string) => {
    const { data, error } = await supabase
      .from("orders")
      .select("*, profiles(full_name, email, phone, clinic_name), order_items(*)")
      .eq("id", id)
      .single();
    if (error) throw error;
    return orderSummary(data) as ShopOrder;
  },
  getOrders: async () => {
    const rows = await readPages((from, to) =>
      supabase
        .from("orders")
        .select("*, profiles(full_name, email, phone, clinic_name), order_items(*)", {
          count: "exact",
        })
        .order("created_at", { ascending: false })
        .order("id")
        .range(from, to),
    );
    return { success: true as const, message: "OK", data: rows.map(orderSummary) as ShopOrder[] };
  },
  collectCod: async (order: ShopOrder) => {
    const { data, error } = await supabase.rpc("record_cod_collection", {
      p_order_id: order._id,
      p_total: order.total,
    });
    if (error || data !== true)
      throw new ApiError(409, "Cannot record this payment. Refresh the order to check its status.");
  },
  updateOrderStatus: async (id: string, status: string) => {
    if (status.toLowerCase() === "cancelled") await doctorApi.cancelOrder(id);
    else {
      const { error } = await supabase
        .from("orders")
        .update({ order_status: status.toLowerCase(), updated_at: new Date().toISOString() })
        .eq("id", id)
        .select("id")
        .single();
      if (error)
        throw new ApiError(
          400,
          "Unable to update this order. Check its payment and current status.",
        );
    }
    return { success: true as const, message: "Order updated", data: null };
  },
  getStats: async () => {
    const orders = await readPages((from, to) =>
      supabase
        .from("orders")
        .select("total_price, order_status, created_at", { count: "exact" })
        .order("id")
        .range(from, to),
    );
    const customers = await readPages((from, to) =>
      supabase
        .from("profiles")
        .select("id, created_at", { count: "exact" })
        .eq("role", "doctor")
        .order("id")
        .range(from, to),
    );

    const validOrders = (orders || []).filter((o) => o.order_status !== "cancelled");
    const revenue = validOrders.reduce((sum, o) => sum + Number(o.total_price || 0), 0);
    const totalOrdersCount = (orders || []).length;
    const totalCustomersCount = (customers || []).length;

    // Calculate real week-over-week changes
    const oneWeekAgo = new Date();
    oneWeekAgo.setDate(oneWeekAgo.getDate() - 7);
    const twoWeeksAgo = new Date();
    twoWeeksAgo.setDate(twoWeeksAgo.getDate() - 14);

    const thisWeekOrders = (orders || []).filter((o) => new Date(o.created_at) >= oneWeekAgo);
    const prevWeekOrders = (orders || []).filter(
      (o) => new Date(o.created_at) >= twoWeeksAgo && new Date(o.created_at) < oneWeekAgo,
    );

    const thisWeekRev = thisWeekOrders.reduce((s, o) => s + Number(o.total_price || 0), 0);
    const prevWeekRev = prevWeekOrders.reduce((s, o) => s + Number(o.total_price || 0), 0);

    const calcChange = (curr: number, prev: number) => {
      if (prev === 0) return curr > 0 ? 100 : 0;
      return Math.round(((curr - prev) / prev) * 100);
    };

    return {
      success: true as const,
      message: "OK",
      data: {
        totalSales: validOrders.length,
        revenue,
        orders: totalOrdersCount,
        customers: totalCustomersCount,
        weeklyChanges: {
          sales: calcChange(thisWeekOrders.length, prevWeekOrders.length),
          revenue: calcChange(thisWeekRev, prevWeekRev),
          orders: calcChange(thisWeekOrders.length, prevWeekOrders.length),
          customers: 0,
        },
      },
    };
  },

  getInventory: async () => {
    const loadingPractice = trainingProducts().catch(() => []);
    const products = await readPages((from, to) =>
      supabase
        .from("products")
        .select(
          "id,sku,name,stock,status,images,category,brand,low_stock_threshold,expiry_date,batch_number,unit",
          { count: "exact" },
        )
        .order("name")
        .order("id")
        .range(from, to),
    );
    const mapped = (products || []).map((p: any) => ({
      _id: p.id,
      sku: p.sku || `DDD-${p.id.slice(0, 6)}`,
      productName: p.name,
      image: p.images?.[0],
      category: p.category,
      brand: p.brand,
      threshold: 4,
      batch: p.batch_number,
      expiry: p.expiry_date,
      unit: p.unit,
      stock: p.stock,
      status: p.status,
    }));
    const practice = await loadingPractice;
    const samples = practice.map((p) => ({
      _id: p._id,
      sku: p.sku!,
      productName: p.name,
      image: p.imageUrl,
      category: p.category,
      brand: p.brand,
      stock: p.stock,
      status: "Training",
      threshold: 4,
    }));
    return { success: true as const, message: "OK", data: [...mapped, ...samples] };
  },

  getCustomers: async () => {
    const profiles = await readPages((from, to) =>
      supabase
        .from("profiles")
        .select("*", { count: "exact" })
        .eq("role", "doctor")
        .order("created_at", { ascending: false })
        .order("id")
        .range(from, to),
    );

    const orders = await readPages((from, to) =>
      supabase
        .from("orders")
        .select("user_id, total_price, order_status, created_at", { count: "exact" })
        .order("created_at", { ascending: false })
        .order("id")
        .range(from, to),
    );

    // Aggregate real orders and spending per doctor
    const ordersByUser: Record<
      string,
      {
        count: number;
        spent: number;
        lastOrderDate?: string;
        delivered: number;
        pending: number;
        processing: number;
        shipped: number;
        cancelled: number;
      }
    > = {};

    (orders || []).forEach((o: any) => {
      if (!o.user_id) return;
      if (!ordersByUser[o.user_id]) {
        ordersByUser[o.user_id] = {
          count: 0,
          spent: 0,
          lastOrderDate: o.created_at,
          delivered: 0,
          pending: 0,
          processing: 0,
          shipped: 0,
          cancelled: 0,
        };
      }
      ordersByUser[o.user_id].count += 1;
      const status = (o.order_status || "pending").toLowerCase();
      if (status === "delivered") ordersByUser[o.user_id].delivered += 1;
      else if (status === "cancelled") ordersByUser[o.user_id].cancelled += 1;
      else if (status === "shipped") ordersByUser[o.user_id].shipped += 1;
      else if (status === "processing") ordersByUser[o.user_id].processing += 1;
      else ordersByUser[o.user_id].pending += 1;

      if (o.order_status !== "cancelled") {
        ordersByUser[o.user_id].spent += Number(o.total_price || 0);
      }
    });

    const mapped: ShopCustomer[] = (profiles || []).map((p: any) => {
      const stats = ordersByUser[p.id] || {
        count: 0,
        spent: 0,
        delivered: 0,
        pending: 0,
        processing: 0,
        shipped: 0,
        cancelled: 0,
      };
      const aov = stats.count > 0 ? Math.round(stats.spent / stats.count) : 0;
      const memberSince = p.created_at
        ? new Date(p.created_at).toLocaleDateString("en-IN", {
            day: "numeric",
            month: "short",
            year: "numeric",
          })
        : "—";

      return {
        _id: p.id,
        name: p.full_name || "Doctor",
        profileImage: p.profile_image,
        email: p.email,
        phone: p.phone || "",
        clinicName: p.clinic_name || "",
        address: p.address || "",
        medicalRegistrationNumber: p.medical_registration_number || "",
        isVerified: p.is_verified ?? false,
        createdAt: p.created_at,
        memberSince,
        orders: stats.count,
        spent: stats.spent,
        aov,
        lastOrderDate: stats.lastOrderDate
          ? new Date(stats.lastOrderDate).toLocaleDateString("en-IN", {
              day: "numeric",
              month: "short",
              year: "numeric",
            })
          : undefined,
        statusBreakdown: {
          delivered: stats.delivered,
          pending: stats.pending,
          processing: stats.processing,
          shipped: stats.shipped,
          cancelled: stats.cancelled,
        },
      };
    });

    return { success: true as const, message: "OK", data: mapped };
  },

  getCustomerHistory: async (customerId: string) => {
    // 1. Fetch profile
    const { data: profile, error: profileErr } = await supabase
      .from("profiles")
      .select("*")
      .eq("id", customerId)
      .single();

    if (profileErr || !profile) {
      throw new ApiError(404, "Customer not found");
    }

    // 2. Fetch all orders with order_items
    const { data: orders, error: ordersErr } = await supabase
      .from("orders")
      .select("*, order_items(*)")
      .eq("user_id", customerId)
      .order("created_at", { ascending: false });

    if (ordersErr) {
      throw new ApiError(500, "Failed to load customer orders");
    }

    // 3. Map transactions
    const transactions: CustomerOrderTransaction[] = (orders || []).map((o: any) => {
      const items: CustomerTransactionItem[] = (o.order_items || []).map((item: any) => ({
        id: item.id,
        productId: item.product_id,
        name: item.name,
        quantity: Number(item.quantity || 1),
        price: Number(item.price || 0),
        total: Number(item.quantity || 1) * Number(item.price || 0),
        image: item.image,
      }));

      return {
        id: o.id,
        orderId: o.order_number,
        date: new Date(o.created_at).toLocaleDateString("en-IN", {
          day: "numeric",
          month: "short",
          year: "numeric",
          hour: "2-digit",
          minute: "2-digit",
        }),
        rawDate: o.created_at,
        totalPrice: Number(o.total_price || 0),
        subtotal: Number(o.subtotal || o.total_price || 0),
        taxAmount: Number(o.tax_amount || 0),
        invoiceNumber: o.invoice_number,
        orderStatus: o.order_status || "pending",
        paymentStatus: o.payment_status || "pending",
        paymentMethod: o.payment_method || "cod",
        paymentId: o.payment_id || undefined,
        shippingAddress: o.shipping_address,
        notes: o.notes,
        items,
      };
    });

    // 4. Calculate Lifetime Stats
    const totalOrders = transactions.length;
    const validOrders = transactions.filter((t) => t.orderStatus !== "cancelled");
    const ltv = validOrders.reduce((sum, t) => sum + t.totalPrice, 0);
    const aov = validOrders.length > 0 ? Math.round(ltv / validOrders.length) : 0;
    const completedOrders = transactions.filter((t) => t.orderStatus === "delivered").length;
    const pendingOrders = transactions.filter(
      (t) =>
        t.orderStatus === "pending" ||
        t.orderStatus === "processing" ||
        t.orderStatus === "shipped",
    ).length;
    const cancelledOrders = transactions.filter((t) => t.orderStatus === "cancelled").length;

    // Payment methods counts
    const methodCounts: Record<string, number> = {};
    transactions.forEach((t) => {
      methodCounts[t.paymentMethod] = (methodCounts[t.paymentMethod] || 0) + 1;
    });
    const preferredPaymentMethod = Object.entries(methodCounts).sort((a, b) => b[1] - a[1])[0]?.[0];

    const firstOrderDate =
      transactions.length > 0
        ? new Date(transactions[transactions.length - 1].rawDate).toLocaleDateString("en-IN", {
            day: "numeric",
            month: "short",
            year: "numeric",
          })
        : undefined;

    const lastOrderDate =
      transactions.length > 0
        ? new Date(transactions[0].rawDate).toLocaleDateString("en-IN", {
            day: "numeric",
            month: "short",
            year: "numeric",
          })
        : undefined;

    // 5. Month-by-Month & Year-by-Year Aggregations
    const monthNames = [
      "Jan",
      "Feb",
      "Mar",
      "Apr",
      "May",
      "Jun",
      "Jul",
      "Aug",
      "Sep",
      "Oct",
      "Nov",
      "Dec",
    ];
    const monthMap: Record<string, CustomerMonthlySpending> = {};
    const yearMap: Record<string, CustomerYearlySpending> = {};

    // Sort chronologically ascending for timeline grouping
    const chronoOrders = [...transactions].reverse();

    chronoOrders.forEach((o) => {
      const d = new Date(o.rawDate);
      const year = d.getFullYear();
      const month = d.getMonth() + 1;
      const monthKey = `${year}-${String(month).padStart(2, "0")}`;
      const yearKey = `${year}`;

      // Initialize monthly bucket
      if (!monthMap[monthKey]) {
        monthMap[monthKey] = {
          year,
          month,
          monthName: monthNames[month - 1],
          label: `${monthNames[month - 1]} ${year}`,
          totalSpent: 0,
          ordersCount: 0,
          itemsPurchased: [],
        };
      }

      // Initialize yearly bucket
      if (!yearMap[yearKey]) {
        yearMap[yearKey] = {
          year,
          totalSpent: 0,
          ordersCount: 0,
          months: [],
        };
      }

      monthMap[monthKey].ordersCount += 1;
      yearMap[yearKey].ordersCount += 1;

      if (o.orderStatus !== "cancelled") {
        monthMap[monthKey].totalSpent += o.totalPrice;
        yearMap[yearKey].totalSpent += o.totalPrice;
      }

      // Aggregate items purchased in that month
      o.items.forEach((item) => {
        const existingItem = monthMap[monthKey].itemsPurchased.find((i) => i.name === item.name);
        if (existingItem) {
          existingItem.quantity += item.quantity;
          existingItem.total += item.total;
        } else {
          monthMap[monthKey].itemsPurchased.push({
            name: item.name,
            quantity: item.quantity,
            total: item.total,
          });
        }
      });
    });

    const monthlyTimeline = Object.values(monthMap).sort((a, b) => {
      if (a.year !== b.year) return b.year - a.year;
      return b.month - a.month;
    });

    // Populate yearly months
    Object.values(yearMap).forEach((y) => {
      y.months = monthlyTimeline.filter((m) => m.year === y.year);
    });

    const yearlyBreakdown = Object.values(yearMap).sort((a, b) => b.year - a.year);

    const customerProfile: ShopCustomer = {
      _id: profile.id,
      name: profile.full_name || "Doctor",
      profileImage: profile.profile_image,
      email: profile.email,
      phone: profile.phone || "",
      clinicName: profile.clinic_name || "",
      address: profile.address || "",
      medicalRegistrationNumber: profile.medical_registration_number || "",
      isVerified: profile.is_verified ?? false,
      createdAt: profile.created_at,
      memberSince: profile.created_at
        ? new Date(profile.created_at).toLocaleDateString("en-IN", {
            day: "numeric",
            month: "short",
            year: "numeric",
          })
        : "—",
      orders: totalOrders,
      spent: ltv,
      aov,
      lastOrderDate,
      statusBreakdown: {
        delivered: completedOrders,
        pending: pendingOrders,
        processing: 0,
        shipped: 0,
        cancelled: cancelledOrders,
      },
    };

    const historyData: CustomerHistoryData = {
      profile: customerProfile,
      lifetimeStats: {
        ltv,
        totalOrders,
        aov,
        firstOrderDate,
        lastOrderDate,
        completedOrders,
        pendingOrders,
        cancelledOrders,
        preferredPaymentMethod,
      },
      yearlyBreakdown,
      monthlyTimeline,
      transactions,
    };

    return { success: true as const, message: "OK", data: historyData };
  },

  getWeeklySales: async () => {
    const dayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    const now = new Date();
    const startOfWeek = new Date(now);
    const dayIndex = now.getDay(); // 0 = Sun
    const diffToMonday = (dayIndex + 6) % 7;
    startOfWeek.setDate(now.getDate() - diffToMonday);
    startOfWeek.setHours(0, 0, 0, 0);

    const orders = await readPages((from, to) =>
      supabase
        .from("orders")
        .select("total_price, created_at, order_status", { count: "exact" })
        .gte("created_at", startOfWeek.toISOString())
        .neq("order_status", "cancelled")
        .order("id")
        .range(from, to),
    );

    const daysOrder = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
    const salesByDay: Record<string, number> = {
      Mon: 0,
      Tue: 0,
      Wed: 0,
      Thu: 0,
      Fri: 0,
      Sat: 0,
      Sun: 0,
    };

    (orders || []).forEach((o) => {
      const d = new Date(o.created_at);
      const name = dayNames[d.getDay()];
      if (salesByDay[name] !== undefined) {
        salesByDay[name] += Number(o.total_price || 0);
      }
    });

    const result = daysOrder.map((day) => ({
      day,
      sales: salesByDay[day],
    }));

    return { success: true as const, message: "OK", data: result };
  },

  getMonthlyTrend: async () => {
    const monthNames = [
      "Jan",
      "Feb",
      "Mar",
      "Apr",
      "May",
      "Jun",
      "Jul",
      "Aug",
      "Sep",
      "Oct",
      "Nov",
      "Dec",
    ];
    const now = new Date();
    const resultMonths: { month: string; sales: number; orders: number; key: string }[] = [];

    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const name = monthNames[d.getMonth()];
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      resultMonths.push({ month: name, sales: 0, orders: 0, key });
    }

    const sixMonthsAgo = new Date(now.getFullYear(), now.getMonth() - 5, 1);
    const orders = await readPages((from, to) =>
      supabase
        .from("orders")
        .select("total_price, created_at, order_status", { count: "exact" })
        .gte("created_at", sixMonthsAgo.toISOString())
        .order("id")
        .range(from, to),
    );

    (orders || []).forEach((o) => {
      const d = new Date(o.created_at);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      const entry = resultMonths.find((m) => m.key === key);
      if (entry) {
        entry.orders += 1;
        if (o.order_status !== "cancelled") {
          entry.sales += Number(o.total_price || 0);
        }
      }
    });

    const mapped = resultMonths.map(({ month, sales, orders }) => ({ month, sales, orders }));
    return { success: true as const, message: "OK", data: mapped };
  },

  getCategoryShare: async () => {
    const products = await readPages((from, to) =>
      supabase.from("products").select("category", { count: "exact" }).order("id").range(from, to),
    );

    const counts: Record<string, number> = {};
    (products || []).forEach((p) => {
      const cat = p.category || "General";
      counts[cat] = (counts[cat] || 0) + 1;
    });

    const mapped = Object.entries(counts).map(([name, value]) => ({ name, value }));
    return { success: true as const, message: "OK", data: mapped };
  },

  getProductPerformance: async () => {
    const items = await readPages((from, to) =>
      supabase
        .from("order_items")
        .select("name, quantity", { count: "exact" })
        .order("id")
        .range(from, to),
    );

    const unitsByName: Record<string, number> = {};
    (items || []).forEach((item) => {
      unitsByName[item.name] = (unitsByName[item.name] || 0) + Number(item.quantity || 1);
    });

    let mapped = Object.entries(unitsByName)
      .map(([productName, unitsSold]) => ({ productName, unitsSold }))
      .sort((a, b) => b.unitsSold - a.unitsSold)
      .slice(0, 5);

    if (mapped.length === 0) {
      const { data: prods } = await supabase.from("products").select("name").limit(3);
      mapped = (prods || []).map((p) => ({ productName: p.name, unitsSold: 0 }));
    }

    return { success: true as const, message: "OK", data: mapped };
  },
};

// ─── Admin API ──────────────────────────────────────────────────────────────

const userApi = {
  getAllUsers: async () => {
    const profiles = await readPages((from, to) =>
      supabase
        .from("profiles")
        .select("*", { count: "exact" })
        .order("created_at", { ascending: false })
        .order("id")
        .range(from, to),
    );
    const users: User[] = (profiles || []).map((p: any) => ({
      _id: p.id,
      id: p.id,
      fullName: p.full_name,
      email: p.email,
      role: p.role,
      phone: p.phone || "",
      clinicName: p.clinic_name,
      address: p.address,
      profileImage: p.profile_image,
      isVerified: p.is_verified,
      isActive: p.is_active,
      createdAt: p.created_at,
      updatedAt: p.updated_at,
    }));
    return {
      success: true as const,
      message: "OK",
      data: {
        users,
        meta: { current: 1, pageSize: users.length, total: users.length, totalPages: 1 },
      },
    };
  },

  getUserById: async (id: string) => {
    const { data: p } = await supabase.from("profiles").select("*").eq("id", id).single();
    if (!p) throw new ApiError(404, "User not found");
    return {
      success: true as const,
      message: "OK",
      data: {
        _id: p.id,
        id: p.id,
        fullName: p.full_name,
        email: p.email,
        role: p.role,
        phone: p.phone || "",
        clinicName: p.clinic_name,
        address: p.address,
        profileImage: p.profile_image,
        isVerified: p.is_verified,
        isActive: p.is_active,
        createdAt: p.created_at,
        updatedAt: p.updated_at,
      },
    };
  },

  updateUser: async (id: string, data: Partial<User>) => {
    const { error } = await supabase
      .from("profiles")
      .update({
        full_name: data.fullName,
        phone: data.phone,
        clinic_name: data.clinicName,
        address: data.address,
        is_verified: data.isVerified,
        is_active: data.isActive,
        role: data.role,
      })
      .eq("id", id)
      .select("id")
      .single();
    if (error) throw new ApiError(400, error.message);
    return userApi.getUserById(id);
  },
};

export const adminApi = {
  ...userApi,
  getDashboardData: async () => {
    const profiles = await readPages((from, to) =>
      supabase
        .from("profiles")
        .select("*", { count: "exact" })
        .order("created_at", { ascending: false })
        .order("id")
        .range(from, to),
    );
    const orders = await readPages((from, to) =>
      supabase
        .from("orders")
        .select("*, profiles(full_name, email)", { count: "exact" })
        .order("created_at", { ascending: false })
        .order("id")
        .range(from, to),
    );
    const products = await readPages((from, to) =>
      supabase
        .from("products")
        .select("stock,status", { count: "exact" })
        .order("id")
        .range(from, to),
    );

    const totalUsers = (profiles || []).length;
    const totalOrders = (orders || []).length;
    const totalRevenue = (orders || [])
      .filter((o) => o.order_status !== "cancelled")
      .reduce((sum, o) => sum + Number(o.total_price || 0), 0);
    const lowStockCount = (products || []).filter(
      (p) => p.stock < 5 && p.status !== "inactive",
    ).length;

    // Recent orders formatted for table
    const recentOrders = (orders || []).slice(0, 10).map((o: any) => ({
      id: o.id,
      orderId: o.order_number,
      customerName: o.profiles?.full_name || "Doctor",
      customerEmail: o.profiles?.email || "",
      total: Number(o.total_price),
      status: o.order_status,
      paymentStatus: o.payment_status,
      date: o.created_at,
    }));

    // Real Activity stream: merged recent orders & new clinic registrations
    const activityFeed: Array<{
      id: string;
      type: "order" | "user";
      message: string;
      time: string;
      user: { name: string; email: string };
    }> = [];

    (orders || []).slice(0, 5).forEach((o: any) => {
      activityFeed.push({
        id: `act-ord-${o.id}`,
        type: "order",
        message: `Placed order ${o.order_number} for ₹${Number(o.total_price).toLocaleString("en-IN")}`,
        time: o.created_at,
        user: {
          name: o.profiles?.full_name || "Doctor",
          email: o.profiles?.email || "",
        },
      });
    });

    (profiles || []).slice(0, 5).forEach((p: any) => {
      activityFeed.push({
        id: `act-usr-${p.id}`,
        type: "user",
        message: `New clinic registered ${p.clinic_name ? `(${p.clinic_name})` : ""}`,
        time: p.created_at,
        user: {
          name: p.full_name,
          email: p.email,
        },
      });
    });

    activityFeed.sort((a, b) => new Date(b.time).getTime() - new Date(a.time).getTime());

    // Real Monthly Sales
    const monthlyTrendRes = await shopApi.getMonthlyTrend();
    const monthlySales = monthlyTrendRes.data.map((m) => ({
      day: m.month,
      revenue: m.sales,
    }));

    return {
      success: true as const,
      message: "OK",
      data: {
        stats: {
          totalUsers,
          totalOrders,
          totalRevenue,
          lowStockCount,
        },
        recentOrders,
        activityFeed: activityFeed.slice(0, 8),
        monthlySales,
      },
    };
  },
  getUsers: async () => {
    const res = await userApi.getAllUsers();
    return { success: true as const, message: "OK", data: res.data.users };
  },
  getOrders: shopApi.getOrders,
  updateOrderStatus: shopApi.updateOrderStatus,

  updateUserStatus: async (id: string, data: { isActive?: boolean; isVerified?: boolean }) => {
    const { error } = await supabase
      .from("profiles")
      .update({
        is_active: data.isActive,
        is_verified: data.isVerified,
      })
      .eq("id", id)
      .select("id")
      .single();
    if (error) throw new ApiError(400, error.message);
    const updated = await userApi.getUserById(id);
    return { success: true as const, message: "Status updated", data: updated.data };
  },
};

// ─── Image Storage API (Supabase Storage) ───────────────────────────────────

export const uploadApi = {
  uploadImage: async (file: File, bucket = "product-images"): Promise<string> => {
    const fileExt = file.name.split(".").pop();
    const fileName = `${Date.now()}-${Math.random().toString(36).substring(2, 9)}.${fileExt}`;
    const filePath = `uploads/${fileName}`;

    const { error: uploadError } = await supabase.storage.from(bucket).upload(filePath, file, {
      cacheControl: "3600",
      upsert: false,
    });

    if (uploadError) {
      throw new ApiError(400, uploadError.message || "Failed to upload image");
    }

    const { data } = supabase.storage.from(bucket).getPublicUrl(filePath);
    return data.publicUrl;
  },

  uploadMultiple: async (files: File[], bucket = "product-images"): Promise<string[]> => {
    const urls: string[] = [];
    for (const file of files) {
      const url = await uploadApi.uploadImage(file, bucket);
      urls.push(url);
    }
    return urls;
  },
};
// ─── Website Content API (public marketing pages) ───────────────────────────

export type SiteFieldType = "text" | "image" | "count" | "meta";

export type SiteEditableField = {
  key: string;
  page: string;
  section: string;
  type: SiteFieldType;
  label: string;
  defaultValue: string;
};

export type SiteContentSchema = {
  pages: Record<string, { file: string; label: string; path: string }>;
  fields: SiteEditableField[];
  settings: Record<string, string>;
  lists: Record<string, Record<string, string>[]>;
};

export const siteContentApi = {
  /** Editable fields and their defaults (parsed from the page templates). */
  getSchema: async (): Promise<SiteContentSchema> => {
    const res = await fetch("/api/site-content/fields");
    if (!res.ok) throw new ApiError(res.status, "Failed to load website fields");
    return res.json();
  },

  /** Values saved from the dashboard, keyed by field key. */
  getSaved: async (): Promise<Record<string, string>> => {
    const { data, error } = await supabase.from("site_content").select("key, value");
    if (error) throw new ApiError(400, error.message);
    return Object.fromEntries(
      (data || []).map((r: { key: string; value: string }) => [r.key, r.value]),
    );
  },

  save: async (entries: Record<string, string>) => {
    const rows = Object.entries(entries).map(([key, value]) => ({ key, value }));
    if (!rows.length) return;
    const { error } = await supabase.from("site_content").upsert(rows, { onConflict: "key" });
    if (error) throw new ApiError(400, error.message);
    await siteContentApi.refreshPublicSite();
  },

  /** Remove saved values so the defaults show again. */
  reset: async (keys: string[]) => {
    if (!keys.length) return;
    const { error } = await supabase.from("site_content").delete().in("key", keys);
    if (error) throw new ApiError(400, error.message);
    await siteContentApi.refreshPublicSite();
  },

  uploadImage: (file: File) => uploadApi.uploadImage(file, "site-media"),

  /** Clear the server cache so edits appear on the public site immediately. */
  refreshPublicSite: async () => {
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (!token) return;
    await fetch("/api/site-content/revalidate", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
    }).catch(() => undefined);
  },
};
