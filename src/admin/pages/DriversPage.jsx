import React, { useCallback, useEffect, useState } from "react";
import { Archive, ArrowUpDown, Download, Eye, Search } from "lucide-react";
import AdminLayout from "../components/AdminLayout";
import RecordDetailDrawer from "../components/RecordDetailDrawer";
import {
  adminInputCls,
  adminSelectCls,
  EmptyState,
  Pagination,
  QuickContactLinks,
  StatusBadge,
  TableSkeleton,
} from "../components/UI";
import { adminFetch, downloadAdminCsv } from "../utils/api";
import {
  DRIVER_STATUSES,
  formatIstDateTime,
  TN_DISTRICTS,
  VEHICLE_CATEGORY_OPTIONS,
} from "../utils/constants";
import { useAuth, useToast } from "../context/AuthContext";

function FieldRow({ label, value }) {
  return (
    <div className="rounded-lg border border-slate-100 bg-slate-50/70 px-3 py-2">
      <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
        {label}
      </p>
      <p className="mt-0.5 text-xs font-medium text-slate-800 break-words">
        {value || "—"}
      </p>
    </div>
  );
}

export default function DriversPage() {
  const { user } = useAuth();
  const { showToast } = useToast();

  const initialQuery =
    typeof window !== "undefined" ? new URLSearchParams(window.location.search) : null;

  const [search, setSearch] = useState("");
  const [district, setDistrict] = useState("all");
  const [status, setStatus] = useState(initialQuery?.get("status") || "all");
  const [vehicleCategory, setVehicleCategory] = useState("all");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [archived, setArchived] = useState(false);
  const [sortBy, setSortBy] = useState("created_at");
  const [sortDir, setSortDir] = useState("desc");
  const [page, setPage] = useState(1);

  const [data, setData] = useState({ items: [], total: 0, totalPages: 1, pageSize: 20 });
  const [staffOptions, setStaffOptions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedIds, setSelectedIds] = useState([]);
  const [bulkStatus, setBulkStatus] = useState("");
  const [openId, setOpenId] = useState(() => {
    const q = initialQuery?.get("open");
    return q ? Number(q) : null;
  });

  const buildQueryString = useCallback(() => {
    const qs = new URLSearchParams({
      page: String(page),
      pageSize: "20",
      sortBy,
      sortDir,
      archived: archived ? "true" : "false",
    });
    if (search.trim()) qs.set("search", search.trim());
    if (district !== "all") qs.set("district", district);
    if (status !== "all") qs.set("status", status);
    if (vehicleCategory !== "all") qs.set("vehicleCategory", vehicleCategory);
    if (fromDate) qs.set("from", fromDate);
    if (toDate) qs.set("to", toDate);
    return qs.toString();
  }, [page, sortBy, sortDir, archived, search, district, status, vehicleCategory, fromDate, toDate]);

  const loadDrivers = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminFetch(`/drivers?${buildQueryString()}`);
      setData(res);
      setSelectedIds([]);
    } catch (err) {
      showToast(err.message || "Failed to load driver applications.", "error");
    } finally {
      setLoading(false);
    }
  }, [buildQueryString, showToast]);

  useEffect(() => {
    loadDrivers();
  }, [loadDrivers]);

  useEffect(() => {
    adminFetch("/staff-options")
      .then((res) => setStaffOptions(res.staff || []))
      .catch(() => {});
  }, []);

  const toggleSort = (col) => {
    if (sortBy === col) setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    else {
      setSortBy(col);
      setSortDir("asc");
    }
  };

  const handleBulkStatus = async () => {
    if (!bulkStatus || !selectedIds.length) return;
    try {
      const res = await adminFetch("/drivers/bulk-status", {
        method: "POST",
        body: { ids: selectedIds, status: bulkStatus },
      });
      showToast(`Updated ${res.updatedCount} driver application(s).`);
      setBulkStatus("");
      loadDrivers();
    } catch (err) {
      showToast(err.message || "Bulk update failed.", "error");
    }
  };

  const handleExport = async () => {
    try {
      const qs = new URLSearchParams(buildQueryString());
      if (selectedIds.length) qs.set("ids", selectedIds.join(","));
      await downloadAdminCsv(`/drivers/export?${qs.toString()}`, "vtaxi-drivers.csv");
      showToast("Driver applications exported to CSV.");
    } catch (err) {
      showToast(err.message || "Export failed.", "error");
    }
  };

  const districtFilterList =
    user?.role === "branch_admin" && user.assigned_districts?.length
      ? user.assigned_districts
      : TN_DISTRICTS;

  return (
    <AdminLayout
      title="Driver Applications"
      subtitle="Review chauffeur applications, driving licences, interviews, and onboarding"
      actions={
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition"
          >
            <Download className="h-3.5 w-3.5" />
            {selectedIds.length ? `Export Selected (${selectedIds.length})` : "Export CSV"}
          </button>

          <button
            type="button"
            onClick={() => {
              setArchived((a) => !a);
              setPage(1);
            }}
            className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition ${
              archived
                ? "border-amber-300 bg-amber-50 text-amber-800"
                : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
            }`}
          >
            <Archive className="h-3.5 w-3.5" />
            {archived ? "Viewing Archived" : "Show Archived"}
          </button>
        </div>
      }
    >
      {/* Filters */}
      <div className="mb-4 rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
          <div className="relative lg:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search ID, driver name, mobile, licence…"
              className={`${adminInputCls} pl-8`}
            />
          </div>

          <select
            value={district}
            onChange={(e) => {
              setDistrict(e.target.value);
              setPage(1);
            }}
            className={adminSelectCls}
          >
            <option value="all">All Districts</option>
            {districtFilterList.map((d) => (
              <option key={d} value={d}>
                {d}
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
            <option value="all">All Preferred Vehicles</option>
            {VEHICLE_CATEGORY_OPTIONS.map((v) => (
              <option key={v} value={v}>
                {v}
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
            {DRIVER_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-slate-500">Applied between:</span>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => {
                setFromDate(e.target.value);
                setPage(1);
              }}
              className="h-8 rounded-lg border border-slate-200 px-2 text-xs"
            />
            <span className="text-slate-400">and</span>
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

          {selectedIds.length > 0 && user?.role !== "staff" && (
            <div className="flex items-center gap-2 rounded-lg bg-slate-100 px-3 py-1.5">
              <span className="text-xs font-semibold text-navy-900">
                {selectedIds.length} selected
              </span>
              <select
                value={bulkStatus}
                onChange={(e) => setBulkStatus(e.target.value)}
                className="h-7 rounded border border-slate-300 bg-white px-2 text-xs"
              >
                <option value="">Change status to…</option>
                {DRIVER_STATUSES.filter((s) => s !== "Rejected").map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={!bulkStatus}
                onClick={handleBulkStatus}
                className="h-7 rounded bg-navy-900 px-2.5 text-xs font-semibold text-white disabled:opacity-40"
              >
                Apply
              </button>
            </div>
          )}
        </div>
      </div>

      {loading ? (
        <TableSkeleton rows={7} cols={7} />
      ) : data.items.length === 0 ? (
        <EmptyState
          title="No driver applications found"
          description="Applications submitted from /driver will appear here automatically."
        />
      ) : (
        <div className="rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500">
                <tr>
                  <th className="w-10 px-4 py-3">
                    <input
                      type="checkbox"
                      checked={
                        data.items.length > 0 &&
                        selectedIds.length === data.items.length
                      }
                      onChange={() =>
                        setSelectedIds(
                          selectedIds.length === data.items.length
                            ? []
                            : data.items.map((r) => r.id)
                        )
                      }
                      className="rounded border-slate-300 text-crimson-600"
                    />
                  </th>
                  <th className="px-3 py-3">App ID</th>
                  <th className="px-3 py-3">
                    <button
                      type="button"
                      onClick={() => toggleSort("full_name")}
                      className="inline-flex items-center gap-1 hover:text-navy-900"
                    >
                      Driver <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
                  <th className="px-3 py-3">Licence & Exp</th>
                  <th className="px-3 py-3">District</th>
                  <th className="px-3 py-3">Assigned</th>
                  <th className="px-3 py-3">Status</th>
                  <th className="px-3 py-3">Applied At</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.items.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50/80 transition">
                    <td className="px-4 py-3">
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(row.id)}
                        onChange={() =>
                          setSelectedIds((p) =>
                            p.includes(row.id)
                              ? p.filter((x) => x !== row.id)
                              : [...p, row.id]
                          )
                        }
                        className="rounded border-slate-300 text-crimson-600"
                      />
                    </td>
                    <td className="px-3 py-3 font-mono text-[11px] font-bold text-navy-900 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => setOpenId(row.id)}
                        className="hover:text-crimson-600 hover:underline"
                      >
                        {row.application_code}
                      </button>
                    </td>
                    <td className="px-3 py-3">
                      <p className="font-semibold text-navy-900">{row.full_name}</p>
                      <p className="text-[11px] text-slate-500">
                        {row.mobile}
                        {row.email ? ` · ${row.email}` : ""}
                      </p>
                    </td>
                    <td className="px-3 py-3">
                      <p className="font-mono text-[11px] font-medium text-slate-800">
                        {row.licence_number || "Not provided"}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {row.driving_experience || "Exp N/A"}
                      </p>
                    </td>
                    <td className="px-3 py-3 text-slate-700 whitespace-nowrap">
                      {row.district}
                    </td>
                    <td className="px-3 py-3 text-slate-600 whitespace-nowrap">
                      {row.assigned_staff_name || (
                        <span className="text-slate-400">Unassigned</span>
                      )}
                    </td>
                    <td className="px-3 py-3">
                      <StatusBadge status={row.status} />
                    </td>
                    <td className="px-3 py-3 text-[11px] text-slate-500 whitespace-nowrap">
                      {formatIstDateTime(row.created_at)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1.5">
                        <QuickContactLinks
                          compact
                          mobile={row.mobile}
                          email={row.email}
                          waMessage={`Hello ${row.full_name}, regarding your V TAXI Chauffeur application (${row.application_code}).`}
                        />
                        <button
                          type="button"
                          onClick={() => setOpenId(row.id)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-navy-900 hover:border-crimson-500 hover:text-crimson-600 transition"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          View
                        </button>
                      </div>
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

      <RecordDetailDrawer
        open={Boolean(openId)}
        endpointBase="drivers"
        followUpCategory="Driver Application"
        recordId={openId}
        title="Driver Application"
        codeField="application_code"
        nameField="full_name"
        statuses={DRIVER_STATUSES}
        staffOptions={staffOptions}
        onClose={() => setOpenId(null)}
        onUpdated={loadDrivers}
        buildEditState={(r) => ({
          full_name: r.full_name || "",
          mobile: r.mobile || "",
          email: r.email || "",
          district: r.district || "Chennai",
          address: r.address || "",
          driving_experience: r.driving_experience || "",
          licence_number: r.licence_number || "",
          preferred_vehicle_category: r.preferred_vehicle_category || "",
          availability: r.availability || "",
          interview_date: r.interview_date || "",
          status: r.status || "New Application",
          verification_remarks: r.verification_remarks || "",
          approval_rejection_reason: r.approval_rejection_reason || "",
          internal_remarks: r.internal_remarks || "",
        })}
        renderViewFields={(r) => (
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <FieldRow label="Full Name" value={r.full_name} />
              <FieldRow label="Mobile Number" value={r.mobile} />
              <FieldRow label="Email Address" value={r.email} />
              <FieldRow label="District" value={r.district} />
              <FieldRow label="Driving Licence" value={r.licence_number} />
              <FieldRow label="Driving Experience" value={r.driving_experience} />
              <FieldRow
                label="Preferred Vehicle Category"
                value={r.preferred_vehicle_category}
              />
              <FieldRow label="Availability" value={r.availability} />
              <FieldRow label="Interview Date" value={r.interview_date} />
              <FieldRow
                label="Consent Status"
                value={r.consent ? "Yes (Consented)" : "No"}
              />
            </div>
            <FieldRow label="Address" value={r.address} />
            <FieldRow label="Verification Remarks" value={r.verification_remarks} />
            {r.approval_rejection_reason && (
              <FieldRow
                label="Approval / Rejection Reason"
                value={r.approval_rejection_reason}
              />
            )}
            <FieldRow label="Internal Remarks" value={r.internal_remarks} />
          </div>
        )}
        renderEditFields={(form, setForm) => (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                Full Name *
              </label>
              <input
                required
                value={form.full_name}
                onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                className={adminInputCls}
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                Mobile *
              </label>
              <input
                required
                value={form.mobile}
                onChange={(e) => setForm({ ...form, mobile: e.target.value })}
                className={adminInputCls}
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                Email
              </label>
              <input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className={adminInputCls}
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                District *
              </label>
              <select
                value={form.district}
                onChange={(e) => setForm({ ...form, district: e.target.value })}
                className={adminSelectCls}
              >
                {TN_DISTRICTS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                Driving Licence Number
              </label>
              <input
                value={form.licence_number}
                onChange={(e) =>
                  setForm({ ...form, licence_number: e.target.value.toUpperCase() })
                }
                className={adminInputCls}
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                Driving Experience
              </label>
              <select
                value={form.driving_experience}
                onChange={(e) =>
                  setForm({ ...form, driving_experience: e.target.value })
                }
                className={adminSelectCls}
              >
                <option value="">Select</option>
                <option value="Less than 1 year">Less than 1 year</option>
                <option value="1–3 years">1–3 years</option>
                <option value="3–5 years">3–5 years</option>
                <option value="5+ years">5+ years</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                Preferred Vehicle Category
              </label>
              <select
                value={form.preferred_vehicle_category}
                onChange={(e) =>
                  setForm({ ...form, preferred_vehicle_category: e.target.value })
                }
                className={adminSelectCls}
              >
                <option value="">Select</option>
                {VEHICLE_CATEGORY_OPTIONS.map((v) => (
                  <option key={v} value={v}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                Availability
              </label>
              <input
                value={form.availability}
                onChange={(e) => setForm({ ...form, availability: e.target.value })}
                placeholder="Full-time / Immediate / Weekends"
                className={adminInputCls}
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                Interview Date
              </label>
              <input
                type="date"
                value={form.interview_date}
                onChange={(e) => setForm({ ...form, interview_date: e.target.value })}
                className={adminInputCls}
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                Verification Status
              </label>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
                className={adminSelectCls}
              >
                {DRIVER_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                Address
              </label>
              <input
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                className={adminInputCls}
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                Verification Remarks
              </label>
              <textarea
                rows={2}
                value={form.verification_remarks}
                onChange={(e) =>
                  setForm({ ...form, verification_remarks: e.target.value })
                }
                className="w-full rounded-lg border border-slate-200 p-2.5 text-xs focus:border-crimson-500 focus:outline-none"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                Approval / Rejection Reason{" "}
                {form.status === "Rejected" && <span className="text-red-600">*</span>}
              </label>
              <input
                required={form.status === "Rejected"}
                value={form.approval_rejection_reason}
                onChange={(e) =>
                  setForm({ ...form, approval_rejection_reason: e.target.value })
                }
                className={adminInputCls}
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                Internal Remarks
              </label>
              <textarea
                rows={2}
                value={form.internal_remarks}
                onChange={(e) => setForm({ ...form, internal_remarks: e.target.value })}
                className="w-full rounded-lg border border-slate-200 p-2.5 text-xs focus:border-crimson-500 focus:outline-none"
              />
            </div>
          </div>
        )}
      />
    </AdminLayout>
  );
}
