"use client";
import { doctorApi } from "@/lib/api";

import { type ReactNode, useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useReducedMotion, motion, AnimatePresence } from "framer-motion";
import {
  Sidebar,
  SidebarBody,
  SidebarLink,
  SidebarProvider,
  SidebarTrigger,
  useSidebar,
} from "@/components/ui/sidebar";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Bell,
  ChevronRight,
  LogOut,
  Moon,
  Search,
  Sun,
  User,
  LayoutGrid,
  Check,
  ArrowUpRight,
  Home,
  ShoppingBag,
  Package,
  UserCheck,
  CheckCheck,
  Clock,
  type LucideIcon,
} from "lucide-react";
import { useTheme } from "@/components/theme-provider";
import { useAuth } from "@/lib/auth-context";
import { notificationService, type AppNotification } from "@/lib/notifications";
import { toast } from "sonner";

export type NavItem = { key: string; label: string; icon: LucideIcon };

export function DashboardLayout({
  title,
  role,
  items,
  active,
  onChange,
  search,
  onSearchChange,
  children,
}: {
  title: string;
  role: string;
  items: NavItem[];
  active: string;
  onChange: (key: string) => void;
  search?: string;
  onSearchChange?: (val: string) => void;
  children: ReactNode;
}) {
  const reduce = useReducedMotion();
  const { toggle } = useTheme();
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [active]);
  const admin = role === "Admin";
  const { user, logout } = useAuth();
  const nav = useRouter();
  const [count, setCount] = useState(0);
  useEffect(() => {
    if (role !== "Doctor" || !user) return;
    const sync = () => setCount(doctorApi.getCartCount());
    sync();
    window.addEventListener("ddd_cart_updated", sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener("ddd_cart_updated", sync);
      window.removeEventListener("storage", sync);
    };
  }, [user, role]);
  const current = items.find((i) => i.key === active);

  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [loadingNotifs, setLoadingNotifs] = useState(false);

  const loadNotifications = useCallback(async () => {
    if (!user) return;
    setLoadingNotifs(true);
    try {
      const data = await notificationService.getNotifications(user);
      setNotifications(data);
    } catch (e) {
      console.error("Failed to load notifications:", e);
    } finally {
      setLoadingNotifs(false);
    }
  }, [user]);

  useEffect(() => {
    loadNotifications();
    // Poll every 30 seconds for live order & stock updates
    const timer = setInterval(loadNotifications, 30000);
    return () => clearInterval(timer);
  }, [loadNotifications]);

  const handleSignOut = async () => {
    await logout();
    nav.push("/");
  };

  const handleNotificationClick = (n: AppNotification) => {
    if (user) {
      notificationService.markAsRead(user.id || user._id, n.id);
      setNotifications((prev) =>
        prev.map((item) => (item.id === n.id ? { ...item, isRead: true } : item)),
      );
    }
    if (n.actionTab) {
      onChange(n.actionTab);
    }
  };

  const handleMarkAllRead = () => {
    if (!user) return;
    notificationService.markAllAsRead(user.id || user._id, notifications);
    setNotifications((prev) => prev.map((item) => ({ ...item, isRead: true })));
    toast.success("All notifications marked as read");
  };

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  return (
    <SidebarProvider>
      <div className="portal-shell min-h-screen flex flex-col md:flex-row w-full bg-background text-foreground relative">
        {admin && (
          <DashboardSidebarContent
            role={role}
            items={items}
            active={active}
            onChange={onChange}
            unreadCount={unreadCount}
            user={user}
            handleSignOut={handleSignOut}
          />
        )}

        <div className="flex-1 flex flex-col min-w-0">
          <header
            data-floating={!admin || undefined}
            className="portal-toolbar h-16 border-b border-border/50 dark:border-white/10 bg-card dark:bg-background sticky top-0 z-30 flex items-center gap-3 px-4 sm:px-6 justify-between"
          >
            {admin ? (
              <div className="flex items-center gap-3 min-w-0">
                <div className="hidden md:block">
                  <SidebarTrigger />
                </div>
                <nav className="flex items-center text-xs font-semibold text-muted-foreground gap-1.5 min-w-0">
                  <span className="text-muted-foreground dark:text-muted-foreground truncate">
                    {title}
                  </span>
                  <ChevronRight className="h-3.5 w-3.5 shrink-0 opacity-50" />
                  <span className="text-foreground dark:text-foreground font-bold truncate">
                    {current?.label}
                  </span>
                </nav>
              </div>
            ) : (
              <>
                <Link href="/" className="orbit-brand" aria-label="Darsh Dental Depot storefront">
                  <span aria-hidden="true" />
                  <strong>
                    Darsh<small>Dental Depot</small>
                  </strong>
                </Link>
                <PortalNavigation
                  items={items}
                  role={role}
                  active={active}
                  onChange={onChange}
                  count={count}
                  unread={unreadCount}
                />
              </>
            )}

            <div className="flex items-center gap-2.5">
              {admin && onSearchChange !== undefined && (
                <div className="relative hidden md:block">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground dark:text-muted-foreground" />
                  <Input
                    placeholder="Search records..."
                    className="pl-8.5 w-56 h-9 rounded-xl bg-background/70 dark:bg-muted border-border/60 dark:border-white/10 text-xs text-foreground dark:text-foreground dark:placeholder-[#9DB0A9]/60 focus:border-primary dark:focus:border-[#12A488]"
                    value={search ?? ""}
                    onChange={(e) => onSearchChange(e.target.value)}
                  />
                </div>
              )}

              <button
                type="button"
                className="depot-tool"
                onClick={toggle}
                aria-label="Toggle color theme"
              >
                <Sun className="hidden dark:block" size={17} />
                <Moon className="dark:hidden" size={17} />
              </button>

              <NotificationsDropdown
                role={role}
                notifications={notifications}
                unreadCount={unreadCount}
                onNotificationClick={handleNotificationClick}
                onMarkAllRead={handleMarkAllRead}
                onOpenFull={() => onChange("notifications")}
              />

              <ProfileDropdown
                role={role}
                user={user}
                onSettings={admin ? undefined : () => onChange("settings")}
                onSignOut={handleSignOut}
              />
            </div>
          </header>
          {onSearchChange && (
            <div className={admin ? "px-4 pt-3 md:hidden" : "orbit-search"}>
              {!admin && <Search size={18} aria-hidden="true" />}
              <Input
                type="search"
                value={search ?? ""}
                onChange={(e) => onSearchChange(e.target.value)}
                aria-label={"Search " + current?.label}
                placeholder={
                  admin ? "Search records…" : "Search " + current?.label.toLowerCase() + "…"
                }
              />
            </div>
          )}

          <main
            data-section={active}
            className="depot-workspace p-4 sm:p-6 lg:p-8 flex-1 max-w-[1440px] w-full mx-auto"
          >
            <AnimatePresence mode="wait">
              <motion.div
                key={active}
                initial={reduce ? false : { opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reduce ? undefined : { opacity: 0, y: -5 }}
                transition={{ duration: reduce ? 0 : 0.18 }}
              >
                {children}
              </motion.div>
            </AnimatePresence>
          </main>
        </div>
      </div>
    </SidebarProvider>
  );
}

