import React, { useCallback, useEffect, useState } from "react";
import { Archive, ArrowUpDown, Car, CheckCircle2, Download, Eye, Search, ShieldCheck } from "lucide-react";
import AdminLayout from "../components/AdminLayout";
import RecordDetailDrawer from "../components/RecordDetailDrawer";
import {
  adminInputCls,
  adminSelectCls,
  EmptyState,
  Pagination,
  QuickContactLinks,
  StatCard,
  StatusBadge,
  TableSkeleton,
} from "../components/UI";
import { adminFetch, downloadAdminCsv } from "../utils/api";
import {
  formatIstDateTime,
  PARTNER_STATUSES,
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
        {value ?? "—"}
      </p>
    </div>
  );
}

export default function PartnersPage() {
  const { user } = useAuth();
  const { showToast } = useToast();

  const initialQuery =
    typeof window !== "undefined" ? new URLSearchParams(window.location.search) : null;

  const [search, setSearch] = useState("");
  const [district, setDistrict] = useState("all");
  const [status, setStatus] = useState(initialQuery?.get("status") || "all");
  const [vehicleCategory, setVehicleCategory] = useState("all");
  const [fleetSize, setFleetSize] = useState("all");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [archived, setArchived] = useState(false);
  const [sortBy, setSortBy] = useState("created_at");
  const [sortDir, setSortDir] = useState("desc");
  const [page, setPage] = useState(1);

  const [data, setData] = useState({
    items: [],
    total: 0,
    totalPages: 1,
    pageSize: 20,
    partnerTotals: { totalDeclared: 0, totalVerified: 0, totalOnboarded: 0 },
  });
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
    if (fleetSize !== "all") qs.set("fleetSize", fleetSize);
    if (fromDate) qs.set("from", fromDate);
    if (toDate) qs.set("to", toDate);
    return qs.toString();
  }, [page, sortBy, sortDir, archived, search, district, status, vehicleCategory, fleetSize, fromDate, toDate]);

  const loadPartners = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminFetch(`/partners?${buildQueryString()}`);
      setData(res);
      setSelectedIds([]);
    } catch (err) {
      showToast(err.message || "Failed to load partner applications.", "error");
    } finally {
      setLoading(false);
    }
  }, [buildQueryString, showToast]);

  useEffect(() => {
    loadPartners();
  }, [loadPartners]);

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
      const res = await adminFetch("/partners/bulk-status", {
        method: "POST",
        body: { ids: selectedIds, status: bulkStatus },
      });
      showToast(`Updated ${res.updatedCount} partner application(s).`);
      setBulkStatus("");
      loadPartners();
    } catch (err) {
      showToast(err.message || "Bulk update failed.", "error");
    }
  };

  const handleExport = async () => {
    try {
      const qs = new URLSearchParams(buildQueryString());
      if (selectedIds.length) qs.set("ids", selectedIds.join(","));
      await downloadAdminCsv(`/partners/export?${qs.toString()}`, "vtaxi-partners.csv");
      showToast("Partner applications exported to CSV.");
    } catch (err) {
      showToast(err.message || "Export failed.", "error");
    }
  };

  const districtFilterList =
    user?.role === "branch_admin" && user.assigned_districts?.length
      ? user.assigned_districts
      : TN_DISTRICTS;

  const totals = data.partnerTotals || {
    totalDeclared: 0,
    totalVerified: 0,
    totalOnboarded: 0,
  };

  return (
    <AdminLayout
      title="Fleet Partner Applications"
      subtitle="Verify fleet owners, vehicle counts, and onboarding status across Tamil Nadu"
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
      {/* Fleet Vehicle Totals (Declared vs Verified vs Onboarded) */}
      <div className="mb-4 grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard
          label="Declared Fleet Vehicles"
          value={totals.totalDeclared}
          sublabel="Total cabs declared by applicants"
          icon={Car}
          tone="navy"
        />
        <StatCard
          label="Verified Vehicles"
          value={totals.totalVerified}
          sublabel="Checked during document verification"
          icon={ShieldCheck}
          tone="amber"
        />
        <StatCard
          label="Onboarded Fleet Vehicles"
          value={totals.totalOnboarded}
          sublabel="Approved & onboarded onto V TAXI"
          icon={CheckCircle2}
          tone="emerald"
        />
      </div>

      {/* Filters */}
      <div className="mb-4 rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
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
              placeholder="Search ID, applicant, mobile, email…"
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
            <option value="all">All Vehicle Categories</option>
            {VEHICLE_CATEGORY_OPTIONS.map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </select>

          <select
            value={fleetSize}
            onChange={(e) => {
              setFleetSize(e.target.value);
              setPage(1);
            }}
            className={adminSelectCls}
          >
            <option value="all">Any Fleet Size</option>
            <option value="1">1 Cab</option>
            <option value="2-5">2–5 Cabs</option>
            <option value="6+">6+ Cabs</option>
            <option value="0">Not Specified</option>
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
            {PARTNER_STATUSES.map((s) => (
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
                {PARTNER_STATUSES.filter((s) => s !== "Rejected").map((s) => (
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

      {/* Table */}
      {loading ? (
        <TableSkeleton rows={7} cols={7} />
      ) : data.items.length === 0 ? (
        <EmptyState
          title="No fleet partner applications found"
          description="Applications submitted from /partner will appear here automatically."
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
                      onClick={() => toggleSort("applicant_name")}
                      className="inline-flex items-center gap-1 hover:text-navy-900"
                    >
                      Applicant <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
                  <th className="px-3 py-3">District</th>
                  <th className="px-3 py-3">
                    <button
                      type="button"
                      onClick={() => toggleSort("cabs_declared")}
                      className="inline-flex items-center gap-1 hover:text-navy-900"
                    >
                      Fleet (Decl / Ver / Onb) <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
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
                      <p className="font-semibold text-navy-900">
                        {row.applicant_name}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {row.mobile} · {row.email}
                      </p>
                    </td>
                    <td className="px-3 py-3 text-slate-700 whitespace-nowrap">
                      {row.district}
                    </td>
                    <td className="px-3 py-3">
                      <p className="font-semibold text-navy-900 tabular-nums">
                        {row.cabs_declared} / {row.cabs_verified} / {row.cabs_onboarded}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {row.vehicle_category || "Unspecified"}
                      </p>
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
                          waMessage={`Hello ${row.applicant_name}, regarding your V TAXI Fleet Partner application (${row.application_code}).`}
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
        endpointBase="partners"
        followUpCategory="Fleet Partner"
        recordId={openId}
        title="Partner Application"
        codeField="application_code"
        nameField="applicant_name"
        statuses={PARTNER_STATUSES}
        staffOptions={staffOptions}
        onClose={() => setOpenId(null)}
        onUpdated={loadPartners}
        buildEditState={(r) => ({
          applicant_name: r.applicant_name || "",
          mobile: r.mobile || "",
          email: r.email || "",
          district: r.district || "Chennai",
          cabs_declared: r.cabs_declared ?? 0,
          cabs_verified: r.cabs_verified ?? 0,
          cabs_onboarded: r.cabs_onboarded ?? 0,
          vehicle_category: r.vehicle_category || "",
          status: r.status || "New Application",
          verification_notes: r.verification_notes || "",
          rejection_reason: r.rejection_reason || "",
          internal_remarks: r.internal_remarks || "",
        })}
        renderViewFields={(r) => (
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <FieldRow label="Applicant Name" value={r.applicant_name} />
              <FieldRow label="Mobile Number" value={r.mobile} />
              <FieldRow label="Email Address" value={r.email} />
              <FieldRow label="District" value={r.district} />
              <FieldRow label="Cabs Declared" value={r.cabs_declared} />
              <FieldRow label="Cabs Verified" value={r.cabs_verified} />
              <FieldRow label="Cabs Onboarded" value={r.cabs_onboarded} />
              <FieldRow label="Vehicle Category" value={r.vehicle_category} />
              <FieldRow
                label="Consent Status"
                value={r.consent ? "Yes (Consented)" : "No"}
              />
              <FieldRow
                label="Assigned Staff"
                value={r.assigned_staff_name || "Unassigned"}
              />
            </div>
            <FieldRow label="Verification Results / Notes" value={r.verification_notes} />
            {r.rejection_reason && (
              <FieldRow label="Rejection Reason" value={r.rejection_reason} />
            )}
            <FieldRow label="Internal Remarks" value={r.internal_remarks} />
          </div>
        )}
        renderEditFields={(form, setForm) => (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                Applicant Name *
              </label>
              <input
                required
                value={form.applicant_name}
                onChange={(e) => setForm({ ...form, applicant_name: e.target.value })}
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
                Email *
              </label>
              <input
                required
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
                Cabs Declared
              </label>
              <input
                type="number"
                min={0}
                value={form.cabs_declared}
                onChange={(e) =>
                  setForm({ ...form, cabs_declared: Number(e.target.value) || 0 })
                }
                className={adminInputCls}
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                Cabs Verified
              </label>
              <input
                type="number"
                min={0}
                value={form.cabs_verified}
                onChange={(e) =>
                  setForm({ ...form, cabs_verified: Number(e.target.value) || 0 })
                }
                className={adminInputCls}
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                Cabs Onboarded
              </label>
              <input
                type="number"
                min={0}
                value={form.cabs_onboarded}
                onChange={(e) =>
                  setForm({ ...form, cabs_onboarded: Number(e.target.value) || 0 })
                }
                className={adminInputCls}
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                Vehicle Category
              </label>
              <select
                value={form.vehicle_category}
                onChange={(e) => setForm({ ...form, vehicle_category: e.target.value })}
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
            <div className="sm:col-span-2">
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                Verification Status
              </label>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
                className={adminSelectCls}
              >
                {PARTNER_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                Vehicle & Document Verification Notes
              </label>
              <textarea
                rows={2}
                value={form.verification_notes}
                onChange={(e) => setForm({ ...form, verification_notes: e.target.value })}
                placeholder="RC, insurance, FC, permit verification findings…"
                className="w-full rounded-lg border border-slate-200 p-2.5 text-xs focus:border-crimson-500 focus:outline-none"
              />
            </div>
            {form.status === "Rejected" && (
              <div className="sm:col-span-2">
                <label className="mb-1 block text-[11px] font-semibold text-red-700">
                  Rejection Reason *
                </label>
                <input
                  required
                  value={form.rejection_reason}
                  onChange={(e) => setForm({ ...form, rejection_reason: e.target.value })}
                  placeholder="Required when rejecting an application"
                  className={adminInputCls}
                />
              </div>
            )}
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
