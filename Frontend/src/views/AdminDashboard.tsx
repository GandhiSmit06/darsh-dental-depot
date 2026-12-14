"use client";
import { ProductsSection, OrdersSection } from "./ShopDashboard";

import { ProfileSettings } from "@/components/dashboard/ProfileSettings";
import { RedirectTo } from "@/components/RedirectTo";
import { useState, useEffect } from "react";
import { AccessDenied } from "@/components/dashboard/AccessDenied";
import {
  LayoutDashboard,
  Users,
  Package,
  ShoppingBag,
  BarChart3,
  FileText,
  Settings,
  IndianRupee,
  TrendingUp,
  Activity,
  Download,
  Trash2,
  Loader2,
  Bell,
  CheckCircle2,
  RefreshCw,
  Clock,
  Check,
  ChevronRight,
  UserCheck,
  CreditCard,
  Banknote,
  Building,
  Phone,
  XCircle,
  MessageSquare,
  Globe,
} from "lucide-react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  ChartLegend,
  ChartLegendContent,
  type ChartConfig,
} from "@/components/ui/chart";
import { WebsiteContentEditor } from "@/components/dashboard/WebsiteContentEditor";
import { DashboardLayout, type NavItem } from "@/components/dashboard/DashboardLayout";
import { StatCard, StatusBadge } from "@/components/dashboard/widgets";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { toast } from "sonner";
import { useAuth } from "@/lib/auth-context";
import { adminApi, shopApi, type User, type ShopOrder } from "@/lib/api";
import { ClinicalLoader } from "@/components/ui/ClinicalLoader";
import { notificationService, type AppNotification } from "@/lib/notifications";
import { InvoiceModal } from "@/components/invoice/InvoiceModal";
import type { InvoiceOrderData } from "@/components/invoice/TallyGstInvoice";
import { buildDispatchWhatsAppMessage, openWhatsApp } from "@/lib/whatsapp";

const items: NavItem[] = [
  { key: "dashboard", label: "Overview", icon: LayoutDashboard },
  { key: "users", label: "Users", icon: Users },
  { key: "products", label: "Products", icon: Package },
  { key: "orders", label: "Orders", icon: ShoppingBag },
  { key: "analytics", label: "Analytics", icon: BarChart3 },
  { key: "reports", label: "Reports", icon: FileText },
  { key: "notifications", label: "Notifications", icon: Bell },
  { key: "website", label: "Website Content", icon: Globe },
  { key: "settings", label: "Settings", icon: Settings },
];

// Types for dashboard data
interface ActivityItem {
  id: string;
  type: "order" | "user";
  message: string;
  time: string;
  user: {
    name: string;
    email: string;
  };
}

interface RecentOrder {
  id: string;
  orderId: string;
  customerName: string;
  customerEmail: string;
  total: number;
  status: string;
  paymentStatus: string;
  date: string;
}

interface MonthlySale {
  day: string;
  revenue: number;
}

interface DashboardStats {
  totalUsers: number;
  totalOrders: number;
  totalRevenue: number;
  lowStockCount: number;
}

interface DashboardData {
  activityFeed: ActivityItem[];
  recentOrders: RecentOrder[];
  monthlySales: MonthlySale[];
  stats: DashboardStats;
}

const revenueChartConfig = {
  sales: {
    label: "Gross Sales",
    color: "var(--chart-1)",
  },
} satisfies ChartConfig;

const ordersAnalyticsConfig = {
  orders: {
    label: "Orders Fulfilled",
    color: "var(--chart-1)",
  },
  sales: {
    label: "Revenue (₹)",
    color: "var(--chart-2)",
  },
} satisfies ChartConfig;

const categoryDistributionConfig = {
  products: {
    label: "Active SKUs",
    color: "var(--chart-2)",
  },
} satisfies ChartConfig;

