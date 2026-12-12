import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Activity,
  Award,
  BarChart3,
  Bell,
  Briefcase,
  Compass,
  FileText,
  Home,
  LogOut,
  Menu,
  MessageSquare,
  Moon,
  PlusCircle,
  Search,
  Settings,
  Shield,
  Sparkles,
  Sun,
  UserCheck,
  Video,
  X,
} from "lucide-react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { Badge, Button, cn } from "@/components/ui/Primitives";
import { useAuth } from "@/hooks/useAuth";
import { useTheme } from "@/hooks/useTheme";
import { api } from "@/services/api";

interface NavItem {
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  roles: string[];
  matchPrefix?: string;
}

function getOverviewRoute(role?: string): string {
  if (role === "coach" || role === "scout") return "/scout/dashboard";
  if (role === "organization") return "/organization/dashboard";
  if (role === "admin") return "/admin/dashboard";
  return "/athlete/dashboard";
}

function getInitials(name?: string): string {
  if (!name) return "AQ";
  const cleaned = name.replace(/\([^)]*\)/g, "").trim();
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "AQ";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();
  const qc = useQueryClient();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [workspaceQuery, setWorkspaceQuery] = useState("");

  const notifQuery = useQuery({
    queryKey: ["notifications"],
    queryFn: async () => (await api.get("/notifications")).data.data,
    enabled: Boolean(user),
    refetchInterval: 30000,
  });

  const unreadCount: number = notifQuery.data?.unreadCount ?? 0;
  const notifications: Array<{ _id: string; title: string; body: string; read: boolean }> =
    notifQuery.data?.notifications ?? [];

  const navItems: NavItem[] = useMemo(() => {
    const overviewTo = getOverviewRoute(user?.role);
    return [
      {
        to: overviewTo,
        label: "Overview",
        icon: Home,
        roles: ["athlete", "coach", "scout", "organization", "admin"],
      },
      { to: "/profile", label: "My profile", icon: Award, roles: ["athlete"] },
      { to: "/onboarding", label: "Onboarding", icon: UserCheck, roles: ["athlete"] },
      { to: "/performance/new", label: "New record", icon: PlusCircle, roles: ["athlete"] },
      { to: "/performance", label: "Performance", icon: Activity, roles: ["athlete"] },
      {
        to: "/evaluations/latest",
        matchPrefix: "/evaluations",
        label: "AI insights",
        icon: Sparkles,
        roles: ["athlete"],
      },
      {
        to: "/videos/latest",
        matchPrefix: "/videos",
        label: "Video lab",
        icon: Video,
        roles: ["athlete"],
      },
      {
        to: "/evidence",
        label: "Evidence",
        icon: Shield,
        roles: ["athlete", "coach", "organization", "admin"],
      },
      {
        to: "/discovery",
        label: "Discover",
        icon: Compass,
        roles: ["coach", "scout", "organization"],
      },
      {
        to: "/discovery/emerging",
        label: "Emerging talent",
        icon: Sparkles,
        roles: ["coach", "scout", "organization"],
      },
      {
        to: "/compare",
        label: "Shortlists",
        icon: BarChart3,
        roles: ["coach", "scout", "organization"],
      },
      {
        to: "/messages",
        label: "Messages",
        icon: MessageSquare,
        roles: ["athlete", "coach", "scout", "organization"],
      },
      {
        to: "/opportunities",
        label: "Opportunities",
        icon: Briefcase,
        roles: ["athlete", "coach", "organization"],
      },
      {
        to: "/reports/latest",
        matchPrefix: "/reports",
        label: "Reports",
        icon: FileText,
        roles: ["athlete", "scout", "organization"],
      },
      {
        to: "/methodology",
        label: "Model card",
        icon: Sparkles,
        roles: ["athlete", "coach", "scout", "organization", "admin"],
      },
      {
        to: "/settings",
        label: "Settings",
        icon: Settings,
        roles: ["athlete", "coach", "scout", "organization", "admin"],
      },
    ];
  }, [user?.role]);

  const filteredNav = useMemo(() => {
    const roleItems = navItems.filter((n) => (user ? n.roles.includes(user.role) : false));
    const q = workspaceQuery.trim().toLowerCase();
    if (!q) return roleItems;
    return roleItems.filter((n) => n.label.toLowerCase().includes(q));
  }, [navItems, user, workspaceQuery]);

  const currentSectionTitle = useMemo(() => {
    const match = navItems.find((item) =>
      item.matchPrefix
        ? location.pathname.startsWith(item.matchPrefix)
        : location.pathname === item.to
    );
    if (match) return match.label;
    if (location.pathname.startsWith("/athletes/")) return "Athlete portfolio";
    if (location.pathname.startsWith("/performance")) return "Performance";
    return "Workspace";
  }, [navItems, location.pathname]);

  const mobileTabs = useMemo(() => {
    const overviewTo = getOverviewRoute(user?.role);
    const role = user?.role;
    if (role === "admin") {
      return [
        { to: overviewTo, label: "Home", icon: Home },
        { to: "/evidence", label: "Verify", icon: Shield },
        { to: "/methodology", label: "Config", icon: Sparkles },
        { to: "/settings", label: "Settings", icon: Settings },
      ];
    }
    if (role === "scout") {
      return [
        { to: overviewTo, label: "Home", icon: Home },
        { to: "/compare", label: "Compare", icon: BarChart3 },
        { to: "/discovery", label: "Discover", icon: Compass },
        { to: "/messages", label: "Inbox", icon: MessageSquare },
        { to: "/reports/latest", label: "Reports", icon: FileText },
      ];
    }
    if (role === "coach" || role === "organization") {
      return [
        { to: overviewTo, label: "Home", icon: Home },
        { to: "/evidence", label: "Verify", icon: Shield },
        { to: "/discovery", label: "Discover", icon: Compass },
        { to: "/messages", label: "Inbox", icon: MessageSquare },
        { to: "/opportunities", label: "Trials", icon: Briefcase },
      ];
    }
    return [
      { to: overviewTo, label: "Home", icon: Home },
      { to: "/performance", label: "Stats", icon: Activity },
      { to: "/opportunities", label: "Trials", icon: Compass },
      { to: "/messages", label: "Inbox", icon: MessageSquare },
      { to: "/profile", label: "Profile", icon: Award },
    ];
  }, [user?.role]);

  const handleMarkRead = async () => {
    await api.post("/notifications/read-all");
    await qc.invalidateQueries({ queryKey: ["notifications"] });
  };

  const handleLogout = async () => {
    await logout();
    navigate("/login");
  };

  const handleWorkspaceSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = workspaceQuery.trim();
    if (!q) return;
    if (filteredNav.length === 1) {
      navigate(filteredNav[0].to);
      return;
    }
    if (user?.role === "athlete") {
      navigate("/performance");
    } else {
      navigate(`/discovery?q=${encodeURIComponent(q)}`);
    }
  };

  return (
    <div className="min-h-screen bg-[#EAF0F6] text-[#15283B] dark:bg-[#0B1322] dark:text-[#EAF1FA]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-[#44E6B3] focus:px-3 focus:py-2 focus:font-semibold focus:text-[#0B1322]"
      >
        Skip to main content
      </a>

      {/* Mobile Drawer Backdrop */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-[#0B1322]/70 backdrop-blur-sm lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Left Sidebar */}
      <aside
        aria-label="Primary Sidebar Navigation"
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-[#CBD5E1] bg-white transition-transform dark:border-[#2C4057] dark:bg-[#142235] lg:translate-x-0",
          mobileOpen ? "translate-x-0" : "-translate-x-full"
        )}
      >
        <div className="flex h-16 items-center justify-between border-b border-[#CBD5E1] px-5 dark:border-[#2C4057]">
          <Link
            to="/"
            className="flex items-center gap-2.5 font-display text-lg font-extrabold tracking-tight text-[#15283B] dark:text-[#EAF1FA]"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#087E59] text-xs font-extrabold text-white dark:bg-[#44E6B3] dark:text-[#0B1322]">
              AQ
            </span>
            <span>AthletiQ AI</span>
          </Link>
          <button
            type="button"
            aria-label="Close navigation menu"
            onClick={() => setMobileOpen(false)}
            className="rounded-lg p-2 text-[#64748B] hover:bg-slate-100 lg:hidden dark:text-[#A4B7CE] dark:hover:bg-[#0B1322]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="px-4 pt-3">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B] dark:text-[#A4B7CE]">
            Workspace
          </p>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto p-3">
          {filteredNav.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) => {
                  const active =
                    isActive ||
                    (item.matchPrefix ? location.pathname.startsWith(item.matchPrefix) : false);
                  return cn(
                    "flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-colors",
                    active
                      ? "bg-[#087E59] text-white dark:bg-[#44E6B3]/15 dark:text-[#44E6B3] dark:ring-1 dark:ring-[#44E6B3]/40"
                      : "text-[#64748B] hover:bg-slate-100 hover:text-[#15283B] dark:text-[#A4B7CE] dark:hover:bg-[#0B1322]/70 dark:hover:text-[#EAF1FA]"
                  );
                }}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="border-t border-[#CBD5E1] p-4 dark:border-[#2C4057]">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-[#15283B] dark:text-[#EAF1FA]">
                {user?.fullName}
              </p>
              <p className="truncate text-xs text-[#64748B] dark:text-[#A4B7CE]">{user?.email}</p>
            </div>
            <Badge tone="emerald">{user?.role}</Badge>
          </div>
          <Button variant="outline" size="sm" className="w-full" onClick={handleLogout}>
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </Button>
        </div>
      </aside>

      {/* Main Content Wrapper */}
      <div className="lg:pl-64">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-[#CBD5E1] bg-white/95 px-4 backdrop-blur dark:border-[#2C4057] dark:bg-[#142235]/95 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              aria-label="Open navigation menu"
              onClick={() => setMobileOpen(true)}
              className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-[#64748B] hover:bg-slate-100 lg:hidden dark:text-[#A4B7CE] dark:hover:bg-[#0B1322]"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex min-w-0 items-center gap-2 text-sm">
              <span className="hidden font-semibold text-[#15283B] sm:inline dark:text-[#EAF1FA]">
                AthletiQ AI
              </span>
              <span className="hidden text-[#64748B] sm:inline dark:text-[#2C4057]">/</span>
              <span className="truncate font-medium text-[#64748B] dark:text-[#A4B7CE]">
                {currentSectionTitle}
              </span>
            </div>
          </div>

          <form
            onSubmit={handleWorkspaceSearchSubmit}
            className="hidden max-w-xs flex-1 md:block"
            role="search"
          >
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#64748B] dark:text-[#A4B7CE]"
                aria-hidden="true"
              />
              <input
                type="search"
                value={workspaceQuery}
                onChange={(e) => setWorkspaceQuery(e.target.value)}
                placeholder="Search workspace"
                aria-label="Search workspace"
                className="w-full rounded-lg border border-[#CBD5E1] bg-[#EAF0F6]/60 py-1.5 pl-9 pr-3 text-xs text-[#15283B] placeholder:text-[#64748B] focus:border-[#087E59] focus:outline-none dark:border-[#2C4057] dark:bg-[#0B1322] dark:text-[#EAF1FA] dark:placeholder:text-[#A4B7CE]/70 dark:focus:border-[#44E6B3]"
              />
            </div>
          </form>

          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} theme`}
              onClick={toggleTheme}
              className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-[#CBD5E1] text-[#15283B] hover:bg-slate-100 dark:border-[#2C4057] dark:text-[#A4B7CE] dark:hover:bg-[#0B1322]"
            >
              {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            <div className="relative">
              <button
                type="button"
                aria-label="Notifications"
                onClick={() => setNotifOpen((o) => !o)}
                className="relative flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-[#CBD5E1] text-[#15283B] hover:bg-slate-100 dark:border-[#2C4057] dark:text-[#A4B7CE] dark:hover:bg-[#0B1322]"
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute right-1 top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#EF4444] px-1 text-[10px] font-bold text-white">
                    {unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 rounded-2xl border border-[#CBD5E1] bg-white p-3 shadow-xl dark:border-[#2C4057] dark:bg-[#142235]">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-sm font-semibold">Notifications</span>
                    <button
                      type="button"
                      onClick={handleMarkRead}
                      className="text-xs font-medium text-[#087E59] hover:underline dark:text-[#44E6B3]"
                    >
                      Mark all read
                    </button>
                  </div>
                  <div className="max-h-72 space-y-2 overflow-y-auto">
                    {notifications.length === 0 ? (
                      <p className="py-4 text-center text-xs text-[#64748B] dark:text-[#A4B7CE]">
                        No notifications yet
                      </p>
                    ) : (
                      notifications.slice(0, 8).map((n) => (
                        <div
                          key={n._id}
                          className={cn(
                            "rounded-xl p-2.5 text-xs",
                            n.read
                              ? "bg-slate-50 dark:bg-[#0B1322]"
                              : "bg-emerald-50 dark:bg-[#44E6B3]/10"
                          )}
                        >
                          <p className="font-semibold text-[#15283B] dark:text-[#EAF1FA]">
                            {n.title}
                          </p>
                          <p className="text-[#64748B] dark:text-[#A4B7CE]">{n.body}</p>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            <Link
              to={user?.role === "athlete" ? "/profile" : "/settings"}
              aria-label="Account profile"
              className="hidden h-9 min-w-[36px] items-center justify-center rounded-full bg-[#087E59]/15 px-2.5 text-xs font-bold text-[#087E59] sm:inline-flex dark:bg-[#44E6B3]/15 dark:text-[#44E6B3]"
            >
              {getInitials(user?.fullName)}
            </Link>
          </div>
        </header>

        <main id="main-content" className="mx-auto max-w-7xl p-4 pb-24 sm:p-6 md:pb-8">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar (<= 767px) */}
      <nav
        aria-label="Mobile Bottom Navigation"
        className="no-print fixed inset-x-0 bottom-0 z-30 flex items-center justify-around border-t border-[#CBD5E1] bg-white/95 px-1 py-1 backdrop-blur md:hidden dark:border-[#2C4057] dark:bg-[#142235]/95"
      >
        {mobileTabs.map((tab) => {
          const Icon = tab.icon;
          return (
            <NavLink
              key={tab.label}
              to={tab.to}
              className={({ isActive }) =>
                cn(
                  "flex min-h-[44px] min-w-[56px] flex-col items-center justify-center gap-0.5 rounded-lg px-2 py-1 text-[11px] font-medium",
                  isActive
                    ? "text-[#087E59] dark:text-[#44E6B3]"
                    : "text-[#64748B] dark:text-[#A4B7CE]"
                )
              }
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              <span>{tab.label}</span>
            </NavLink>
          );
        })}
      </nav>
    </div>
  );
}
