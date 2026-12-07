import React, { useEffect, useRef, useState } from "react";
import {
  Activity,
  Bell,
  CalendarClock,
  Car,
  CheckCheck,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  FileSpreadsheet,
  Inbox,
  LayoutDashboard,
  LogOut,
  MapPinned,
  Menu,
  MessageSquareText,
  Settings,
  Shield,
  Users,
  X,
} from "lucide-react";
import { Link, navigate, useLocation } from "../../lib/router";
import { useAuth } from "../context/AuthContext";
import { adminFetch } from "../utils/api";
import { formatIstDateTime, ROLE_LABELS } from "../utils/constants";

const NAV_GROUPS = [
  {
    title: "OVERVIEW",
    items: [
      { to: "/admin/dashboard", label: "Dashboard", icon: LayoutDashboard },
    ],
  },
  {
    title: "CUSTOMER MANAGEMENT",
    items: [
      { to: "/admin/enquiries", label: "Customer Enquiries", icon: Inbox },
      { to: "/admin/contacts", label: "Contact Submissions", icon: MessageSquareText },
      { to: "/admin/follow-ups", label: "Follow-ups", icon: CalendarClock },
    ],
  },
  {
    title: "ONBOARDING MANAGEMENT",
    items: [
      { to: "/admin/partners", label: "Fleet Partner Applications", icon: Car },
      { to: "/admin/drivers", label: "Driver Applications", icon: Users },
    ],
  },
  {
    title: "REPORTS",
    items: [
      { to: "/admin/reports/districts", label: "District-wise Reports", icon: MapPinned },
      { to: "/admin/reports", label: "Data Export", icon: Download },
    ],
  },
  {
    title: "ADMINISTRATION",
    items: [
      {
        to: "/admin/users",
        label: "Admin Users",
        icon: Shield,
        roles: ["super_admin", "branch_admin"],
      },
      { to: "/admin/settings", label: "Settings", icon: Settings },
      {
        to: "/admin/activity-logs",
        label: "Activity Logs",
        icon: Activity,
        roles: ["super_admin", "branch_admin"],
      },
    ],
  },
];

const MODULE_ROUTE_MAP = {
  enquiry: "/admin/enquiries",
  partner: "/admin/partners",
  driver: "/admin/drivers",
  contact: "/admin/contacts",
  follow_up: "/admin/follow-ups",
};