export function PortalNavigation({
  items,
  role,
  active,
  onChange,
  count,
  unread,
}: {
  items: NavItem[];
  role: string;
  active: string;
  onChange: (key: string) => void;
  count: number;
  unread: number;
}) {
  const reduce = useReducedMotion();
  const keys =
    role === "Doctor"
      ? ["dashboard", "browse", "cart", "orders"]
      : ["dashboard", "products", "orders", "inventory"];
  const more = items.filter((item) => !keys.includes(item.key));
  const selected = more.find((item) => item.key === active);
  const marker = (
    <motion.span
      aria-hidden="true"
      className="orbit-marker"
      layoutId={reduce ? undefined : "orbit-current"}
      transition={{ type: "spring", stiffness: 410, damping: 34 }}
    />
  );
  return (
    <nav className="orbit-nav" aria-label={role + " navigation"}>
      {keys.map((key) => {
        const item = items.find((entry) => entry.key === key);
        if (!item) return null;
        const label = key === "browse" ? "Browse" : key === "dashboard" ? "Home" : item.label;
        return (
          <button
            key={key}
            type="button"
            aria-current={active === key ? "page" : undefined}
            onClick={() => onChange(key)}
          >
            {active === key && marker}
            <item.icon size={18} strokeWidth={1.85} />
            <span>{label}</span>
            {key === "cart" && count > 0 && <b key={count}>{count > 99 ? "99+" : count}</b>}
          </button>
        );
      })}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            aria-label={selected ? "More, current section " + selected.label : "More sections"}
            aria-current={selected ? "page" : undefined}
          >
            {selected && marker}
            <LayoutGrid size={18} />
            <span>More</span>
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          className="orbit-menu"
          align="end"
          sideOffset={12}
          collisionPadding={12}
        >
          <DropdownMenuLabel>{role} menu</DropdownMenuLabel>
          {more.map((item) => (
            <DropdownMenuItem
              key={item.key}
              onSelect={() => onChange(item.key)}
              data-current={active === item.key}
            >
              <item.icon />
              {item.label}
              {item.key === "notifications" && unread > 0 && <strong>{unread}</strong>}
              {item.key === active && <Check className="ml-auto" />}
            </DropdownMenuItem>
          ))}
          <DropdownMenuSeparator />
          <DropdownMenuItem asChild>
            <Link href="/">
              <Home />
              Storefront
              <ArrowUpRight className="ml-auto" />
            </Link>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </nav>
  );
}

