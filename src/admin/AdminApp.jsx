import React, { useEffect } from "react";
import { Loader2 } from "lucide-react";
import { navigate, useLocation } from "../lib/router";
import { AuthProvider, ToastProvider, useAuth } from "./context/AuthContext";
import LoginPage from "./pages/LoginPage";
import DashboardPage from "./pages/DashboardPage";
import EnquiriesPage from "./pages/EnquiriesPage";
import PartnersPage from "./pages/PartnersPage";
import DriversPage from "./pages/DriversPage";
import ContactsPage from "./pages/ContactsPage";
import FollowUpsPage from "./pages/FollowUpsPage";
import DistrictReportsPage from "./pages/DistrictReportsPage";
import ReportsExportPage from "./pages/ReportsExportPage";
import UsersPage from "./pages/UsersPage";
import SettingsPage from "./pages/SettingsPage";
import ActivityLogsPage from "./pages/ActivityLogsPage";

function AdminRouter() {
  const { path } = useLocation();
  const { user, loading } = useAuth();

  // Prevent search engine indexing of all /admin pages
  useEffect(() => {
    const prevTitle = document.title;
    document.title = "V TAXI Admin Portal";

    const updateRobots = (selector, name, content) => {
      const el = document.querySelector(selector);
      if (!el) return null;
      const prev = el.getAttribute("content");
      el.setAttribute("content", content);
      return () => {
        if (prev != null) el.setAttribute("content", prev);
      };
    };

    const cleanups = [
      updateRobots('meta[name="robots"]', "robots", "noindex, nofollow"),
      updateRobots('meta[name="googlebot"]', "googlebot", "noindex, nofollow"),
      updateRobots('meta[name="bingbot"]', "bingbot", "noindex, nofollow"),
    ].filter(Boolean);

    return () => {
      document.title = prevTitle;
      cleanups.forEach((fn) => fn());
    };
  }, []);

  useEffect(() => {
    if (loading) return;
    if (!user && path !== "/admin/login") {
      navigate("/admin/login", { replace: true });
      return;
    }
    if (user && (path === "/admin" || path === "/admin/login")) {
      navigate("/admin/dashboard", { replace: true });
      return;
    }
    if (
      user?.role === "staff" &&
      (path === "/admin/users" || path === "/admin/activity-logs")
    ) {
      navigate("/admin/dashboard", { replace: true });
    }
  }, [loading, user, path]);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center gap-3 text-xs text-slate-500">
        <Loader2 className="h-6 w-6 animate-spin text-crimson-600" />
        <span>Verifying admin session…</span>
      </div>
    );
  }

  if (!user) {
    return <LoginPage />;
  }

  if (path === "/admin/login" || path === "/admin") {
    return <DashboardPage />;
  }

  switch (path) {
    case "/admin/dashboard":
      return <DashboardPage />;
    case "/admin/enquiries":
      return <EnquiriesPage />;
    case "/admin/partners":
      return <PartnersPage />;
    case "/admin/drivers":
      return <DriversPage />;
    case "/admin/contacts":
      return <ContactsPage />;
    case "/admin/follow-ups":
      return <FollowUpsPage />;
    case "/admin/reports/districts":
      return <DistrictReportsPage />;
    case "/admin/reports":
      return <ReportsExportPage />;
    case "/admin/users":
      return user.role === "staff" ? <DashboardPage /> : <UsersPage />;
    case "/admin/settings":
      return <SettingsPage />;
    case "/admin/activity-logs":
      return user.role === "staff" ? <DashboardPage /> : <ActivityLogsPage />;
    default:
      return <DashboardPage />;
  }
}

export default function AdminApp() {
  return (
    <ToastProvider>
      <AuthProvider>
        <AdminRouter />
      </AuthProvider>
    </ToastProvider>
  );
}