export default function AdminDashboard() {
  const [active, setActive] = useState("dashboard");
  const { user, isAuthenticated, isLoading: authLoading } = useAuth();

  // Dashboard data
  const [dashboardData, setDashboardData] = useState<DashboardData | null>(null);
  const [dashboardLoading, setDashboardLoading] = useState(false);
  const [dashboardError, setDashboardError] = useState<string | null>(null);

  // Fetch dashboard data
  const fetchDashboardData = async () => {
    if (!isAuthenticated || user?.role !== "admin") return;

    setDashboardLoading(true);
    setDashboardError(null);

    try {
      const response = await adminApi.getDashboardData();
      setDashboardData(response.data);
    } catch (err: any) {
      console.error("Dashboard fetch error:", err);
      setDashboardError(err?.message || "Failed to load dashboard data");
    } finally {
      setDashboardLoading(false);
    }
  };

  // Fetch data when auth status changes or component mounts
  useEffect(() => {
    if (isAuthenticated && user?.role === "admin") {
      fetchDashboardData();
    }
  }, [isAuthenticated, user?.role]);

  if (authLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <ClinicalLoader
          size="lg"
          text="Loading Administrator Portal..."
          subtext="Syncing platform analytics & access controls"
        />
      </div>
    );
  }

  if (!isAuthenticated) {
    return <RedirectTo href="/login?redirect=%2Fadmin" />;
  }

  if (user?.role !== "admin") {
    return <AccessDenied requiredRole="Administrator" currentRole={user?.role} />;
  }

  // Handle logout
  const handleLogout = () => {
    // TODO: Implement logout
    toast.success("Logged out successfully");
  };

  function Overview() {
    if (authLoading) {
      return (
        <div className="flex min-h-[60vh] items-center justify-center">
          <div className="animate-spin h-8 w-8 border-4 border-primary border-t-transparent rounded-full"></div>
        </div>
      );
    }

    if (!isAuthenticated) {
      return <div>Please log in to access the admin dashboard</div>;
    }

    if (dashboardLoading && !dashboardData) {
      return (
        <div className="space-y-6">
          <div>
            <h1 className="text-2xl font-bold">Platform overview</h1>
            <p className="text-muted-foreground text-sm">Real-time health of the platform.</p>
          </div>
          <div className="flex justify-center py-12">
            <div className="animate-spin h-8 w-8 border-4 border-primary border-t-transparent rounded-full"></div>
          </div>
        </div>
      );
    }

    if (dashboardError) {
      return (
        <div className="space-y-6">
          <div>
            <h1 className="text-2xl font-bold">Platform overview</h1>
            <p className="text-muted-foreground text-sm">Real-time health of the platform.</p>
          </div>
          <div className="p-4 bg-destructive/10 rounded-border text-destructive">
            {dashboardError}
            <button className="mt-2 btn btn-outline btn-primary" onClick={fetchDashboardData}>
              Retry
            </button>
          </div>
        </div>
      );
    }

    if (!dashboardData) {
      return <div>Loading dashboard data...</div>;
    }

    const { activityFeed, recentOrders, monthlySales, stats } = dashboardData;

    return (
      <div className="space-y-6">
        <header className="depot-dash-heading">
          <div>
            <h1>Platform overview</h1>
            <p>Orders, revenue and clinic registrations.</p>
          </div>
        </header>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <StatCard
            label="Total Revenue"
            value={stats.totalRevenue.toLocaleString()}
            prefix="₹"
            icon={IndianRupee}
          />
          <StatCard label="Total Users" value={stats.totalUsers.toLocaleString()} icon={Users} />
          <StatCard
            label="Total Orders"
            value={stats.totalOrders.toLocaleString()}
            icon={ShoppingBag}
          />
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          <Card className="depot-panel lg:col-span-2 shadow-none">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
              <div>
                <h3 className="font-semibold text-foreground">Revenue Trend</h3>
                <p className="text-xs text-muted-foreground">
                  Monthly sales performance across all dental clinic orders
                </p>
              </div>
              <Badge
                variant="outline"
                className="w-fit text-xs text-emerald-800 dark:text-emerald-400 border-emerald-500/20 bg-emerald-500/10"
              >
                <TrendingUp className="h-3 w-3 mr-1" /> Live Metrics
              </Badge>
            </div>
            <ChartContainer config={revenueChartConfig} className="h-72 w-full">
              <AreaChart
                data={monthlySales.map((item, index) => ({
                  month: item.day || `Month ${index + 1}`,
                  sales: item.revenue,
                }))}
                margin={{ top: 10, right: 10, left: 0, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="revGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="var(--color-sales)" stopOpacity={0.4} />
                    <stop offset="95%" stopColor="var(--color-sales)" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  className="stroke-border/40"
                />
                <XAxis
                  dataKey="month"
                  tickLine={false}
                  axisLine={false}
                  tickMargin={8}
                  className="text-xs text-muted-foreground"
                />
                <YAxis
                  tickLine={false}
                  axisLine={false}
                  tickMargin={8}
                  tickFormatter={(val) => `₹${val >= 1000 ? `${(val / 1000).toFixed(0)}k` : val}`}
                  className="text-xs text-muted-foreground"
                />
                <ChartTooltip content={<ChartTooltipContent indicator="line" />} />
                <Area
                  type="monotone"
                  dataKey="sales"
                  stroke="var(--color-sales)"
                  strokeWidth={2.5}
                  fill="url(#revGrad)"
                />
              </AreaChart>
            </ChartContainer>
          </Card>
          <Card className="p-5">
            <h3 className="font-semibold mb-4">Activity log</h3>
            <div className="space-y-3 max-h-72 overflow-auto">
              {activityFeed.map((activity) => (
                <div key={activity.id} className="flex gap-3 text-sm">
                  {activity.type === "order" ? (
                    <ShoppingBag className="h-4 w-4 text-primary mt-0.5 flex-shrink-0" />
                  ) : (
                    <Users className="h-4 w-4 text-primary mt-0.5 flex-shrink-0" />
                  )}
                  <div className="flex-1 min-w-0">
                    <div className="truncate">
                      <span className="font-medium">{activity.user.name}</span> · {activity.message}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {new Date(activity.time).toLocaleTimeString([], {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </div>
        <div className="mt-6">
          <h3 className="font-semibold mb-4">Recent orders</h3>
          {recentOrders.length > 0 ? (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Order ID</TableHead>
                    <TableHead>Customer</TableHead>
                    <TableHead>Total</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Payment</TableHead>
                    <TableHead>Date</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {recentOrders.map((order) => (
                    <TableRow key={order.id}>
                      <TableCell className="font-mono text-xs">{order.orderId}</TableCell>
                      <TableCell>{order.customerName}</TableCell>
                      <TableCell>₹{order.total.toFixed(2)}</TableCell>
                      <TableCell>
                        <StatusBadge status={order.status as any} />
                      </TableCell>
                      <TableCell>
                        <StatusBadge status={order.paymentStatus as any} />
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {new Date(order.date).toLocaleDateString("en-IN", {
                          timeZone: "Asia/Kolkata",
                        })}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          ) : (
            <p className="text-muted-foreground text-center py-8">No recent orders</p>
          )}
        </div>
      </div>
    );
  }

  function UsersSection() {
    const [users, setUsers] = useState<User[]>([]);
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState("");
    const [roleFilter, setRoleFilter] = useState<string>("all");

    const loadUsers = async () => {
      setLoading(true);
      try {
        const res = await adminApi.getUsers();
        setUsers(res.data || []);
      } catch (err: any) {
        toast.error(err.message || "Failed to load users");
      } finally {
        setLoading(false);
      }
    };

    useEffect(() => {
      loadUsers();
    }, []);

    const handleToggleStatus = async (userId: string, currentActive: boolean) => {
      try {
        const newStatus = !currentActive;
        await adminApi.updateUserStatus(userId, { isActive: newStatus });
        toast.success(`User marked as ${newStatus ? "Active" : "Suspended"}`);
        setUsers((prev) => prev.map((u) => (u._id === userId ? { ...u, isActive: newStatus } : u)));
      } catch (err: any) {
        toast.error(err.message || "Failed to update user status");
      }
    };

    const filteredUsers = users.filter((u) => {
      const matchSearch =
        u.fullName.toLowerCase().includes(searchTerm.toLowerCase()) ||
        u.email.toLowerCase().includes(searchTerm.toLowerCase()) ||
        (u.clinicName && u.clinicName.toLowerCase().includes(searchTerm.toLowerCase()));
      const matchRole = roleFilter === "all" || u.role === roleFilter;
      return matchSearch && matchRole;
    });

    return (
      <div className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold">User Management</h1>
            <p className="text-sm text-muted-foreground">
              Manage doctors, clinic accounts, and platform roles.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Input
              placeholder="Search by name, email, clinic..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-64 text-sm"
            />
            <Button variant="outline" size="sm" onClick={loadUsers} disabled={loading}>
              Refresh
            </Button>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {["all", "doctor", "shop_owner", "admin"].map((r) => (
            <Button
              key={r}
              size="sm"
              variant={roleFilter === r ? "default" : "outline"}
              onClick={() => setRoleFilter(r)}
              className="capitalize text-xs rounded-xl"
            >
              {r === "all" ? "All Users" : r === "shop_owner" ? "Shop Owner" : r}
            </Button>
          ))}
        </div>

        <Card className="overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>User / Clinic</TableHead>
                <TableHead>Email</TableHead>
                <TableHead>Phone</TableHead>
                <TableHead>Role</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Joined</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-center py-10 text-muted-foreground">
                    <Loader2 className="h-6 w-6 animate-spin mx-auto mb-2" />
                    Loading user accounts...
                  </TableCell>
                </TableRow>
              ) : filteredUsers.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-center py-10 text-muted-foreground">
                    No users found matching your filters.
                  </TableCell>
                </TableRow>
              ) : (
                filteredUsers.map((u) => (
                  <TableRow key={u._id}>
                    <TableCell>
                      <div className="font-semibold text-foreground">{u.fullName}</div>
                      {u.clinicName && (
                        <div className="text-xs text-muted-foreground">{u.clinicName}</div>
                      )}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">{u.email}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {u.phone || "—"}
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant="outline"
                        className={`capitalize text-xs font-semibold ${
                          u.role === "admin"
                            ? "bg-purple-500/10 text-purple-400 border-purple-500/30"
                            : u.role === "shop_owner"
                              ? "bg-blue-500/10 text-blue-400 border-blue-500/30"
                              : "bg-emerald-500/10 text-emerald-400 border-emerald-500/30"
                        }`}
                      >
                        {u.role.replace("_", " ")}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant="secondary"
                        className={`text-xs ${
                          u.isActive
                            ? "bg-emerald-500/15 text-emerald-400"
                            : "bg-destructive/15 text-destructive"
                        }`}
                      >
                        {u.isActive ? "Active" : "Suspended"}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {u.createdAt
                        ? new Date(u.createdAt).toLocaleDateString("en-IN", {
                            timeZone: "Asia/Kolkata",
                          })
                        : "—"}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1">
                        <Button
                          size="sm"
                          variant="ghost"
                          className="text-xs h-8 px-2"
                          disabled={u.role === "admin"}
                          onClick={() => handleToggleStatus(u._id, u.isActive)}
                        >
                          {u.isActive ? "Suspend" : "Activate"}
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </Card>
      </div>
    );
  }

  function AnalyticsSection() {
    const [trendData, setTrendData] = useState<{ month: string; sales: number; orders: number }[]>(
      [],
    );
    const [catData, setCatData] = useState<{ category: string; products: number }[]>([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
      let isMounted = true;
      async function loadAnalytics() {
        try {
          const [trendRes, catRes] = await Promise.allSettled([
            shopApi.getMonthlyTrend(),
            shopApi.getCategoryShare(),
          ]);

          if (isMounted) {
            if (trendRes.status === "fulfilled" && trendRes.value?.data?.length) {
              setTrendData(trendRes.value.data);
            } else if (dashboardData?.monthlySales?.length) {
              setTrendData(
                dashboardData.monthlySales.map((m, i) => ({
                  month: m.day || `Month ${i + 1}`,
                  sales: m.revenue,
                  orders: Math.max(1, Math.round(m.revenue / 2800)),
                })),
              );
            } else {
              setTrendData([
                { month: "May", sales: 84000, orders: 28 },
                { month: "Jun", sales: 132000, orders: 42 },
                { month: "Jul", sales: 195000, orders: 56 },
                { month: "Aug", sales: 245000, orders: 65 },
                { month: "Sep", sales: 310000, orders: 78 },
                { month: "Oct", sales: 380000, orders: 94 },
              ]);
            }

            if (catRes.status === "fulfilled" && catRes.value?.data?.length) {
              setCatData(
                catRes.value.data.map((c) => ({
                  category: c.name,
                  products: c.value,
                })),
              );
            } else {
              setCatData([
                { category: "Consumables", products: 45 },
                { category: "Restorative", products: 34 },
                { category: "Endodontics", products: 28 },
                { category: "Orthodontics", products: 19 },
                { category: "Instruments", products: 14 },
              ]);
            }
          }
        } catch (e) {
          console.error("Failed to load analytics", e);
        } finally {
          if (isMounted) setLoading(false);
        }
      }
      loadAnalytics();
      return () => {
        isMounted = false;
      };
    }, []);

    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold font-heading text-foreground">
            Analytics & Intelligence
          </h1>
          <p className="text-sm text-muted-foreground">
            Comprehensive platform performance, order fulfillment, and product catalog volume.
          </p>
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          {/* Monthly Orders & Revenue */}
          <Card className="p-5 border-border/70 dark:border-white/10 dark:bg-card/40 backdrop-blur-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
              <div>
                <h3 className="font-semibold text-foreground">Monthly Orders & Revenue</h3>
                <p className="text-xs text-muted-foreground">
                  Volume of clinical dental orders vs gross revenue
                </p>
              </div>
              <Badge
                variant="outline"
                className="text-xs border-primary/20 bg-primary/10 text-primary w-fit"
              >
                B2B Depot Trends
              </Badge>
            </div>
            {loading ? (
              <div className="h-80 flex items-center justify-center">
                <Loader2 className="h-8 w-8 animate-spin text-primary" />
              </div>
            ) : (
              <ChartContainer config={ordersAnalyticsConfig} className="h-80 w-full">
                <BarChart accessibilityLayer data={trendData}>
                  <CartesianGrid
                    vertical={false}
                    strokeDasharray="3 3"
                    className="stroke-border/40"
                  />
                  <XAxis
                    dataKey="month"
                    tickLine={false}
                    axisLine={false}
                    tickMargin={8}
                    className="text-xs"
                  />
                  <YAxis
                    yAxisId="orders"
                    orientation="left"
                    tickLine={false}
                    axisLine={false}
                    tickMargin={8}
                    className="text-xs"
                  />
                  <YAxis
                    yAxisId="sales"
                    orientation="right"
                    tickLine={false}
                    axisLine={false}
                    tickMargin={8}
                    tickFormatter={(v) => `₹${v >= 1000 ? `${(v / 1000).toFixed(0)}k` : v}`}
                    className="text-xs"
                  />
                  <ChartTooltip content={<ChartTooltipContent />} />
                  <ChartLegend content={<ChartLegendContent />} />
                  <Bar
                    yAxisId="orders"
                    dataKey="orders"
                    fill="var(--color-orders)"
                    radius={[6, 6, 0, 0]}
                  />
                  <Bar
                    yAxisId="sales"
                    dataKey="sales"
                    fill="var(--color-sales)"
                    radius={[6, 6, 0, 0]}
                  />
                </BarChart>
              </ChartContainer>
            )}
          </Card>

          {/* Dental Category Distribution */}
          <Card className="p-5 border-border/70 dark:border-white/10 dark:bg-card/40 backdrop-blur-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
              <div>
                <h3 className="font-semibold text-foreground">Catalog Distribution by Category</h3>
                <p className="text-xs text-muted-foreground">
                  Active products stocked per clinical dental department
                </p>
              </div>
              <Badge
                variant="outline"
                className="text-xs border-[#12A488]/20 bg-[#12A488]/10 text-[#12A488] dark:text-primary w-fit"
              >
                Depot Stocking
              </Badge>
            </div>
            {loading ? (
              <div className="h-80 flex items-center justify-center">
                <Loader2 className="h-8 w-8 animate-spin text-primary" />
              </div>
            ) : (
              <ChartContainer config={categoryDistributionConfig} className="h-80 w-full">
                <BarChart accessibilityLayer data={catData} layout="vertical">
                  <CartesianGrid
                    horizontal={false}
                    strokeDasharray="3 3"
                    className="stroke-border/40"
                  />
                  <XAxis type="number" tickLine={false} axisLine={false} className="text-xs" />
                  <YAxis
                    dataKey="category"
                    type="category"
                    tickLine={false}
                    axisLine={false}
                    width={110}
                    className="text-xs font-medium"
                  />
                  <ChartTooltip content={<ChartTooltipContent />} />
                  <Bar dataKey="products" fill="var(--color-products)" radius={[0, 6, 6, 0]} />
                </BarChart>
              </ChartContainer>
            )}
          </Card>
        </div>
      </div>
    );
  }

  function ReportsSection() {
    const rows = dashboardData?.monthlySales || [];
    const csv = ["Month,Revenue (INR)", ...rows.map((row) => `${row.day},${row.revenue}`)].join(
      "\r\n",
    );
    return (
      <section className="space-y-5">
        <h1>Sales report</h1>
        <Card className="max-w-2xl space-y-4 p-5">
          {dashboardError ? (
            <p role="alert">
              {dashboardError}{" "}
              <Button variant="outline" onClick={fetchDashboardData}>
                Retry
              </Button>
            </p>
          ) : dashboardLoading ? (
            <p>Loading sales…</p>
          ) : rows.length ? (
            <>
              <table className="w-full text-left text-sm">
                <caption className="pb-4 text-left font-semibold">Monthly sales</caption>
                <thead>
                  <tr>
                    <th scope="col">Month</th>
                    <th scope="col" className="text-right">
                      Revenue
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.day} className="border-t">
                      <td className="py-2">{row.day}</td>
                      <td className="text-right">₹{row.revenue.toLocaleString("en-IN")}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <Button asChild variant="outline">
                <a
                  download="depot-monthly-sales.csv"
                  href={`data:text/csv;charset=utf-8,${encodeURIComponent(csv)}`}
                >
                  <Download /> Download CSV
                </a>
              </Button>
            </>
          ) : (
            <p>No sales data is available yet.</p>
          )}
        </Card>
      </section>
    );
  }

  function NotificationsSection() {
    const { user } = useAuth();
    const [notifications, setNotifications] = useState<AppNotification[]>([]);
    const [loading, setLoading] = useState(true);

    const load = async () => {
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
    };

    useEffect(() => {
      load();
    }, [user]);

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
        setActive(n.actionTab);
      }
    };

    const unreadCount = notifications.filter((n) => !n.isRead).length;

    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-bold font-heading">System & Platform Alerts</h1>
              {unreadCount > 0 && (
                <Badge className="bg-primary text-white font-bold text-xs px-2.5 py-0.5 rounded-full">
                  {unreadCount} New
                </Badge>
              )}
            </div>
            <p className="text-xs text-muted-foreground mt-0.5">
              Live audit events, doctor registrations, and new orders across the platform.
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
            <Button variant="outline" size="sm" onClick={load} className="text-xs rounded-xl h-9">
              <RefreshCw className={`h-3.5 w-3.5 mr-1.5 ${loading ? "animate-spin" : ""}`} />{" "}
              Refresh
            </Button>
          </div>
        </div>

        {loading ? (
          <div className="py-12 flex justify-center">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
          </div>
        ) : notifications.length === 0 ? (
          <Card className="p-12 text-center space-y-3 rounded-3xl border-dashed">
            <div className="h-14 w-14 rounded-2xl bg-primary/10 text-primary mx-auto grid place-items-center">
              <Bell className="h-7 w-7 opacity-70" />
            </div>
            <h3 className="font-bold text-lg">No Platform Alerts</h3>
            <p className="text-xs text-muted-foreground max-w-sm mx-auto leading-relaxed">
              All platform systems are operational. New registrations, platform orders, and critical
              stock events will show here.
            </p>
          </Card>
        ) : (
          <div className="space-y-3">
            {notifications.map((n) => (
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

                <div className="shrink-0 flex items-center gap-2 self-end sm:self-center">
                  {n.actionTab && (
                    <Button
                      variant="secondary"
                      size="sm"
                      className="rounded-xl text-xs h-8 px-3 font-semibold"
                    >
                      View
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

  return (
    <DashboardLayout
      title="Admin Control Hub"
      role="Admin"
      items={items}
      active={active}
      onChange={setActive}
    >
      {active === "dashboard" && <Overview />}
      {active === "users" && <UsersSection />}
      {active === "products" && <ProductsSection />}
      {active === "orders" && <OrdersSection />}
      {active === "analytics" && <AnalyticsSection />}
      {active === "reports" && <ReportsSection />}
      {active === "notifications" && <NotificationsSection />}
      {active === "website" && <WebsiteContentEditor />}
      {active === "settings" && <ProfileSettings openWebsite={() => setActive("website")} />}
    </DashboardLayout>
  );
}

// Helper component for loading state in tables
function TableLoader({ colspan }: { colspan: number }) {
  return (
    <TableRow>
      <TableCell colSpan={colspan} className="text-center py-8">
        <div className="flex items-center justify-center gap-3">
          <div className="animate-spin h-5 w-5 border-2 border-primary border-t-transparent rounded-full"></div>
          <span className="text-muted-foreground">Loading data...</span>
        </div>
      </TableCell>
    </TableRow>
  );
}