export default function AdminLayout({ title, subtitle, actions, children }) {
  const { user, logout } = useAuth();
  const { path } = useLocation();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);

  const notifRef = useRef(null);
  const profileRef = useRef(null);

  useEffect(() => {
    setMobileOpen(false);
  }, [path]);

  const loadNotifications = async () => {
    try {
      const data = await adminFetch("/notifications");
      setNotifications(data.notifications || []);
      setUnreadCount(data.unreadCount || 0);
    } catch {
      // silent background check
    }
  };

  useEffect(() => {
    loadNotifications();
    const timer = setInterval(loadNotifications, 45000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const onDown = (e) => {
      if (notifRef.current && !notifRef.current.contains(e.target)) {
        setNotifOpen(false);
      }
      if (profileRef.current && !profileRef.current.contains(e.target)) {
        setProfileOpen(false);
      }
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, []);

  const markRead = async (notif) => {
    if (!notif.is_read) {
      try {
        await adminFetch(`/notifications/${notif.id}/read`, { method: "POST" });
        setNotifications((prev) =>
          prev.map((n) => (n.id === notif.id ? { ...n, is_read: 1 } : n))
        );
        setUnreadCount((c) => Math.max(0, c - 1));
      } catch {
        // ignore
      }
    }
    setNotifOpen(false);
    const target = MODULE_ROUTE_MAP[notif.module];
    if (target) {
      navigate(
        notif.record_id && notif.module !== "follow_up"
          ? `${target}?open=${notif.record_id}`
          : target
      );
    }
  };

  const markAllRead = async () => {
    try {
      await adminFetch("/notifications/read-all", { method: "POST" });
      setNotifications((prev) => prev.map((n) => ({ ...n, is_read: 1 })));
      setUnreadCount(0);
    } catch {
      // ignore
    }
  };

  const renderSidebarNav = (isMobile = false) => (
    <div className="flex h-full flex-col bg-white border-r border-slate-200">
      {/* Brand header */}
      <div className="flex h-16 items-center justify-between border-b border-slate-200 px-4">
        <Link to="/admin/dashboard" className="flex items-center gap-2.5 min-w-0">
          <img
            src="/images/brand/v-taxi-app-icon-master.png"
            alt="V TAXI"
            className="h-8 w-8 rounded-lg object-contain shrink-0"
          />
          {(!collapsed || isMobile) && (
            <div className="min-w-0">
              <span className="block font-display text-sm font-extrabold tracking-tight text-navy-900">
                V TAXI
              </span>
              <span className="block text-[10px] font-semibold uppercase tracking-wider text-crimson-600">
                Admin Portal
              </span>
            </div>
          )}
        </Link>

        {isMobile ? (
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
            aria-label="Close menu"
          >
            <X className="h-4 w-4" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            className="hidden lg:inline-flex rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {collapsed ? (
              <ChevronRight className="h-4 w-4" />
            ) : (
              <ChevronLeft className="h-4 w-4" />
            )}
          </button>
        )}
      </div>

      {/* Navigation groups */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
        {NAV_GROUPS.map((group) => {
          const visibleItems = group.items.filter(
            (item) => !item.roles || item.roles.includes(user?.role)
          );
          if (!visibleItems.length) return null;

          return (
            <div key={group.title}>
              {(!collapsed || isMobile) && (
                <p className="px-2.5 mb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  {group.title}
                </p>
              )}
              <ul className="space-y-0.5">
                {visibleItems.map((item) => {
                  const Icon = item.icon;
                  const active =
                    item.to === "/admin/reports"
                      ? path === "/admin/reports"
                      : path === item.to || path.startsWith(`${item.to}/`);

                  return (
                    <li key={item.to}>
                      <Link
                        to={item.to}
                        title={collapsed && !isMobile ? item.label : undefined}
                        className={`flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium transition ${
                          active
                            ? "bg-crimson-50 text-crimson-700 font-semibold"
                            : "text-slate-600 hover:bg-slate-50 hover:text-navy-900"
                        } ${collapsed && !isMobile ? "justify-center" : ""}`}
                      >
                        <Icon
                          className={`h-4 w-4 shrink-0 ${
                            active ? "text-crimson-600" : "text-slate-400"
                          }`}
                        />
                        {(!collapsed || isMobile) && (
                          <span className="truncate">{item.label}</span>
                        )}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}

        {/* Logout link inside Administration */}
        <div className="pt-1 border-t border-slate-100">
          <button
            type="button"
            onClick={logout}
            title={collapsed && !isMobile ? "Logout" : undefined}
            className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-600 hover:bg-red-50 hover:text-red-700 transition ${
              collapsed && !isMobile ? "justify-center" : ""
            }`}
          >
            <LogOut className="h-4 w-4 shrink-0 text-slate-400" />
            {(!collapsed || isMobile) && <span>Logout</span>}
          </button>
        </div>
      </nav>

      {/* Public site quick link */}
      {(!collapsed || isMobile) && (
        <div className="border-t border-slate-200 p-3">
          <a
            href="/"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-[11px] font-medium text-slate-600 hover:bg-slate-100 transition"
          >
            <span>View Public Website</span>
            <FileSpreadsheet className="h-3.5 w-3.5 text-slate-400" />
          </a>
        </div>
      )}
    </div>
  );

  const initials = (user?.full_name || "A")
    .split(" ")
    .map((s) => s[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 font-sans flex">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:block shrink-0 transition-all duration-200 ${
          collapsed ? "w-[72px]" : "w-64"
        }`}
      >
        <div className="sticky top-0 h-screen">{renderSidebarNav(false)}</div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/50"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 w-64 max-w-[80vw] h-full">
            {renderSidebarNav(true)}
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Header */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden rounded-lg p-2 text-slate-600 hover:bg-slate-100"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <h1 className="font-display text-base sm:text-lg font-bold text-navy-900 truncate">
                {title}
              </h1>
              {subtitle && (
                <p className="text-[11px] text-slate-500 truncate hidden sm:block">
                  {subtitle}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {/* Notifications */}
            <div className="relative" ref={notifRef}>
              <button
                type="button"
                onClick={() => {
                  setNotifOpen((o) => !o);
                  if (!notifOpen) loadNotifications();
                }}
                className="relative flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 transition"
                aria-label="Notifications"
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-crimson-600 px-1 text-[10px] font-bold text-white">
                    {unreadCount > 99 ? "99+" : unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-xl border border-slate-200 bg-white shadow-xl z-50 overflow-hidden">
                  <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-navy-900">
                        Notifications
                      </span>
                      {unreadCount > 0 && (
                        <span className="rounded-full bg-crimson-50 px-2 py-0.5 text-[10px] font-bold text-crimson-700">
                          {unreadCount} new
                        </span>
                      )}
                    </div>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={markAllRead}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-crimson-600 hover:underline"
                      >
                        <CheckCheck className="h-3.5 w-3.5" />
                        Mark all read
                      </button>
                    )}
                  </div>

                  <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                    {notifications.length === 0 ? (
                      <div className="px-4 py-8 text-center text-xs text-slate-500">
                        You are all caught up. No notifications yet.
                      </div>
                    ) : (
                      notifications.map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => markRead(n)}
                          className={`w-full text-left px-4 py-3 hover:bg-slate-50 transition flex items-start gap-2.5 ${
                            n.is_read ? "bg-white" : "bg-crimson-50/35"
                          }`}
                        >
                          <span
                            className={`mt-1.5 h-2 w-2 rounded-full shrink-0 ${
                              n.is_read ? "bg-slate-200" : "bg-crimson-600"
                            }`}
                          />
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-semibold text-navy-900 truncate">
                              {n.title}
                            </p>
                            <p className="mt-0.5 text-[11px] text-slate-600 line-clamp-2">
                              {n.message}
                            </p>
                            <p className="mt-1 text-[10px] text-slate-400">
                              {formatIstDateTime(n.created_at)}
                            </p>
                          </div>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Profile Dropdown */}
            <div className="relative" ref={profileRef}>
              <button
                type="button"
                onClick={() => setProfileOpen((o) => !o)}
                className="flex items-center gap-2.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 hover:bg-slate-50 transition"
              >
                <div className="flex h-7 w-7 items-center justify-center rounded-md bg-navy-900 text-[11px] font-bold text-white">
                  {initials}
                </div>
                <div className="hidden sm:block text-left leading-tight">
                  <p className="text-xs font-semibold text-navy-900 max-w-[130px] truncate">
                    {user?.full_name}
                  </p>
                  <p className="text-[10px] text-slate-500">
                    {ROLE_LABELS[user?.role] || user?.role}
                  </p>
                </div>
                <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
              </button>

              {profileOpen && (
                <div className="absolute right-0 mt-2 w-60 rounded-xl border border-slate-200 bg-white shadow-xl z-50 py-1.5">
                  <div className="border-b border-slate-100 px-3.5 py-2.5">
                    <p className="text-xs font-bold text-navy-900 truncate">
                      {user?.full_name}
                    </p>
                    <p className="text-[11px] text-slate-500 truncate">
                      {user?.email}
                    </p>
                    <span className="mt-1.5 inline-block rounded bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                      {ROLE_LABELS[user?.role] || user?.role}
                    </span>
                  </div>
                  <Link
                    to="/admin/settings"
                    onClick={() => setProfileOpen(false)}
                    className="flex items-center gap-2 px-3.5 py-2 text-xs text-slate-700 hover:bg-slate-50"
                  >
                    <Settings className="h-3.5 w-3.5 text-slate-400" />
                    Profile & Settings
                  </Link>
                  <button
                    type="button"
                    onClick={() => {
                      setProfileOpen(false);
                      logout();
                    }}
                    className="flex w-full items-center gap-2 px-3.5 py-2 text-xs text-red-600 hover:bg-red-50"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    Sign out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Page Actions bar (optional) */}
        {actions && (
          <div className="border-b border-slate-200 bg-white px-4 sm:px-6 py-3">
            {actions}
          </div>
        )}

        {/* Content */}
        <main className="flex-1 p-4 sm:p-6 max-w-[1600px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