function DashboardSidebarContent({
  role,
  items,
  active,
  onChange,
  unreadCount,
  user,
  handleSignOut,
}: {
  role: string;
  items: NavItem[];
  active: string;
  onChange: (key: string) => void;
  unreadCount: number;
  user: any;
  handleSignOut: () => void;
}) {
  const { open: expanded, openMobile } = useSidebar();
  const open = expanded || openMobile;

  const initials = user?.fullName
    ? user.fullName
        .split(" ")
        .map((n: string) => n[0])
        .slice(0, 2)
        .join("")
        .toUpperCase()
    : "DD";

  return (
    <SidebarBody className="justify-between gap-4">
      <div className="flex flex-col flex-1 overflow-y-auto overflow-x-hidden">
        <Link
          href="/"
          className="portal-wordmark flex items-center gap-3 py-4 px-1 whitespace-nowrap"
        >
          <img
            src="/site/assets/img/brand/logo-mark-512.png"
            alt="Darsh Dental Depot"
            className="size-9 shrink-0 rounded-xl bg-white p-1"
          />
          {open && (
            <span>
              Darsh<small>Dental Depot</small>
            </span>
          )}
        </Link>
        <div className="depot-portal-user">
          <Avatar className="size-10 shrink-0">
            <AvatarFallback className="depot-portal-initials">{initials}</AvatarFallback>
          </Avatar>
          {open && (
            <div className="min-w-0">
              <strong className="block truncate">{user?.fullName || role}</strong>
              <small className="block truncate">{user?.clinicName || `${role} portal`}</small>
            </div>
          )}
        </div>
        {/* Menu Items */}
        <div className="flex flex-col gap-1.5">
          {items.map((item) => {
            const isActive = item.key === active;
            const isNotificationTab = item.key === "notifications";
            return (
              <SidebarLink
                key={item.key}
                link={{
                  label: item.label,
                  active: isActive,
                  onClick: () => onChange(item.key),
                  icon: <item.icon className="h-4 w-4 shrink-0" />,
                  badge:
                    isNotificationTab && unreadCount > 0 ? (
                      <Badge className="h-4 min-w-4 px-1 text-[9px] font-bold bg-destructive text-white border-0">
                        {unreadCount}
                      </Badge>
                    ) : undefined,
                }}
              />
            );
          })}
        </div>
      </div>

      {/* Footer Area */}
      <div className="pt-3 border-t border-border/40 dark:border-white/10 flex flex-col gap-1.5 shrink-0">
        <SidebarLink
          link={{
            label: "Back to storefront",
            to: "/",
            icon: <Home className="h-4 w-4 shrink-0" />,
          }}
        />

        <SidebarLink
          link={{
            label: "Sign out",
            onClick: handleSignOut,
            icon: <LogOut className="h-4 w-4 shrink-0 text-destructive" />,
            className: "text-destructive hover:bg-destructive/10 dark:hover:bg-destructive/15",
          }}
        />
      </div>
    </SidebarBody>
  );
}

