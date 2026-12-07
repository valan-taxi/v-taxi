import React, { useCallback, useEffect, useState } from "react";
import { Download, Printer, Search } from "lucide-react";
import AdminLayout from "../components/AdminLayout";
import {
  adminInputCls,
  adminSelectCls,
  EmptyState,
  Pagination,
  StatusBadge,
  TableSkeleton,
} from "../components/UI";
import { adminFetch, downloadAdminCsv } from "../utils/api";
import {
  CONTACT_STATUSES,
  DRIVER_STATUSES,
  ENQUIRY_STATUSES,
  formatIstDateTime,
  PARTNER_STATUSES,
  TN_DISTRICTS,
  VEHICLE_CATEGORY_OPTIONS,
} from "../utils/constants";
import { useAuth, useToast } from "../context/AuthContext";

const ALL_STATUS_OPTIONS = Array.from(
  new Set([
    ...ENQUIRY_STATUSES,
    ...PARTNER_STATUSES,
    ...DRIVER_STATUSES,
    ...CONTACT_STATUSES,
  ])
);

export default function ReportsExportPage() {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [category, setCategory] = useState("all");
  const [district, setDistrict] = useState("all");
  const [status, setStatus] = useState("all");
  const [vehicleCategory, setVehicleCategory] = useState("all");
  const [assignedStaff, setAssignedStaff] = useState("all");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);

  const [data, setData] = useState({ items: [], total: 0, totalPages: 1, pageSize: 25 });
  const [staffOptions, setStaffOptions] = useState([]);
  const [selectedKeys, setSelectedKeys] = useState([]);
  const [loading, setLoading] = useState(true);

  const buildQs = useCallback(() => {
    const qs = new URLSearchParams({
      page: String(page),
      pageSize: "25",
      category,
      district,
      status,
      vehicleCategory,
      assignedStaff,
    });
    if (fromDate) qs.set("from", fromDate);
    if (toDate) qs.set("to", toDate);
    if (search.trim()) qs.set("search", search.trim());
    return qs.toString();
  }, [page, category, district, status, vehicleCategory, assignedStaff, fromDate, toDate, search]);

  const loadReport = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminFetch(`/reports?${buildQs()}`);
      setData(res);
      setSelectedKeys([]);
    } catch (err) {
      showToast(err.message || "Failed to load report data.", "error");
    } finally {
      setLoading(false);
    }
  }, [buildQs, showToast]);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  useEffect(() => {
    adminFetch("/staff-options")
      .then((res) => setStaffOptions(res.staff || []))
      .catch(() => {});
  }, []);

  const rowKey = (r) => `${r.category_key}:${r.id}`;

  const handleExportFiltered = async () => {
    try {
      await downloadAdminCsv(`/reports/export?${buildQs()}`, "vtaxi-filtered-report.csv");
      showToast("Filtered records exported to CSV.");
    } catch (err) {
      showToast(err.message || "Export failed.", "error");
    }
  };

  const handleExportSelected = async () => {
    if (!selectedKeys.length) return;
    try {
      const qs = new URLSearchParams(buildQs());
      qs.set("selected", selectedKeys.join(","));
      await downloadAdminCsv(`/reports/export?${qs.toString()}`, "vtaxi-selected-report.csv");
      showToast(`Exported ${selectedKeys.length} selected record(s).`);
    } catch (err) {
      showToast(err.message || "Export failed.", "error");
    }
  };

  const handleExportAllAuthorized = async () => {
    try {
      await downloadAdminCsv("/reports/export", "vtaxi-all-authorized-records.csv");
      showToast("All authorized records exported to CSV.");
    } catch (err) {
      showToast(err.message || "Export failed.", "error");
    }
  };

  const districtList =
    user?.role === "branch_admin" && user.assigned_districts?.length
      ? user.assigned_districts
      : TN_DISTRICTS;

  return (
    <AdminLayout
      title="Reports & Data Export"
      subtitle="Filter across all submission categories, export CSV datasets, or print summaries"
      actions={
        <div className="flex flex-wrap items-center gap-2 print:hidden">
          {selectedKeys.length > 0 && (
            <button
              type="button"
              onClick={handleExportSelected}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-crimson-600 px-3 text-xs font-semibold text-white hover:bg-crimson-700"
            >
              <Download className="h-3.5 w-3.5" />
              Export Selected ({selectedKeys.length})
            </button>
          )}
          <button
            type="button"
            onClick={handleExportFiltered}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-navy-900 px-3 text-xs font-semibold text-white hover:bg-navy-800"
          >
            <Download className="h-3.5 w-3.5" />
            Export Filtered ({data.total})
          </button>
          <button
            type="button"
            onClick={handleExportAllAuthorized}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5" />
            Export All Authorized
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Printer className="h-3.5 w-3.5" />
            Print Report
          </button>
        </div>
      }
    >
      {/* Filters */}
      <div className="mb-4 rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-3 print:hidden">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
          <div className="relative lg:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search ref ID, name, mobile, details…"
              className={`${adminInputCls} pl-8`}
            />
          </div>

          <select
            value={category}
            onChange={(e) => {
              setCategory(e.target.value);
              setPage(1);
            }}
            className={adminSelectCls}
          >
            <option value="all">All Categories</option>
            <option value="enquiries">Customer Enquiries</option>
            <option value="partners">Fleet Partners</option>
            <option value="drivers">Driver Applications</option>
            <option value="contacts">Contact Submissions</option>
          </select>

          <select
            value={district}
            onChange={(e) => {
              setDistrict(e.target.value);
              setPage(1);
            }}
            className={adminSelectCls}
          >
            <option value="all">All Districts</option>
            {districtList.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>

          <select
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
            className={adminSelectCls}
          >
            <option value="all">All Statuses</option>
            {ALL_STATUS_OPTIONS.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>

          <select
            value={vehicleCategory}
            onChange={(e) => {
              setVehicleCategory(e.target.value);
              setPage(1);
            }}
            className={adminSelectCls}
          >
            <option value="all">All Vehicles</option>
            {VEHICLE_CATEGORY_OPTIONS.map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 text-xs">
          <select
            value={assignedStaff}
            onChange={(e) => {
              setAssignedStaff(e.target.value);
              setPage(1);
            }}
            className="h-8 rounded-lg border border-slate-200 bg-white px-2.5 text-xs"
          >
            <option value="all">All Staff</option>
            <option value="unassigned">Unassigned</option>
            {staffOptions.map((s) => (
              <option key={s.id} value={s.id}>
                {s.full_name}
              </option>
            ))}
          </select>

          <span className="text-slate-500">Custom Date Range:</span>
          <input
            type="date"
            value={fromDate}
            onChange={(e) => {
              setFromDate(e.target.value);
              setPage(1);
            }}
            className="h-8 rounded-lg border border-slate-200 px-2 text-xs"
          />
          <span className="text-slate-400">to</span>
          <input
            type="date"
            value={toDate}
            onChange={(e) => {
              setToDate(e.target.value);
              setPage(1);
            }}
            className="h-8 rounded-lg border border-slate-200 px-2 text-xs"
          />
        </div>
      </div>

      {loading ? (
        <TableSkeleton rows={8} cols={7} />
      ) : data.items.length === 0 ? (
        <EmptyState
          title="No matching records"
          description="Adjust your report filters to preview and export matching submissions."
        />
      ) : (
        <div className="rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500">
                <tr>
                  <th className="w-10 px-4 py-3 print:hidden">
                    <input
                      type="checkbox"
                      checked={
                        data.items.length > 0 &&
                        selectedKeys.length === data.items.length
                      }
                      onChange={() =>
                        setSelectedKeys(
                          selectedKeys.length === data.items.length
                            ? []
                            : data.items.map(rowKey)
                        )
                      }
                      className="rounded border-slate-300 text-crimson-600"
                    />
                  </th>
                  <th className="px-3 py-3">Ref ID</th>
                  <th className="px-3 py-3">Category</th>
                  <th className="px-3 py-3">Contact</th>
                  <th className="px-3 py-3">District</th>
                  <th className="px-3 py-3">Details</th>
                  <th className="px-3 py-3">Staff</th>
                  <th className="px-3 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Submitted (IST)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.items.map((r) => {
                  const key = rowKey(r);
                  return (
                    <tr key={key} className="hover:bg-slate-50/80 transition">
                      <td className="px-4 py-2.5 print:hidden">
                        <input
                          type="checkbox"
                          checked={selectedKeys.includes(key)}
                          onChange={() =>
                            setSelectedKeys((p) =>
                              p.includes(key)
                                ? p.filter((x) => x !== key)
                                : [...p, key]
                            )
                          }
                          className="rounded border-slate-300 text-crimson-600"
                        />
                      </td>
                      <td className="px-3 py-2.5 font-mono text-[11px] font-bold text-navy-900 whitespace-nowrap">
                        {r.reference_code}
                      </td>
                      <td className="px-3 py-2.5 text-slate-700 whitespace-nowrap">
                        {r.category_label}
                      </td>
                      <td className="px-3 py-2.5">
                        <p className="font-semibold text-navy-900">{r.name}</p>
                        <p className="text-[11px] text-slate-500">{r.mobile}</p>
                      </td>
                      <td className="px-3 py-2.5 text-slate-700 whitespace-nowrap">
                        {r.district || "—"}
                      </td>
                      <td className="px-3 py-2.5 text-slate-600 max-w-xs truncate">
                        {r.details}
                      </td>
                      <td className="px-3 py-2.5 text-slate-600 whitespace-nowrap">
                        {r.assigned_staff_name || "Unassigned"}
                      </td>
                      <td className="px-3 py-2.5">
                        <StatusBadge status={r.status} />
                      </td>
                      <td className="px-4 py-2.5 text-right text-[11px] text-slate-500 whitespace-nowrap">
                        {formatIstDateTime(r.created_at)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="print:hidden">
            <Pagination
              page={data.page}
              totalPages={data.totalPages}
              total={data.total}
              pageSize={data.pageSize}
              onPageChange={setPage}
            />
          </div>
        </div>
      )}
    </AdminLayout>
  );
}
