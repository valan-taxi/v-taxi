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
  CONTACT_STATUSES,
  formatIstDateTime,
  TN_DISTRICTS,
} from "../utils/constants";
import { useAuth, useToast } from "../context/AuthContext";

function FieldRow({ label, value }) {
  return (
    <div className="rounded-lg border border-slate-100 bg-slate-50/70 px-3 py-2">
      <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
        {label}
      </p>
      <p className="mt-0.5 text-xs font-medium text-slate-800 break-words whitespace-pre-wrap">
        {value || "—"}
      </p>
    </div>
  );
}

export default function ContactsPage() {
  const { user } = useAuth();
  const { showToast } = useToast();

  const initialQuery =
    typeof window !== "undefined" ? new URLSearchParams(window.location.search) : null;

  const [search, setSearch] = useState("");
  const [district, setDistrict] = useState("all");
  const [status, setStatus] = useState("all");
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
    if (fromDate) qs.set("from", fromDate);
    if (toDate) qs.set("to", toDate);
    return qs.toString();
  }, [page, sortBy, sortDir, archived, search, district, status, fromDate, toDate]);

  const loadContacts = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminFetch(`/contacts?${buildQueryString()}`);
      setData(res);
      setSelectedIds([]);
    } catch (err) {
      showToast(err.message || "Failed to load contact submissions.", "error");
    } finally {
      setLoading(false);
    }
  }, [buildQueryString, showToast]);

  useEffect(() => {
    loadContacts();
  }, [loadContacts]);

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
      const res = await adminFetch("/contacts/bulk-status", {
        method: "POST",
        body: { ids: selectedIds, status: bulkStatus },
      });
      showToast(`Updated ${res.updatedCount} contact submission(s).`);
      setBulkStatus("");
      loadContacts();
    } catch (err) {
      showToast(err.message || "Bulk update failed.", "error");
    }
  };

  const handleExport = async () => {
    try {
      const qs = new URLSearchParams(buildQueryString());
      if (selectedIds.length) qs.set("ids", selectedIds.join(","));
      await downloadAdminCsv(`/contacts/export?${qs.toString()}`, "vtaxi-contacts.csv");
      showToast("Contact submissions exported to CSV.");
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
      title="Contact Submissions"
      subtitle="General contact enquiries submitted through the V TAXI website"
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
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          <div className="relative lg:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search ID, name, mobile, subject, message…"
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
            {CONTACT_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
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
                {CONTACT_STATUSES.map((s) => (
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
        <TableSkeleton rows={6} cols={6} />
      ) : data.items.length === 0 ? (
        <EmptyState
          title="No contact submissions found"
          description="General contact messages sent from the website will appear here."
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
                  <th className="px-3 py-3">Submission ID</th>
                  <th className="px-3 py-3">
                    <button
                      type="button"
                      onClick={() => toggleSort("name")}
                      className="inline-flex items-center gap-1 hover:text-navy-900"
                    >
                      Sender <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
                  <th className="px-3 py-3">Subject & Message</th>
                  <th className="px-3 py-3">Assigned</th>
                  <th className="px-3 py-3">Status</th>
                  <th className="px-3 py-3">Submitted At</th>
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
                        {row.submission_code}
                      </button>
                    </td>
                    <td className="px-3 py-3">
                      <p className="font-semibold text-navy-900">{row.name}</p>
                      <p className="text-[11px] text-slate-500">
                        {row.mobile}
                        {row.email ? ` · ${row.email}` : ""}
                      </p>
                    </td>
                    <td className="px-3 py-3 max-w-xs">
                      <p className="font-medium text-slate-800 truncate">
                        {row.subject}
                      </p>
                      <p className="text-[11px] text-slate-500 truncate">
                        {row.message}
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
                          emailSubject={`Re: ${row.subject} (${row.submission_code})`}
                          waMessage={`Hello ${row.name}, regarding your message to V TAXI (${row.submission_code}).`}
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
        endpointBase="contacts"
        followUpCategory="General Contact"
        recordId={openId}
        title="Contact Submission"
        codeField="submission_code"
        nameField="name"
        statuses={CONTACT_STATUSES}
        staffOptions={staffOptions}
        onClose={() => setOpenId(null)}
        onUpdated={loadContacts}
        buildEditState={(r) => ({
          status: r.status || "New",
          internal_remarks: r.internal_remarks || "",
        })}
        renderViewFields={(r) => (
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <FieldRow label="Name" value={r.name} />
              <FieldRow label="Mobile Number" value={r.mobile} />
              <FieldRow label="Email Address" value={r.email} />
              <FieldRow label="District" value={r.district} />
              <FieldRow
                label="Consent Status"
                value={r.consent ? "Yes (Consented)" : "No"}
              />
              <FieldRow
                label="Assigned Staff"
                value={r.assigned_staff_name || "Unassigned"}
              />
            </div>
            <FieldRow label="Subject" value={r.subject} />
            <FieldRow label="Message" value={r.message} />
            <FieldRow label="Internal Remarks" value={r.internal_remarks} />
          </div>
        )}
        renderEditFields={(form, setForm) => (
          <div className="space-y-3">
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                Status
              </label>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
                className={adminSelectCls}
              >
                {CONTACT_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                Internal Remarks
              </label>
              <textarea
                rows={3}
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