function NotificationsDropdown({
  role,
  notifications,
  unreadCount,
  onNotificationClick,
  onMarkAllRead,
  onOpenFull,
}: {
  role: string;
  notifications: AppNotification[];
  unreadCount: number;
  onNotificationClick: (n: AppNotification) => void;
  onMarkAllRead: () => void;
  onOpenFull: () => void;
}) {
  const getIcon = (type: string) => {
    switch (type) {
      case "order":
        return <ShoppingBag className="h-3.5 w-3.5 text-primary shrink-0" />;
      case "stock":
        return <Package className="h-3.5 w-3.5 text-amber-500 shrink-0" />;
      case "user":
        return <UserCheck className="h-3.5 w-3.5 text-emerald-500 shrink-0" />;
      default:
        return <Bell className="h-3.5 w-3.5 text-primary shrink-0" />;
    }
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          aria-label="Notifications"
          variant="ghost"
          size="icon"
          className="relative rounded-xl h-9 w-9"
        >
          <Bell className="h-4 w-4 text-muted-foreground" />
          {unreadCount > 0 && (
            <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 px-1 items-center justify-center rounded-full bg-primary dark:bg-primary text-white dark:text-primary-foreground text-[9px] font-extrabold shadow-sm animate-pulse">
              {unreadCount}
            </span>
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="w-80 max-w-[94vw] sm:w-96 glass-card dark:bg-background rounded-2xl p-2 shadow-2xl border-border/70 dark:border-white/10"
      >
        <div className="flex items-center justify-between px-3 py-2">
          <span className="font-heading font-bold text-xs uppercase tracking-wider text-muted-foreground dark:text-muted-foreground">
            {role === "Doctor"
              ? "Clinic Alerts"
              : role === "Shop Owner"
                ? "Shop Live Alerts"
                : "Platform Alerts"}
          </span>
          {unreadCount > 0 && (
            <button
              onClick={onMarkAllRead}
              className="text-[11px] font-semibold text-primary dark:text-primary hover:underline flex items-center gap-1 cursor-pointer"
            >
              <CheckCheck className="h-3 w-3" /> Mark all read
            </button>
          )}
        </div>
        <DropdownMenuSeparator className="bg-border/40 dark:bg-white/10 my-1" />

        {notifications.length === 0 ? (
          <div className="p-6 text-center text-muted-foreground dark:text-muted-foreground space-y-1">
            <Bell className="h-6 w-6 mx-auto opacity-40 mb-2" />
            <p className="text-xs font-semibold">No notifications yet</p>
            <p className="text-[10px]">
              Real-time orders, dispatch, and restock alerts will appear here.
            </p>
          </div>
        ) : (
          <div className="max-h-80 overflow-y-auto space-y-1 pr-1">
            {notifications.slice(0, 6).map((n) => (
              <DropdownMenuItem
                key={n.id}
                onClick={() => onNotificationClick(n)}
                className={`flex items-start gap-2.5 p-2.5 rounded-xl cursor-pointer transition-all ${
                  !n.isRead
                    ? "bg-primary/8 dark:bg-primary/15 font-medium border-l-2 border-primary dark:border-[#12A488]"
                    : "hover:bg-secondary/70 dark:hover:bg-[#10201C] opacity-80"
                }`}
              >
                <div className="mt-0.5 p-1.5 rounded-lg bg-background dark:bg-card border border-border/50 dark:border-white/10">
                  {getIcon(n.type)}
                </div>
                <div className="flex-1 min-w-0 text-left">
                  <div className="flex items-center justify-between gap-1 mb-0.5">
                    <span className="text-xs font-bold text-foreground dark:text-foreground truncate">
                      {n.title}
                    </span>
                    <span className="text-[10px] text-muted-foreground dark:text-muted-foreground shrink-0">
                      {n.time}
                    </span>
                  </div>
                  <p className="text-[11px] text-muted-foreground dark:text-muted-foreground line-clamp-2 leading-relaxed">
                    {n.message}
                  </p>
                </div>
              </DropdownMenuItem>
            ))}
          </div>
        )}

        <DropdownMenuSeparator className="bg-border/40 dark:bg-white/10 my-1" />
        <DropdownMenuItem
          onClick={onOpenFull}
          className="rounded-xl justify-center text-xs font-semibold text-primary dark:text-primary py-2 cursor-pointer hover:bg-primary/10 dark:hover:bg-[#12A488]/15"
        >
          View All Notifications
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function ProfileDropdown({
  onSettings,
  role,
  user,
  onSignOut,
}: {
  role: string;
  user: any;
  onSettings?: () => void;
  onSignOut: () => void;
}) {
  const initials = user?.fullName
    ? user.fullName
        .split(" ")
        .map((n: string) => n[0])
        .slice(0, 2)
        .join("")
        .toUpperCase()
    : "DD";

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          aria-label="Account and sign out"
          className="orbit-account flex items-center gap-2 rounded-2xl hover:bg-secondary/80 dark:hover:bg-[#10201C] p-1.5 pr-3 transition-colors border border-border/40 dark:border-white/10"
        >
          <Avatar className="h-8 w-8 rounded-full bg-primary text-primary-foreground font-bold text-xs">
            {user?.profileImage && (
              <AvatarImage src={user.profileImage} alt="" className="object-cover" />
            )}
            <AvatarFallback className="bg-transparent text-white dark:text-primary-foreground text-[11px] font-bold">
              {initials}
            </AvatarFallback>
          </Avatar>
          <div className="hidden sm:flex flex-col text-left leading-none">
            <span className="text-xs font-bold text-foreground dark:text-foreground truncate max-w-[100px]">
              {user?.fullName || "Doctor"}
            </span>
            <span className="text-[10px] text-primary dark:text-primary font-semibold">{role}</span>
          </div>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="glass-card dark:bg-background dark:border-white/10 w-56 rounded-2xl p-2"
      >
        <DropdownMenuLabel className="px-3 py-2">
          <div className="font-bold text-xs text-foreground dark:text-foreground">
            {user?.fullName || "Doctor Profile"}
          </div>
          <div className="text-[11px] text-muted-foreground dark:text-muted-foreground truncate">
            {user?.email || "doctor@clinic.com"}
          </div>
        </DropdownMenuLabel>
        <DropdownMenuSeparator className="bg-border/40 dark:bg-white/10" />
        {onSettings && (
          <DropdownMenuItem onSelect={onSettings} className="rounded-xl cursor-pointer text-xs">
            <User className="size-4 mr-2" />
            Edit profile
          </DropdownMenuItem>
        )}
        <DropdownMenuItem asChild className="rounded-xl cursor-pointer text-xs">
          <Link href="/">
            <Home className="h-3.5 w-3.5 mr-2" /> Storefront
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={onSignOut}
          className="rounded-xl cursor-pointer text-xs text-destructive hover:bg-destructive/10"
        >
          <LogOut className="h-3.5 w-3.5 mr-2" /> Sign Out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function useDashboardSection<T extends string>(initial: T) {
  return useState<T>(initial);
}
