import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Download,
  List,
  Plus,
  Search,
  X,
} from "lucide-react";
import AdminLayout from "../components/AdminLayout";
import {
  adminInputCls,
  adminSelectCls,
  ConfirmModal,
  EmptyState,
  Pagination,
  QuickContactLinks,
  StatusBadge,
  TableSkeleton,
} from "../components/UI";
import { adminFetch, downloadAdminCsv } from "../utils/api";
import {
  COMMUNICATION_METHODS,
  FOLLOW_UP_CATEGORIES,
  FOLLOW_UP_PRIORITIES,
  FOLLOW_UP_STATUSES,
  formatIstDate,
  todayIst,
} from "../utils/constants";
import { useAuth, useToast } from "../context/AuthContext";

const CATEGORY_ENDPOINT_MAP = {
  "Customer Enquiry": { path: "enquiries", code: "enquiry_code", name: "customer_name" },
  "Fleet Partner": { path: "partners", code: "application_code", name: "applicant_name" },
  "Driver Application": { path: "drivers", code: "application_code", name: "full_name" },
  "General Contact": { path: "contacts", code: "submission_code", name: "name" },
};

export default function FollowUpsPage() {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [viewTab, setViewTab] = useState("all"); // today | upcoming | overdue | completed | all
  const [displayMode, setDisplayMode] = useState("table"); // table | calendar
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");
  const [priority, setPriority] = useState("all");
  const [page, setPage] = useState(1);

  const [data, setData] = useState({
    items: [],
    total: 0,
    totalPages: 1,
    pageSize: 25,
    summary: { today: 0, upcoming: 0, overdue: 0, completed: 0, total: 0 },
    allForCalendar: [],
  });
  const [staffOptions, setStaffOptions] = useState([]);
  const [loading, setLoading] = useState(true);

  // Calendar month state (YYYY-MM)
  const [calMonth, setCalMonth] = useState(() => todayIst().slice(0, 7));

  // Create modal
  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [relatedRecords, setRelatedRecords] = useState([]);
  const [createForm, setCreateForm] = useState({
    category: "Customer Enquiry",
    related_id: "",
    follow_up_date: todayIst(),
    follow_up_time: "10:30",
    assigned_staff_id: "",
    priority: "Medium",
    communication_method: "Phone Call",
    remarks: "",
  });

  // Update / Complete / Schedule Next modal
  const [editItem, setEditItem] = useState(null);
  const [updating, setUpdating] = useState(false);
  const [editForm, setEditForm] = useState({
    status: "Completed",
    priority: "Medium",
    communication_method: "Phone Call",
    remarks: "",
    create_next: false,
    next_follow_up_date: "",
    next_follow_up_time: "11:00",
    next_remarks: "",
  });

  const [deleteTarget, setDeleteTarget] = useState(null);

  const loadFollowUps = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        view: viewTab,
        page: String(page),
        pageSize: "25",
        includeCalendar: displayMode === "calendar" ? "1" : "0",
      });
      if (search.trim()) qs.set("search", search.trim());
      if (category !== "all") qs.set("category", category);
      if (priority !== "all") qs.set("priority", priority);

      const res = await adminFetch(`/follow-ups?${qs.toString()}`);
      setData(res);
    } catch (err) {
      showToast(err.message || "Failed to load follow-ups.", "error");
    } finally {
      setLoading(false);
    }
  }, [viewTab, page, displayMode, search, category, priority, showToast]);

  useEffect(() => {
    loadFollowUps();
  }, [loadFollowUps]);

  useEffect(() => {
    adminFetch("/staff-options")
      .then((res) => setStaffOptions(res.staff || []))
      .catch(() => {});
  }, []);

  // Load candidate related records when create modal category changes
  useEffect(() => {
    if (!createOpen) return;
    const meta = CATEGORY_ENDPOINT_MAP[createForm.category];
    if (!meta) return;
    adminFetch(`/${meta.path}?page=1&pageSize=50`)
      .then((res) => {
        const list = (res.items || []).map((r) => ({
          id: r.id,
          label: `${r[meta.code]} — ${r[meta.name]} (${r.mobile})`,
        }));
        setRelatedRecords(list);
        setCreateForm((prev) => ({
          ...prev,
          related_id: list[0]?.id ? String(list[0].id) : "",
        }));
      })
      .catch(() => setRelatedRecords([]));
  }, [createOpen, createForm.category]);

  const handleCreate = async (e) => {
    e.preventDefault();
    setCreating(true);
    try {
      await adminFetch("/follow-ups", {
        method: "POST",
        body: {
          ...createForm,
          related_id: Number(createForm.related_id),
          assigned_staff_id: createForm.assigned_staff_id
            ? Number(createForm.assigned_staff_id)
            : undefined,
        },
      });
      showToast("Follow-up scheduled.");
      setCreateOpen(false);
      setCreateForm((prev) => ({ ...prev, remarks: "" }));
      loadFollowUps();
    } catch (err) {
      showToast(err.message || "Failed to schedule follow-up.", "error");
    } finally {
      setCreating(false);
    }
  };

  const openEdit = (item) => {
    setEditItem(item);
    setEditForm({
      status: item.computed_status || item.status,
      priority: item.priority || "Medium",
      communication_method: item.communication_method || "Phone Call",
      remarks: item.remarks || "",
      create_next: false,
      next_follow_up_date: "",
      next_follow_up_time: "11:00",
      next_remarks: "",
    });
  };

  const handleUpdate = async (e) => {
    e.preventDefault();
    if (!editItem) return;
    setUpdating(true);
    try {
      await adminFetch(`/follow-ups/${editItem.id}`, {
        method: "PATCH",
        body: editForm,
      });
      showToast(
        editForm.create_next && editForm.next_follow_up_date
          ? "Follow-up updated and next follow-up created."
          : "Follow-up updated."
      );
      setEditItem(null);
      loadFollowUps();
    } catch (err) {
      showToast(err.message || "Update failed.", "error");
    } finally {
      setUpdating(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await adminFetch(`/follow-ups/${deleteTarget.id}`, { method: "DELETE" });
      showToast("Follow-up deleted.");
      setDeleteTarget(null);
      loadFollowUps();
    } catch (err) {
      showToast(err.message || "Delete failed.", "error");
    }
  };

  // Calendar calculation
  const calendarDays = useMemo(() => {
    const [year, month] = calMonth.split("-").map(Number);
    const first = new Date(year, month - 1, 1);
    const startWeekday = first.getDay();
    const daysInMonth = new Date(year, month, 0).getDate();
    const cells = [];
    for (let i = 0; i < startWeekday; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) {
      const dateStr = `${year}-${String(month).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      cells.push(dateStr);
    }
    return cells;
  }, [calMonth]);

  const itemsByDate = useMemo(() => {
    const map = new Map();
    const source = data.allForCalendar || data.items || [];
    source.forEach((item) => {
      if (!map.has(item.follow_up_date)) map.set(item.follow_up_date, []);
      map.get(item.follow_up_date).push(item);
    });
    return map;
  }, [data.allForCalendar, data.items]);

  const shiftMonth = (delta) => {
    const [y, m] = calMonth.split("-").map(Number);
    const dt = new Date(y, m - 1 + delta, 1);
    setCalMonth(`${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}`);
  };

  const summary = data.summary || {};

  return (
    <AdminLayout
      title="Follow-ups"
      subtitle="Centralized follow-up queue across customer enquiries, fleet partners, drivers, and contacts"
      actions={
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-crimson-600 px-3.5 text-xs font-semibold text-white hover:bg-crimson-700 transition"
            >
              <Plus className="h-3.5 w-3.5" />
              Schedule Follow-up
            </button>
            <button
              type="button"
              onClick={() =>
                downloadAdminCsv("/follow-ups/export", "vtaxi-follow-ups.csv").catch(
                  (e) => showToast(e.message, "error")
                )
              }
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Download className="h-3.5 w-3.5" />
              Export CSV
            </button>
          </div>

          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setDisplayMode("table")}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 transition ${
                displayMode === "table"
                  ? "bg-white text-navy-900 shadow-xs"
                  : "text-slate-500"
              }`}
            >
              <List className="h-3.5 w-3.5" />
              Table
            </button>
            <button
              type="button"
              onClick={() => setDisplayMode("calendar")}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 transition ${
                displayMode === "calendar"
                  ? "bg-white text-navy-900 shadow-xs"
                  : "text-slate-500"
              }`}
            >
              <CalendarIcon className="h-3.5 w-3.5" />
              Calendar
            </button>
          </div>
        </div>
      }
    >
      {/* View Tabs */}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        {[
          { id: "all", label: "All Follow-ups", count: summary.total },
          { id: "today", label: "Due Today", count: summary.today },
          { id: "overdue", label: "Overdue", count: summary.overdue },
          { id: "upcoming", label: "Upcoming", count: summary.upcoming },
          { id: "completed", label: "Completed History", count: summary.completed },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => {
              setViewTab(t.id);
              setPage(1);
            }}
            className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
              viewTab === t.id
                ? "border-crimson-500 bg-crimson-50 text-crimson-700"
                : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
            }`}
          >
            <span>{t.label}</span>
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                t.id === "overdue" && t.count > 0
                  ? "bg-red-600 text-white"
                  : "bg-slate-100 text-slate-700"
              }`}
            >
              {t.count ?? 0}
            </span>
          </button>
        ))}
      </div>

      {/* Filters */}
      <div className="mb-4 rounded-xl border border-slate-200 bg-white p-4 shadow-xs grid grid-cols-1 sm:grid-cols-4 gap-2.5">
        <div className="relative sm:col-span-2">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search follow-up ID, record ID, contact, mobile…"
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
          {FOLLOW_UP_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <select
          value={priority}
          onChange={(e) => {
            setPriority(e.target.value);
            setPage(1);
          }}
          className={adminSelectCls}
        >
          <option value="all">All Priorities</option>
          {FOLLOW_UP_PRIORITIES.map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </select>
      </div>

      {displayMode === "calendar" ? (
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display text-sm font-bold text-navy-900">
              {new Date(`${calMonth}-01T00:00:00`).toLocaleDateString("en-IN", {
                month: "long",
                year: "numeric",
              })}
            </h2>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => shiftMonth(-1)}
                className="rounded-lg border border-slate-200 p-1.5 hover:bg-slate-50"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setCalMonth(todayIst().slice(0, 7))}
                className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold hover:bg-slate-50"
              >
                Today
              </button>
              <button
                type="button"
                onClick={() => shiftMonth(1)}
                className="rounded-lg border border-slate-200 p-1.5 hover:bg-slate-50"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-px bg-slate-200 rounded-lg overflow-hidden border border-slate-200">
            {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
              <div
                key={d}
                className="bg-slate-50 py-2 text-center text-[11px] font-semibold text-slate-500"
              >
                {d}
              </div>
            ))}
            {calendarDays.map((dateStr, idx) => {
              if (!dateStr) {
                return <div key={`empty-${idx}`} className="min-h-[96px] bg-slate-50/50" />;
              }
              const list = itemsByDate.get(dateStr) || [];
              const isToday = dateStr === todayIst();
              return (
                <div
                  key={dateStr}
                  className={`min-h-[96px] bg-white p-1.5 space-y-1 ${
                    isToday ? "ring-2 ring-inset ring-crimson-500/40" : ""
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={`text-[11px] font-semibold ${
                        isToday
                          ? "rounded-full bg-crimson-600 px-1.5 py-0.5 text-white"
                          : "text-slate-600"
                      }`}
                    >
                      {Number(dateStr.slice(8))}
                    </span>
                    {list.length > 0 && (
                      <span className="text-[10px] text-slate-400">
                        {list.length}
                      </span>
                    )}
                  </div>
                  <div className="space-y-1 max-h-20 overflow-y-auto">
                    {list.map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => openEdit(f)}
                        className={`w-full text-left rounded px-1.5 py-0.5 text-[10px] font-medium truncate border ${
                          f.computed_status === "Overdue"
                            ? "bg-red-50 text-red-700 border-red-200"
                            : f.computed_status === "Completed"
                            ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                            : f.computed_status === "Due Today"
                            ? "bg-amber-50 text-amber-800 border-amber-200"
                            : "bg-sky-50 text-sky-700 border-sky-200"
                        }`}
                      >
                        {f.follow_up_time ? `${f.follow_up_time} ` : ""}
                        {f.contact_name}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : loading ? (
        <TableSkeleton rows={6} cols={7} />
      ) : data.items.length === 0 ? (
        <EmptyState
          title="No follow-ups in this view"
          description="Schedule a follow-up from here or directly inside any Enquiry, Partner, Driver, or Contact record."
        />
      ) : (
        <div className="rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500">
                <tr>
                  <th className="px-4 py-3">Follow-up ID</th>
                  <th className="px-3 py-3">Contact & Record</th>
                  <th className="px-3 py-3">Category</th>
                  <th className="px-3 py-3">Due Date & Time</th>
                  <th className="px-3 py-3">Method & Priority</th>
                  <th className="px-3 py-3">Assigned</th>
                  <th className="px-3 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.items.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50/80 transition">
                    <td className="px-4 py-3 font-mono text-[11px] font-bold text-navy-900 whitespace-nowrap">
                      {row.follow_up_code}
                    </td>
                    <td className="px-3 py-3">
                      <p className="font-semibold text-navy-900">
                        {row.contact_name}
                      </p>
                      <p className="text-[11px] text-slate-500 font-mono">
                        {row.related_code} · {row.mobile}
                      </p>
                    </td>
                    <td className="px-3 py-3 text-slate-700 whitespace-nowrap">
                      {row.category}
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      <p className="font-medium text-slate-800">
                        {formatIstDate(row.follow_up_date)}
                      </p>
                      {row.follow_up_time && (
                        <p className="text-[11px] text-slate-500">
                          {row.follow_up_time}
                        </p>
                      )}
                    </td>
                    <td className="px-3 py-3">
                      <p className="text-slate-700">{row.communication_method}</p>
                      <p className="text-[11px] text-slate-500">
                        Priority: {row.priority}
                      </p>
                    </td>
                    <td className="px-3 py-3 text-slate-600 whitespace-nowrap">
                      {row.assigned_staff_name || "Unassigned"}
                    </td>
                    <td className="px-3 py-3">
                      <StatusBadge status={row.computed_status} />
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1.5">
                        <QuickContactLinks compact mobile={row.mobile} />
                        <button
                          type="button"
                          onClick={() => openEdit(row)}
                          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-navy-900 hover:border-crimson-500 hover:text-crimson-600"
                        >
                          Manage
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

      {/* Create Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <h3 className="font-display text-base font-bold text-navy-900">
                Schedule New Follow-up
              </h3>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="p-5 space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                    Category *
                  </label>
                  <select
                    value={createForm.category}
                    onChange={(e) =>
                      setCreateForm({
                        ...createForm,
                        category: e.target.value,
                        related_id: "",
                      })
                    }
                    className={adminSelectCls}
                  >
                    {FOLLOW_UP_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                    Related Record *
                  </label>
                  <select
                    required
                    value={createForm.related_id}
                    onChange={(e) =>
                      setCreateForm({ ...createForm, related_id: e.target.value })
                    }
                    className={adminSelectCls}
                  >
                    {relatedRecords.length === 0 ? (
                      <option value="">No records available</option>
                    ) : (
                      relatedRecords.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.label}
                        </option>
                      ))
                    )}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                    Follow-up Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={createForm.follow_up_date}
                    onChange={(e) =>
                      setCreateForm({ ...createForm, follow_up_date: e.target.value })
                    }
                    className={adminInputCls}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                    Follow-up Time
                  </label>
                  <input
                    type="time"
                    value={createForm.follow_up_time}
                    onChange={(e) =>
                      setCreateForm({ ...createForm, follow_up_time: e.target.value })
                    }
                    className={adminInputCls}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                    Priority
                  </label>
                  <select
                    value={createForm.priority}
                    onChange={(e) =>
                      setCreateForm({ ...createForm, priority: e.target.value })
                    }
                    className={adminSelectCls}
                  >
                    {FOLLOW_UP_PRIORITIES.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                    Method
                  </label>
                  <select
                    value={createForm.communication_method}
                    onChange={(e) =>
                      setCreateForm({
                        ...createForm,
                        communication_method: e.target.value,
                      })
                    }
                    className={adminSelectCls}
                  >
                    {COMMUNICATION_METHODS.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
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
                    <option value="">Default / Record Owner</option>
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
                  Remarks
                </label>
                <textarea
                  rows={2}
                  value={createForm.remarks}
                  onChange={(e) =>
                    setCreateForm({ ...createForm, remarks: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-200 p-2.5 text-xs focus:border-crimson-500 focus:outline-none"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="h-9 rounded-lg border border-slate-200 px-4 text-xs font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating || !createForm.related_id}
                  className="h-9 rounded-lg bg-crimson-600 px-4 text-xs font-semibold text-white hover:bg-crimson-700 disabled:opacity-50"
                >
                  {creating ? "Scheduling…" : "Schedule"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Manage / Update Modal */}
      {editItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <div>
                <span className="font-mono text-[11px] font-bold text-crimson-700">
                  {editItem.follow_up_code}
                </span>
                <h3 className="font-display text-base font-bold text-navy-900">
                  {editItem.contact_name} ({editItem.related_code})
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setEditItem(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleUpdate} className="p-5 space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                    Status
                  </label>
                  <select
                    value={editForm.status}
                    onChange={(e) =>
                      setEditForm({ ...editForm, status: e.target.value })
                    }
                    className={adminSelectCls}
                  >
                    {FOLLOW_UP_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                    Priority
                  </label>
                  <select
                    value={editForm.priority}
                    onChange={(e) =>
                      setEditForm({ ...editForm, priority: e.target.value })
                    }
                    className={adminSelectCls}
                  >
                    {FOLLOW_UP_PRIORITIES.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                    Method
                  </label>
                  <select
                    value={editForm.communication_method}
                    onChange={(e) =>
                      setEditForm({
                        ...editForm,
                        communication_method: e.target.value,
                      })
                    }
                    className={adminSelectCls}
                  >
                    {COMMUNICATION_METHODS.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                  Remarks / Outcome
                </label>
                <textarea
                  rows={2}
                  value={editForm.remarks}
                  onChange={(e) =>
                    setEditForm({ ...editForm, remarks: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-200 p-2.5 text-xs focus:border-crimson-500 focus:outline-none"
                />
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2.5">
                <label className="flex items-center gap-2 text-xs font-semibold text-navy-900 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editForm.create_next}
                    onChange={(e) =>
                      setEditForm({ ...editForm, create_next: e.target.checked })
                    }
                    className="rounded border-slate-300 text-crimson-600"
                  />
                  Schedule a new next follow-up (keeps this record in history)
                </label>

                {editForm.create_next && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                        Next Date *
                      </label>
                      <input
                        type="date"
                        required
                        value={editForm.next_follow_up_date}
                        onChange={(e) =>
                          setEditForm({
                            ...editForm,
                            next_follow_up_date: e.target.value,
                          })
                        }
                        className={adminInputCls}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                        Time
                      </label>
                      <input
                        type="time"
                        value={editForm.next_follow_up_time}
                        onChange={(e) =>
                          setEditForm({
                            ...editForm,
                            next_follow_up_time: e.target.value,
                          })
                        }
                        className={adminInputCls}
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <input
                        type="text"
                        placeholder="Remarks for next follow-up"
                        value={editForm.next_remarks}
                        onChange={(e) =>
                          setEditForm({
                            ...editForm,
                            next_remarks: e.target.value,
                          })
                        }
                        className={adminInputCls}
                      />
                    </div>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                {user?.role === "super_admin" ? (
                  <button
                    type="button"
                    onClick={() => {
                      setDeleteTarget(editItem);
                      setEditItem(null);
                    }}
                    className="text-xs font-semibold text-red-600 hover:underline"
                  >
                    Delete Follow-up
                  </button>
                ) : (
                  <span />
                )}
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setEditItem(null)}
                    className="h-9 rounded-lg border border-slate-200 px-4 text-xs font-semibold text-slate-700"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={updating}
                    className="h-9 rounded-lg bg-crimson-600 px-4 text-xs font-semibold text-white hover:bg-crimson-700 disabled:opacity-50"
                  >
                    {updating ? "Saving…" : "Save Update"}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete Follow-up Record"
        message={`Delete ${deleteTarget?.follow_up_code}? This action cannot be undone.`}
        confirmLabel="Delete"
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </AdminLayout>
  );
}
