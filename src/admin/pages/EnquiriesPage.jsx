import React, { useCallback, useEffect, useState } from "react";
import {
  Archive,
  ArrowUpDown,
  Download,
  Eye,
  Plus,
  Search,
  X,
} from "lucide-react";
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
  ENQUIRY_STATUSES,
  formatIstDate,
  formatIstDateTime,
  TN_DISTRICTS,
  VEHICLE_CATEGORY_OPTIONS,
} from "../utils/constants";
import { useAuth, useToast } from "../context/AuthContext";

const SERVICE_OPTIONS = [
  "One Way",
  "Round Trip",
  "Local",
  "Airport Transfer",
  "Railway Station Transfer",
  "Family Travel",
  "Business Travel",
  "Pilgrimage & Temple Travel",
  "Tour Package",
];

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

export default function EnquiriesPage() {
  const { user } = useAuth();
  const { showToast } = useToast();

  const initialQuery =
    typeof window !== "undefined" ? new URLSearchParams(window.location.search) : null;

  const [search, setSearch] = useState("");
  const [district, setDistrict] = useState("all");
  const [status, setStatus] = useState(initialQuery?.get("status") || "all");
  const [vehicleCategory, setVehicleCategory] = useState("all");
  const [assignedStaff, setAssignedStaff] = useState("all");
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

  // Manual creation modal
  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createForm, setCreateForm] = useState({
    customer_name: "",
    mobile: "",
    email: "",
    district: user?.assigned_districts?.[0] || "Chennai",
    pickup_location: user?.assigned_districts?.[0] || "Chennai",
    drop_location: "Madurai",
    travel_date: "",
    travel_time: "",
    service_type: "One Way",
    vehicle_category: "7-Seater SUV",
    passengers: "3-4 Passengers",
    message: "",
    enquiry_source: "Phone Helpline",
    status: "New",
    assigned_staff_id: "",
    internal_remarks: "",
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
    if (assignedStaff !== "all") qs.set("assignedStaff", assignedStaff);
    if (fromDate) qs.set("from", fromDate);
    if (toDate) qs.set("to", toDate);
    return qs.toString();
  }, [page, sortBy, sortDir, archived, search, district, status, vehicleCategory, assignedStaff, fromDate, toDate]);

  const loadEnquiries = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminFetch(`/enquiries?${buildQueryString()}`);
      setData(res);
      setSelectedIds([]);
    } catch (err) {
      showToast(err.message || "Failed to load enquiries.", "error");
    } finally {
      setLoading(false);
    }
  }, [buildQueryString, showToast]);

  useEffect(() => {
    loadEnquiries();
  }, [loadEnquiries]);

  useEffect(() => {
    adminFetch("/staff-options")
      .then((res) => setStaffOptions(res.staff || []))
      .catch(() => {});
  }, []);

  const toggleSort = (col) => {
    if (sortBy === col) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortBy(col);
      setSortDir("asc");
    }
  };

  const toggleSelectAll = () => {
    if (selectedIds.length === data.items.length) setSelectedIds([]);
    else setSelectedIds(data.items.map((r) => r.id));
  };

  const toggleSelect = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleBulkStatus = async () => {
    if (!bulkStatus || !selectedIds.length) return;
    try {
      const res = await adminFetch("/enquiries/bulk-status", {
        method: "POST",
        body: { ids: selectedIds, status: bulkStatus },
      });
      showToast(`Updated ${res.updatedCount} enquiry record(s).`);
      setBulkStatus("");
      loadEnquiries();
    } catch (err) {
      showToast(err.message || "Bulk update failed.", "error");
    }
  };

  const handleExport = async () => {
    try {
      const qs = new URLSearchParams(buildQueryString());
      if (selectedIds.length) qs.set("ids", selectedIds.join(","));
      await downloadAdminCsv(`/enquiries/export?${qs.toString()}`, "vtaxi-enquiries.csv");
      showToast("Enquiries exported to CSV.");
    } catch (err) {
      showToast(err.message || "Export failed.", "error");
    }
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    setCreating(true);
    try {
      await adminFetch("/enquiries", { method: "POST", body: createForm });
      showToast("Customer enquiry created.");
      setCreateOpen(false);
      setCreateForm((prev) => ({
        ...prev,
        customer_name: "",
        mobile: "",
        email: "",
        message: "",
        internal_remarks: "",
      }));
      loadEnquiries();
    } catch (err) {
      showToast(err.message || "Could not create enquiry.", "error");
    } finally {
      setCreating(false);
    }
  };

  const districtFilterList =
    user?.role === "branch_admin" && user.assigned_districts?.length
      ? user.assigned_districts
      : TN_DISTRICTS;

  return (
    <AdminLayout
      title="Customer Enquiries"
      subtitle="Manage website travel enquiries, quotes, staff assignments, and follow-ups"
      actions={
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-crimson-600 px-3.5 text-xs font-semibold text-white hover:bg-crimson-700 transition"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Enquiry
            </button>
            <button
              type="button"
              onClick={handleExport}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition"
            >
              <Download className="h-3.5 w-3.5" />
              {selectedIds.length ? `Export Selected (${selectedIds.length})` : "Export CSV"}
            </button>
          </div>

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
              placeholder="Search ID, name, mobile, route…"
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
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
            className={adminSelectCls}
          >
            <option value="all">All Statuses</option>
            {ENQUIRY_STATUSES.map((s) => (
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

          <select
            value={assignedStaff}
            onChange={(e) => {
              setAssignedStaff(e.target.value);
              setPage(1);
            }}
            className={adminSelectCls}
          >
            <option value="all">All Staff</option>
            <option value="unassigned">Unassigned</option>
            {staffOptions.map((s) => (
              <option key={s.id} value={s.id}>
                {s.full_name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-slate-500">Submitted between:</span>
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
            {(search ||
              district !== "all" ||
              status !== "all" ||
              vehicleCategory !== "all" ||
              assignedStaff !== "all" ||
              fromDate ||
              toDate) && (
              <button
                type="button"
                onClick={() => {
                  setSearch("");
                  setDistrict("all");
                  setStatus("all");
                  setVehicleCategory("all");
                  setAssignedStaff("all");
                  setFromDate("");
                  setToDate("");
                  setPage(1);
                }}
                className="text-xs font-semibold text-crimson-600 hover:underline ml-1"
              >
                Reset filters
              </button>
            )}
          </div>

          {/* Bulk action bar */}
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
                {ENQUIRY_STATUSES.map((s) => (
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
          title="No customer enquiries found"
          description="No enquiries match your active filters."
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
                      onChange={toggleSelectAll}
                      className="rounded border-slate-300 text-crimson-600"
                    />
                  </th>
                  <th className="px-3 py-3">
                    <button
                      type="button"
                      onClick={() => toggleSort("enquiry_code")}
                      className="inline-flex items-center gap-1 hover:text-navy-900"
                    >
                      Enquiry ID <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
                  <th className="px-3 py-3">
                    <button
                      type="button"
                      onClick={() => toggleSort("customer_name")}
                      className="inline-flex items-center gap-1 hover:text-navy-900"
                    >
                      Customer <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
                  <th className="px-3 py-3">Route & Trip</th>
                  <th className="px-3 py-3">
                    <button
                      type="button"
                      onClick={() => toggleSort("district")}
                      className="inline-flex items-center gap-1 hover:text-navy-900"
                    >
                      District <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
                  <th className="px-3 py-3">Assigned</th>
                  <th className="px-3 py-3">
                    <button
                      type="button"
                      onClick={() => toggleSort("status")}
                      className="inline-flex items-center gap-1 hover:text-navy-900"
                    >
                      Status <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
                  <th className="px-3 py-3">
                    <button
                      type="button"
                      onClick={() => toggleSort("created_at")}
                      className="inline-flex items-center gap-1 hover:text-navy-900"
                    >
                      Submitted <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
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
                        onChange={() => toggleSelect(row.id)}
                        className="rounded border-slate-300 text-crimson-600"
                      />
                    </td>
                    <td className="px-3 py-3 font-mono text-[11px] font-bold text-navy-900 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => setOpenId(row.id)}
                        className="hover:text-crimson-600 hover:underline"
                      >
                        {row.enquiry_code}
                      </button>
                    </td>
                    <td className="px-3 py-3">
                      <p className="font-semibold text-navy-900">
                        {row.customer_name}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {row.mobile}
                        {row.email ? ` · ${row.email}` : ""}
                      </p>
                    </td>
                    <td className="px-3 py-3">
                      <p className="font-medium text-slate-800">
                        {row.pickup_location} → {row.drop_location}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {row.vehicle_category || "Any"} · {row.service_type || "—"}
                        {row.travel_date ? ` · ${formatIstDate(row.travel_date)}` : ""}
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
                          waMessage={`Hello ${row.customer_name}, regarding your V TAXI enquiry (${row.enquiry_code}) from ${row.pickup_location} to ${row.drop_location}.`}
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

      {/* Detail / Edit Drawer */}
      <RecordDetailDrawer
        open={Boolean(openId)}
        endpointBase="enquiries"
        followUpCategory="Customer Enquiry"
        recordId={openId}
        title="Customer Enquiry"
        codeField="enquiry_code"
        nameField="customer_name"
        statuses={ENQUIRY_STATUSES}
        staffOptions={staffOptions}
        onClose={() => setOpenId(null)}
        onUpdated={loadEnquiries}
        buildEditState={(r) => ({
          customer_name: r.customer_name || "",
          mobile: r.mobile || "",
          email: r.email || "",
          district: r.district || "Chennai",
          pickup_location: r.pickup_location || "",
          drop_location: r.drop_location || "",
          travel_date: r.travel_date || "",
          travel_time: r.travel_time || "",
          service_type: r.service_type || "",
          vehicle_category: r.vehicle_category || "",
          passengers: r.passengers || "",
          message: r.message || "",
          status: r.status || "New",
          internal_remarks: r.internal_remarks || "",
        })}
        renderViewFields={(r) => (
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <FieldRow label="Customer Name" value={r.customer_name} />
              <FieldRow label="Mobile Number" value={r.mobile} />
              <FieldRow label="Email Address" value={r.email} />
              <FieldRow label="District" value={r.district} />
              <FieldRow label="Pickup Location" value={r.pickup_location} />
              <FieldRow label="Drop Location" value={r.drop_location} />
              <FieldRow label="Travel Date" value={r.travel_date} />
              <FieldRow label="Travel Time" value={r.travel_time} />
              <FieldRow label="Service Type" value={r.service_type} />
              <FieldRow label="Vehicle Category" value={r.vehicle_category} />
              <FieldRow label="Passengers" value={r.passengers} />
              <FieldRow label="Enquiry Source" value={r.enquiry_source} />
              <FieldRow
                label="Customer Consent"
                value={r.consent ? "Yes (Consented)" : "No"}
              />
              <FieldRow
                label="Assigned Staff"
                value={r.assigned_staff_name || "Unassigned"}
              />
            </div>
            <FieldRow label="Customer Message" value={r.message} />
            <FieldRow label="Internal Remarks" value={r.internal_remarks} />
          </div>
        )}
        renderEditFields={(form, setForm) => (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                Customer Name *
              </label>
              <input
                required
                value={form.customer_name}
                onChange={(e) => setForm({ ...form, customer_name: e.target.value })}
                className={adminInputCls}
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                Mobile Number *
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
                Email Address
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
                Pickup Location *
              </label>
              <input
                required
                value={form.pickup_location}
                onChange={(e) => setForm({ ...form, pickup_location: e.target.value })}
                className={adminInputCls}
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                Drop Location *
              </label>
              <input
                required
                value={form.drop_location}
                onChange={(e) => setForm({ ...form, drop_location: e.target.value })}
                className={adminInputCls}
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                Travel Date
              </label>
              <input
                type="date"
                value={form.travel_date}
                onChange={(e) => setForm({ ...form, travel_date: e.target.value })}
                className={adminInputCls}
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                Travel Time
              </label>
              <input
                type="time"
                value={form.travel_time}
                onChange={(e) => setForm({ ...form, travel_time: e.target.value })}
                className={adminInputCls}
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                Service Type
              </label>
              <select
                value={form.service_type}
                onChange={(e) => setForm({ ...form, service_type: e.target.value })}
                className={adminSelectCls}
              >
                <option value="">Select</option>
                {SERVICE_OPTIONS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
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
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                Passengers
              </label>
              <input
                value={form.passengers}
                onChange={(e) => setForm({ ...form, passengers: e.target.value })}
                className={adminInputCls}
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                Status
              </label>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
                className={adminSelectCls}
              >
                {ENQUIRY_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                Customer Message
              </label>
              <textarea
                rows={2}
                value={form.message}
                onChange={(e) => setForm({ ...form, message: e.target.value })}
                className="w-full rounded-lg border border-slate-200 p-2.5 text-xs focus:border-crimson-500 focus:outline-none"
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

      {/* Manual Create Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-2xl rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <h3 className="font-display text-base font-bold text-navy-900">
                Add Customer Enquiry Manually
              </h3>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form
              onSubmit={handleCreate}
              className="flex-1 overflow-y-auto p-5 grid grid-cols-1 sm:grid-cols-2 gap-3.5"
            >
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                  Customer Name *
                </label>
                <input
                  required
                  value={createForm.customer_name}
                  onChange={(e) =>
                    setCreateForm({ ...createForm, customer_name: e.target.value })
                  }
                  className={adminInputCls}
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                  Mobile Number *
                </label>
                <input
                  required
                  value={createForm.mobile}
                  onChange={(e) =>
                    setCreateForm({ ...createForm, mobile: e.target.value })
                  }
                  placeholder="9840000000"
                  className={adminInputCls}
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                  Email Address
                </label>
                <input
                  type="email"
                  value={createForm.email}
                  onChange={(e) =>
                    setCreateForm({ ...createForm, email: e.target.value })
                  }
                  className={adminInputCls}
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                  District *
                </label>
                <select
                  value={createForm.district}
                  onChange={(e) =>
                    setCreateForm({ ...createForm, district: e.target.value })
                  }
                  className={adminSelectCls}
                >
                  {districtFilterList.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                  Pickup Location *
                </label>
                <input
                  required
                  value={createForm.pickup_location}
                  onChange={(e) =>
                    setCreateForm({ ...createForm, pickup_location: e.target.value })
                  }
                  className={adminInputCls}
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                  Drop Location *
                </label>
                <input
                  required
                  value={createForm.drop_location}
                  onChange={(e) =>
                    setCreateForm({ ...createForm, drop_location: e.target.value })
                  }
                  className={adminInputCls}
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                  Travel Date
                </label>
                <input
                  type="date"
                  value={createForm.travel_date}
                  onChange={(e) =>
                    setCreateForm({ ...createForm, travel_date: e.target.value })
                  }
                  className={adminInputCls}
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                  Travel Time
                </label>
                <input
                  type="time"
                  value={createForm.travel_time}
                  onChange={(e) =>
                    setCreateForm({ ...createForm, travel_time: e.target.value })
                  }
                  className={adminInputCls}
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                  Service Type
                </label>
                <select
                  value={createForm.service_type}
                  onChange={(e) =>
                    setCreateForm({ ...createForm, service_type: e.target.value })
                  }
                  className={adminSelectCls}
                >
                  {SERVICE_OPTIONS.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                  Vehicle Category
                </label>
                <select
                  value={createForm.vehicle_category}
                  onChange={(e) =>
                    setCreateForm({ ...createForm, vehicle_category: e.target.value })
                  }
                  className={adminSelectCls}
                >
                  {VEHICLE_CATEGORY_OPTIONS.map((v) => (
                    <option key={v} value={v}>
                      {v}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                  Passengers
                </label>
                <input
                  value={createForm.passengers}
                  onChange={(e) =>
                    setCreateForm({ ...createForm, passengers: e.target.value })
                  }
                  className={adminInputCls}
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                  Source
                </label>
                <input
                  value={createForm.enquiry_source}
                  onChange={(e) =>
                    setCreateForm({ ...createForm, enquiry_source: e.target.value })
                  }
                  className={adminInputCls}
                />
              </div>
              {user?.role !== "staff" && (
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                    Assign Staff
                  </label>
                  <select
                    value={createForm.assigned_staff_id}
                    onChange={(e) =>
                      setCreateForm({
                        ...createForm,
                        assigned_staff_id: e.target.value,
                      })
                    }
                    className={adminSelectCls}
                  >
                    <option value="">Unassigned</option>
                    {staffOptions.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.full_name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                  Initial Status
                </label>
                <select
                  value={createForm.status}
                  onChange={(e) =>
                    setCreateForm({ ...createForm, status: e.target.value })
                  }
                  className={adminSelectCls}
                >
                  {ENQUIRY_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                  Customer Message
                </label>
                <textarea
                  rows={2}
                  value={createForm.message}
                  onChange={(e) =>
                    setCreateForm({ ...createForm, message: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-200 p-2.5 text-xs focus:border-crimson-500 focus:outline-none"
                />
              </div>
              <div className="sm:col-span-2 flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="h-9 rounded-lg border border-slate-200 px-4 text-xs font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="h-9 rounded-lg bg-crimson-600 px-4 text-xs font-semibold text-white hover:bg-crimson-700 disabled:opacity-60"
                >
                  {creating ? "Creating…" : "Create Enquiry"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AdminLayout>
  );
}
