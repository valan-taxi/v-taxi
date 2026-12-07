import React, { useCallback, useEffect, useState } from "react";
import {
  Activity,
  AlertTriangle,
  Calendar,
  CalendarClock,
  Car,
  CheckCircle2,
  Clock,
  Inbox,
  MapPin,
  MessageSquareText,
  RefreshCw,
  Sparkles,
  TrendingUp,
  UserCheck,
  Users,
} from "lucide-react";
import AdminLayout from "../components/AdminLayout";
import { EmptyState, StatCard, StatusBadge } from "../components/UI";
import { adminFetch } from "../utils/api";
import {
  daysAgoIst,
  formatIstDate,
  formatIstDateTime,
  todayIst,
} from "../utils/constants";
import { navigate } from "../../lib/router";

function TrendBars({ data, activeKeys }) {
  if (!data || !data.length) {
    return (
      <div className="py-10 text-center text-xs text-slate-400">
        No trend data for selected range.
      </div>
    );
  }
  const maxVal = Math.max(
    1,
    ...data.map((d) =>
      activeKeys.reduce((sum, k) => sum + (Number(d[k.key]) || 0), 0)
    )
  );

  return (
    <div className="space-y-3">
      <div className="flex items-end gap-1.5 h-44 pt-4">
        {data.map((d) => {
          const total = activeKeys.reduce(
            (sum, k) => sum + (Number(d[k.key]) || 0),
            0
          );
          const pct = Math.round((total / maxVal) * 100);
          return (
            <div
              key={d.date}
              className="group relative flex-1 flex flex-col items-center justify-end h-full min-w-[14px]"
            >
              {/* Hover tooltip */}
              <div className="pointer-events-none absolute -top-2 z-20 hidden group-hover:block rounded-lg border border-slate-200 bg-navy-900 px-2.5 py-1.5 text-[10px] text-white shadow-lg whitespace-nowrap">
                <p className="font-bold">{d.date}</p>
                {activeKeys.map((k) => (
                  <p key={k.key}>
                    {k.label}: {d[k.key] || 0}
                  </p>
                ))}
              </div>
              <div
                className="w-full max-w-[26px] rounded-t-md overflow-hidden flex flex-col justify-end bg-slate-100 transition-all"
                style={{ height: `${Math.max(4, pct)}%` }}
              >
                {activeKeys.map((k) => {
                  const val = Number(d[k.key]) || 0;
                  if (!val || !total) return null;
                  const segPct = (val / total) * 100;
                  return (
                    <div
                      key={k.key}
                      style={{ height: `${segPct}%` }}
                      className={k.color}
                    />
                  );
                })}
              </div>
              <span className="mt-1.5 text-[9px] text-slate-400 truncate max-w-full">
                {d.date.slice(5)}
              </span>
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-600 pt-1 border-t border-slate-100">
        {activeKeys.map((k) => (
          <div key={k.key} className="flex items-center gap-1.5">
            <span className={`h-2.5 w-2.5 rounded-xs ${k.color}`} />
            <span>{k.label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function DashboardPage() {
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [trendGranularity, setTrendGranularity] = useState("daily"); // daily | weekly | monthly
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const qs = new URLSearchParams();
      if (fromDate) qs.set("from", fromDate);
      if (toDate) qs.set("to", toDate);
      const res = await adminFetch(
        `/dashboard${qs.toString() ? `?${qs.toString()}` : ""}`
      );
      setData(res);
    } catch (err) {
      setError(err?.message || "Failed to load dashboard data.");
    } finally {
      setLoading(false);
    }
  }, [fromDate, toDate]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const applyQuickRange = (days) => {
    if (!days) {
      setFromDate("");
      setToDate("");
      return;
    }
    setFromDate(daysAgoIst(days - 1));
    setToDate(todayIst());
  };

  const stats = data?.stats || {};
  const trendSeries = data?.trends?.[trendGranularity] || [];
  const enquiryStatusList = data?.enquiryStatusDistribution || [];
  const maxEnqStatus = Math.max(
    1,
    ...enquiryStatusList.map((s) => s.count || 0)
  );
  const districtList = data?.districtDistribution || [];
  const maxDistrict = Math.max(1, ...districtList.map((d) => d.total || 0));

  const modulePath = (mod, id) => {
    if (mod === "enquiry") return `/admin/enquiries?open=${id}`;
    if (mod === "partner") return `/admin/partners?open=${id}`;
    if (mod === "driver") return `/admin/drivers?open=${id}`;
    if (mod === "contact") return `/admin/contacts?open=${id}`;
    return "/admin/dashboard";
  };

  return (
    <AdminLayout
      title="Dashboard"
      subtitle="Real-time overview of customer enquiries, onboarding applications, and follow-ups (IST)"
      actions={
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600">
              <Calendar className="h-3.5 w-3.5 text-slate-400" />
              <span>Date range:</span>
            </div>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="h-8 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-700 focus:border-crimson-500 focus:outline-none"
            />
            <span className="text-xs text-slate-400">to</span>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="h-8 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-700 focus:border-crimson-500 focus:outline-none"
            />
            <div className="flex items-center gap-1">
              {[
                { label: "All Time", days: 0 },
                { label: "Today", days: 1 },
                { label: "7D", days: 7 },
                { label: "30D", days: 30 },
              ].map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => applyQuickRange(preset.days)}
                  className="h-8 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-[11px] font-semibold text-slate-600 hover:bg-slate-100 transition"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={loadDashboard}
            disabled={loading}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>
      }
    >
      {error && (
        <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">
          {error}
        </div>
      )}

      {loading && !data ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {Array.from({ length: 10 }).map((_, i) => (
            <div
              key={i}
              className="h-24 rounded-xl border border-slate-200 bg-white p-4 animate-pulse"
            >
              <div className="h-3 w-24 rounded bg-slate-200" />
              <div className="mt-3 h-6 w-14 rounded bg-slate-100" />
            </div>
          ))}
        </div>
      ) : (
        <div className="space-y-6">
          {/* 10 KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-4">
            <StatCard
              label="Total Customer Enquiries"
              value={stats.totalEnquiries}
              icon={Inbox}
              tone="crimson"
              onClick={() => navigate("/admin/enquiries")}
            />
            <StatCard
              label="New Enquiries"
              value={stats.newEnquiries}
              sublabel="Awaiting initial response"
              icon={Sparkles}
              tone="blue"
              onClick={() => navigate("/admin/enquiries?status=New")}
            />
            <StatCard
              label="Pending Enquiries"
              value={stats.pendingEnquiries}
              sublabel="In active pipeline"
              icon={Clock}
              tone="amber"
              onClick={() => navigate("/admin/enquiries")}
            />
            <StatCard
              label="Fleet Partner Applications"
              value={stats.totalPartners}
              icon={Car}
              tone="navy"
              onClick={() => navigate("/admin/partners")}
            />
            <StatCard
              label="Approved Fleet Partners"
              value={stats.approvedPartners}
              sublabel="Approved & Onboarded"
              icon={CheckCircle2}
              tone="emerald"
              onClick={() => navigate("/admin/partners?status=Approved")}
            />
            <StatCard
              label="Total Driver Applications"
              value={stats.totalDrivers}
              icon={Users}
              tone="navy"
              onClick={() => navigate("/admin/drivers")}
            />
            <StatCard
              label="Approved Drivers"
              value={stats.approvedDrivers}
              sublabel="Approved & Onboarded"
              icon={UserCheck}
              tone="emerald"
              onClick={() => navigate("/admin/drivers?status=Approved")}
            />
            <StatCard
              label="Pending Follow-ups"
              value={stats.pendingFollowUps}
              sublabel="Upcoming, due & overdue"
              icon={CalendarClock}
              tone="amber"
              onClick={() => navigate("/admin/follow-ups")}
            />
            <StatCard
              label="Today's Submissions"
              value={stats.todaysSubmissions}
              sublabel="Across all forms (IST)"
              icon={TrendingUp}
              tone="crimson"
            />
            <StatCard
              label="Total Contact Submissions"
              value={stats.totalContacts}
              icon={MessageSquareText}
              tone="slate"
              onClick={() => navigate("/admin/contacts")}
            />
          </div>

          {/* Trends & Distributions */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Enquiry & Onboarding Trends */}
            <div className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <div>
                  <h2 className="text-sm font-bold text-navy-900">
                    Enquiry, Partner & Driver Trends
                  </h2>
                  <p className="text-[11px] text-slate-500">
                    Submission volume grouped by {trendGranularity} intervals (IST)
                  </p>
                </div>
                <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-[11px] font-semibold">
                  {["daily", "weekly", "monthly"].map((g) => (
                    <button
                      key={g}
                      type="button"
                      onClick={() => setTrendGranularity(g)}
                      className={`rounded-md px-2.5 py-1 capitalize transition ${
                        trendGranularity === g
                          ? "bg-white text-navy-900 shadow-xs"
                          : "text-slate-500 hover:text-slate-800"
                      }`}
                    >
                      {g}
                    </button>
                  ))}
                </div>
              </div>

              <TrendBars
                data={trendSeries}
                activeKeys={[
                  { key: "enquiries", label: "Enquiries", color: "bg-crimson-500" },
                  { key: "partners", label: "Partners", color: "bg-navy-900" },
                  { key: "drivers", label: "Drivers", color: "bg-amber-500" },
                ]}
              />
            </div>

            {/* Enquiry Status Distribution */}
            <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="text-sm font-bold text-navy-900">
                Enquiry Status Distribution
              </h2>
              <p className="text-[11px] text-slate-500 mb-4">
                Live breakdown of customer enquiry stages
              </p>
              {enquiryStatusList.length === 0 ? (
                <p className="py-10 text-center text-xs text-slate-400">
                  No enquiries recorded yet.
                </p>
              ) : (
                <div className="space-y-3">
                  {enquiryStatusList.map((item) => (
                    <div key={item.status} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <StatusBadge status={item.status} />
                        <span className="font-semibold text-navy-900 tabular-nums">
                          {item.count}
                        </span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-crimson-500 transition-all"
                          style={{
                            width: `${Math.max(4, (item.count / maxEnqStatus) * 100)}%`,
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* District Distribution & Follow-ups */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Top Districts */}
            <div className="lg:col-span-6 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h2 className="text-sm font-bold text-navy-900 flex items-center gap-1.5">
                    <MapPin className="h-4 w-4 text-crimson-600" />
                    District-wise Submission Distribution
                  </h2>
                  <p className="text-[11px] text-slate-500">
                    Top active districts across enquiries & onboarding
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => navigate("/admin/reports/districts")}
                  className="text-xs font-semibold text-crimson-600 hover:underline"
                >
                  All 38 districts →
                </button>
              </div>

              {districtList.length === 0 ? (
                <p className="py-10 text-center text-xs text-slate-400">
                  No district submissions yet.
                </p>
              ) : (
                <div className="space-y-3">
                  {districtList.map((d) => (
                    <div key={d.district} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-slate-700">
                          {d.district}
                        </span>
                        <span className="text-[11px] text-slate-500 tabular-nums">
                          {d.enquiries} enq · {d.partners} prt · {d.drivers} drv{" "}
                          <strong className="text-navy-900 ml-1">
                            ({d.total})
                          </strong>
                        </span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-navy-900"
                          style={{
                            width: `${Math.max(4, (d.total / maxDistrict) * 100)}%`,
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Upcoming & Overdue Follow-ups */}
            <div className="lg:col-span-6 rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-5">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-bold text-navy-900">
                    Follow-up Queue
                  </h2>
                  <p className="text-[11px] text-slate-500">
                    Overdue and upcoming scheduled follow-ups
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => navigate("/admin/follow-ups")}
                  className="text-xs font-semibold text-crimson-600 hover:underline"
                >
                  Manage follow-ups →
                </button>
              </div>

              {/* Overdue */}
              <div>
                <p className="mb-2 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-red-600">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  Overdue ({data?.overdueFollowUps?.length || 0})
                </p>
                {!data?.overdueFollowUps?.length ? (
                  <p className="rounded-lg bg-slate-50 px-3 py-2.5 text-xs text-slate-500">
                    No overdue follow-ups.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100 rounded-lg border border-red-100 bg-red-50/30">
                    {data.overdueFollowUps.map((f) => (
                      <div
                        key={f.id}
                        className="flex items-center justify-between gap-3 px-3 py-2 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-navy-900 truncate">
                            {f.contact_name}{" "}
                            <span className="font-mono text-[11px] text-slate-500">
                              ({f.related_code})
                            </span>
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {f.category} · Due {formatIstDate(f.follow_up_date)}
                          </p>
                        </div>
                        <StatusBadge status="Overdue" />
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Upcoming */}
              <div>
                <p className="mb-2 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <CalendarClock className="h-3.5 w-3.5 text-amber-600" />
                  Due Today & Upcoming ({data?.upcomingFollowUps?.length || 0})
                </p>
                {!data?.upcomingFollowUps?.length ? (
                  <p className="rounded-lg bg-slate-50 px-3 py-2.5 text-xs text-slate-500">
                    No upcoming follow-ups scheduled.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                    {data.upcomingFollowUps.map((f) => (
                      <div
                        key={f.id}
                        className="flex items-center justify-between gap-3 px-3 py-2 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-navy-900 truncate">
                            {f.contact_name}{" "}
                            <span className="font-mono text-[11px] text-slate-500">
                              ({f.related_code})
                            </span>
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {f.category} · {formatIstDate(f.follow_up_date)}{" "}
                            {f.follow_up_time ? `at ${f.follow_up_time}` : ""}
                          </p>
                        </div>
                        <StatusBadge status={f.computed_status} />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Recent Submissions & Recent Admin Activities */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Recent Submissions */}
            <div className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="text-sm font-bold text-navy-900">
                Recent Website Submissions
              </h2>
              <p className="text-[11px] text-slate-500 mb-3">
                Latest customer enquiries, partner/driver applications, and contacts
              </p>
              {!data?.recentSubmissions?.length ? (
                <EmptyState
                  title="No submissions yet"
                  description="Submissions from the public website forms will appear here automatically."
                />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500">
                        <th className="py-2 pr-3">ID</th>
                        <th className="py-2 pr-3">Name</th>
                        <th className="py-2 pr-3">District</th>
                        <th className="py-2 pr-3">Status</th>
                        <th className="py-2 text-right">Submitted</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {data.recentSubmissions.map((item) => (
                        <tr
                          key={`${item.module}-${item.id}`}
                          onClick={() => navigate(modulePath(item.module, item.id))}
                          className="hover:bg-slate-50 cursor-pointer transition"
                        >
                          <td className="py-2.5 pr-3 font-mono text-[11px] font-semibold text-navy-900 whitespace-nowrap">
                            {item.code}
                          </td>
                          <td className="py-2.5 pr-3">
                            <p className="font-medium text-slate-800">
                              {item.name}
                            </p>
                            <p className="text-[11px] text-slate-400">
                              {item.mobile} · {item.module}
                            </p>
                          </td>
                          <td className="py-2.5 pr-3 text-slate-600 whitespace-nowrap">
                            {item.district || "—"}
                          </td>
                          <td className="py-2.5 pr-3">
                            <StatusBadge status={item.status} />
                          </td>
                          <td className="py-2.5 text-right text-[11px] text-slate-500 whitespace-nowrap">
                            {formatIstDateTime(item.created_at)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Recent Administrative Activities */}
            <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between mb-3">
                <div>
                  <h2 className="text-sm font-bold text-navy-900 flex items-center gap-1.5">
                    <Activity className="h-4 w-4 text-crimson-600" />
                    Recent Admin Activities
                  </h2>
                  <p className="text-[11px] text-slate-500">
                    Audit trail of administrative actions
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => navigate("/admin/activity-logs")}
                  className="text-xs font-semibold text-crimson-600 hover:underline"
                >
                  View logs →
                </button>
              </div>

              {!data?.recentActivities?.length ? (
                <p className="py-8 text-center text-xs text-slate-400">
                  No administrative activities logged yet.
                </p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {data.recentActivities.map((log) => (
                    <div key={log.id} className="py-2.5 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-navy-900">
                          {log.action}
                        </span>
                        <span className="text-[10px] text-slate-400 whitespace-nowrap">
                          {formatIstDateTime(log.created_at)}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-slate-600">
                        {log.admin_name} ·{" "}
                        <span className="capitalize">{log.module}</span>
                        {log.record_code ? ` (${log.record_code})` : ""}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </AdminLayout>
  );
}
