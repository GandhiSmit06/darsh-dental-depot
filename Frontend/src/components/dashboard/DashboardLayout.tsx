/* eslint-disable @next/next/no-html-link-for-pages -- The storefront is a standalone HTML endpoint. */
"use client";
import { Messages } from "@/components/messages/Messages";
import { QuietBell } from "@/components/dashboard/QuietBell";
import { visiblePoll } from "@/lib/visiblePoll";
import { doctorApi } from "@/lib/api";

import { type ReactNode, useRef, useLayoutEffect, useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { useReducedMotion, motion } from "framer-motion";
import { installGlassNavigation } from "../../../public/site/assets/js/glass-nav.js";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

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
  Ellipsis,
  LogOut,
  Moon,
  Search,
  Sun,
  User,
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
import { notificationService, type AppNotification } from "@/lib/communication/notifications";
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
    return visiblePoll(loadNotifications, 30000);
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
  useEffect(() => {
    if (!window.matchMedia("(display-mode: standalone)").matches || !navigator.setAppBadge) return;
    void (unreadCount ? navigator.setAppBadge(unreadCount) : navigator.clearAppBadge()).catch(
      () => {},
    );
  }, [unreadCount]);

  return (
    <div
      className="portal-shell min-h-screen flex flex-col md:flex-row w-full bg-background text-foreground relative"
      aria-label={title}
    >
      <div className="flex-1 flex flex-col min-w-0">
        <header
          data-floating
          className="portal-toolbar h-16 border-b border-border/50 dark:border-white/10 bg-card dark:bg-background sticky top-0 z-30 flex items-center gap-3 px-4 sm:px-6 justify-between"
        >
          <a href="/" className="orbit-brand" aria-label="Darsh Dental Depot storefront">
            <span aria-hidden="true" />
            <strong>
              Darsh<small>Dental Depot</small>
            </strong>
          </a>
          <PortalNavigation
            items={items}
            role={role}
            active={active}
            onChange={onChange}
            count={count}
            unread={unreadCount}
          />
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              className="depot-tool"
              onClick={toggle}
              aria-label="Toggle color theme"
            >
              <Sun className="hidden dark:block" size={17} />
              <Moon className="dark:hidden" size={17} />
            </button>

            {user && (user.role === "doctor" || user.role === "shop_owner") && (
              <Messages key={user._id} uid={user._id} owner={user.role === "shop_owner"} />
            )}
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
              onSettings={() => onChange("settings")}
              onSignOut={handleSignOut}
            />
          </div>
        </header>
        {onSearchChange && (
          <div className="orbit-search">
            <Search size={18} aria-hidden="true" />
            <Input
              type="search"
              value={search ?? ""}
              onChange={(e) => onSearchChange(e.target.value)}
              aria-label={"Search " + current?.label}
              placeholder={"Search " + current?.label.toLowerCase() + "…"}
            />
          </div>
        )}

        <main
          data-section={active}
          className="depot-workspace p-4 sm:p-6 lg:p-8 flex-1 max-w-[1440px] w-full mx-auto"
        >
          <motion.div
            key={active}
            initial={reduce ? false : { opacity: 0.78, y: 7 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: reduce ? 0 : 0.24, ease: [0.18, 0.78, 0.21, 1] }}
          >
            {children}
          </motion.div>
        </main>
      </div>
    </div>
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
  const dock = useRef<HTMLElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  useLayoutEffect(() => {
    if (dock.current) return installGlassNavigation(dock.current);
  }, [role]);
  const keys =
    role === "Doctor"
      ? ["dashboard", "browse", "cart", "orders"]
      : role === "Admin"
        ? ["dashboard", "users", "products", "orders"]
        : ["dashboard", "products", "orders", "inventory"];
  const more = items.filter((item) => !keys.includes(item.key));
  const selected = more.find((item) => item.key === active);
  return (
    <nav ref={dock} className="orbit-nav glass-strip" aria-label={role + " navigation"}>
      {keys.map((key) => {
        const item = items.find((entry) => entry.key === key);
        if (!item) return null;
        const label = key === "browse" ? "Browse" : key === "dashboard" ? "Home" : item.label;
        return (
          <button
            key={key}
            data-tab=""
            data-cart-target={key === "cart" ? "" : undefined}
            aria-label={key === "cart" && count > 0 ? label + ", " + count + " items" : label}
            type="button"
            aria-current={active === key ? "page" : undefined}
            onClick={() => onChange(key)}
          >
            <item.icon size={18} strokeWidth={1.85} />
            <span className="glass-label">{label}</span>
            {key === "cart" && count > 0 && <b key={count}>{count > 99 ? "99+" : count}</b>}
          </button>
        );
      })}
      <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            data-tab=""
            onPointerDown={(e) => e.preventDefault()}
            onClick={() => setMenuOpen(true)}
            aria-label={selected ? "More, current section " + selected.label : "More sections"}
            aria-current={selected ? "page" : undefined}
          >
            <Ellipsis size={18} />
            <span className="glass-label">More</span>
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
            <a href="/">
              <Home />
              Storefront
              <ArrowUpRight className="ml-auto" />
            </a>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </nav>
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
  const [group, setGroup] = useState("All");
  const bell = useRef<SVGSVGElement>(null);
  const previousCount = useRef(unreadCount);
  useEffect(() => {
    const increased = unreadCount > previousCount.current;
    previousCount.current = unreadCount;
    if (!increased || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const ring = bell.current?.animate(
      [0, -12, 13, -8, 4, 0].map((angle) => ({ rotate: `${angle}deg` })),
      { duration: 520, easing: "ease-out" },
    );
    return () => ring?.cancel();
  }, [unreadCount]);

  const groups = ["All", "Orders", "Stock", "Other"];
  const visible = notifications.filter(
    (n) =>
      group === "All" ||
      (n.type === "order" ? "Orders" : n.type === "stock" ? "Stock" : "Other") === group,
  );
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
    <DropdownMenu
      onOpenChange={(open) => {
        if (open) setGroup("All");
      }}
    >
      <DropdownMenuTrigger asChild>
        <Button
          aria-label="Notifications"
          aria-description={unreadCount ? `${unreadCount} unread` : "No unread notifications"}
          variant="ghost"
          size="icon"
          className="notification-bell relative rounded-full h-9 w-9"
        >
          <svg
            ref={bell}
            aria-hidden="true"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M12 2v1.6" />
            <path
              className="bell-shell"
              d="M5.5 10.5a6.5 6.5 0 0 1 13 0c0 3.6 2 4.5 2 6 0 1.6-4.4 2-8.5 2s-8.5-.4-8.5-2c0-1.5 2-2.4 2-6Z"
            />
            <path d="M8.5 10.3a4 4 0 0 1 1.8-3.1" strokeWidth="1.4" />
            <path className="bell-clapper" d="M10 21a2.6 2.6 0 0 0 4 0" />
          </svg>
          {unreadCount > 0 && (
            <span aria-hidden="true" key={unreadCount} className="bell-count">
              {unreadCount > 99 ? "99+" : unreadCount}
            </span>
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        sideOffset={10}
        className="alert-panel w-80 max-w-[94vw] sm:w-96 rounded-2xl p-2 shadow-2xl border-border/70 dark:border-white/10"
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

        <div className="alert-groups grid grid-cols-4 gap-1 mb-2 rounded-xl bg-muted/60 p-1">
          {groups.map((name) => (
            <DropdownMenuItem
              key={name}
              onSelect={(event) => {
                event.preventDefault();
                setGroup(name);
              }}
              aria-current={group === name ? "true" : undefined}
              className="alert-filter justify-center rounded-lg text-xs px-1 py-2 cursor-pointer"
            >
              {name}
            </DropdownMenuItem>
          ))}
        </div>
        {visible.length === 0 ? (
          <div className="p-6 text-center text-muted-foreground dark:text-muted-foreground space-y-1">
            <QuietBell key={group} />
            <p className="text-xs font-semibold">
              {group === "All" ? "No notifications yet" : "All caught up"}
            </p>
            <p className="text-[10px]">New alerts will appear here automatically.</p>
          </div>
        ) : (
          <div key={group} className="alert-list max-h-80 overflow-y-auto space-y-1 pr-1">
            {visible.slice(0, 6).map((n) => (
              <DropdownMenuItem
                key={n.id}
                onClick={() => onNotificationClick(n)}
                className={`alert-row flex items-start gap-2.5 p-2.5 rounded-xl cursor-pointer transition-all ${
                  !n.isRead
                    ? "bg-primary/8 dark:bg-primary/15 font-medium border-l-2 border-primary dark:border-primary"
                    : "hover:bg-secondary/70 dark:hover:bg-card opacity-80"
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
          className="alert-footer rounded-xl justify-center text-xs font-semibold text-primary dark:text-primary py-2 cursor-pointer hover:bg-primary/10 dark:hover:bg-primary/15"
        >
          View all notifications →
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
          className="orbit-account flex items-center gap-2 rounded-2xl hover:bg-secondary/80 dark:hover:bg-card p-1.5 pr-3 transition-colors border border-border/40 dark:border-white/10"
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
      <DropdownMenuContent align="end" className="dark:border-white/10 w-56 rounded-2xl p-2">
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
          <a href="/">
            <Home className="h-3.5 w-3.5 mr-2" /> Storefront
          </a>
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
