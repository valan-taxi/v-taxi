import React, { useCallback, useEffect, useState } from "react";
import { Activity, Search } from "lucide-react";
import AdminLayout from "../components/AdminLayout";
import {
  adminInputCls,
  adminSelectCls,
  EmptyState,
  Pagination,
  StatusBadge,
  TableSkeleton,
} from "../components/UI";
import { adminFetch } from "../utils/api";
import { formatIstDateTime, ROLE_LABELS } from "../utils/constants";
import { useToast } from "../context/AuthContext";

const MODULES = [
  "auth",
  "enquiry",
  "partner",
  "driver",
  "contact",
  "follow_up",
  "users",
  "settings",
  "reports",
];

export default function ActivityLogsPage() {
  const { showToast } = useToast();
  const [search, setSearch] = useState("");
  const [moduleFilter, setModuleFilter] = useState("all");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [page, setPage] = useState(1);

  const [data, setData] = useState({ items: [], total: 0, totalPages: 1, pageSize: 30 });
  const [loading, setLoading] = useState(true);

  const loadLogs = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        page: String(page),
        pageSize: "30",
      });
      if (search.trim()) qs.set("search", search.trim());
      if (moduleFilter !== "all") qs.set("module", moduleFilter);
      if (fromDate) qs.set("from", fromDate);
      if (toDate) qs.set("to", toDate);
      const res = await adminFetch(`/activity-logs?${qs.toString()}`);
      setData(res);
    } catch (err) {
      showToast(err.message || "Failed to load activity logs.", "error");
    } finally {
      setLoading(false);
    }
  }, [page, search, moduleFilter, fromDate, toDate, showToast]);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  return (
    <AdminLayout
      title="Activity Logs"
      subtitle="Immutable administrative audit trail across all V TAXI modules (IST)"
    >
      <div className="mb-4 rounded-xl border border-slate-200 bg-white p-4 shadow-xs grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search admin, action, record code…"
            className={`${adminInputCls} pl-8`}
          />
        </div>

        <select
          value={moduleFilter}
          onChange={(e) => {
            setModuleFilter(e.target.value);
            setPage(1);
          }}
          className={adminSelectCls}
        >
          <option value="all">All Modules</option>
          {MODULES.map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </select>

        <input
          type="date"
          value={fromDate}
          onChange={(e) => {
            setFromDate(e.target.value);
            setPage(1);
          }}
          className={adminInputCls}
        />
        <input
          type="date"
          value={toDate}
          onChange={(e) => {
            setToDate(e.target.value);
            setPage(1);
          }}
          className={adminInputCls}
        />
      </div>

      {loading ? (
        <TableSkeleton rows={10} cols={6} />
      ) : data.items.length === 0 ? (
        <EmptyState
          icon={Activity}
          title="No audit logs found"
          description="Administrative actions such as logins, approvals, status updates, and exports are logged here automatically."
        />
      ) : (
        <div className="rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500">
                <tr>
                  <th className="px-4 py-3">Timestamp (IST)</th>
                  <th className="px-3 py-3">Admin</th>
                  <th className="px-3 py-3">Action</th>
                  <th className="px-3 py-3">Module & Record</th>
                  <th className="px-3 py-3">Status Change</th>
                  <th className="px-4 py-3">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.items.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/80 transition">
                    <td className="px-4 py-2.5 text-[11px] text-slate-500 whitespace-nowrap">
                      {formatIstDateTime(log.created_at)}
                    </td>
                    <td className="px-3 py-2.5">
                      <p className="font-semibold text-navy-900">
                        {log.admin_name}
                      </p>
                      <p className="text-[10px] text-slate-500">
                        {ROLE_LABELS[log.admin_role] || log.admin_role}
                      </p>
                    </td>
                    <td className="px-3 py-2.5 font-semibold text-navy-900 whitespace-nowrap">
                      {log.action}
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      <span className="capitalize text-slate-700">
                        {log.module}
                      </span>
                      {log.record_code && (
                        <span className="ml-1.5 font-mono text-[11px] font-semibold text-crimson-700">
                          {log.record_code}
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      {log.new_status ? (
                        <div className="flex items-center gap-1">
                          {log.previous_status && (
                            <>
                              <StatusBadge status={log.previous_status} />
                              <span className="text-slate-400">→</span>
                            </>
                          )}
                          <StatusBadge status={log.new_status} />
                        </div>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="px-4 py-2.5 text-[11px] text-slate-600 max-w-xs truncate">
                      {log.details || "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination
            page={data.page}
            totalPages={data.totalPages}
            total={data.total}
            pageSize={data.pageSize}
            onPageChange={setPage}
          />
        </div>
      )}
    </AdminLayout>
  );
}
