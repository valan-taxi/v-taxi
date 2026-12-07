import React, { useEffect, useState } from "react";
import {
  Archive,
  ArchiveRestore,
  CalendarPlus,
  Clock,
  Loader2,
  MessageSquarePlus,
  Save,
  Trash2,
  X,
} from "lucide-react";
import {
  adminInputCls,
  adminSelectCls,
  ConfirmModal,
  QuickContactLinks,
  StatusBadge,
} from "./UI";
import { adminFetch } from "../utils/api";
import {
  COMMUNICATION_METHODS,
  FOLLOW_UP_PRIORITIES,
  formatIstDate,
  formatIstDateTime,
  todayIst,
} from "../utils/constants";
import { useAuth, useToast } from "../context/AuthContext";

export default function RecordDetailDrawer({
  open,
  endpointBase, // "enquiries" | "partners" | "drivers" | "contacts"
  followUpCategory, // "Customer Enquiry" | "Fleet Partner" | "Driver Application" | "General Contact"
  recordId,
  title,
  codeField,
  nameField,
  statuses,
  staffOptions = [],
  onClose,
  onUpdated,
  renderViewFields,
  renderEditFields,
  buildEditState,
}) {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [tab, setTab] = useState("details"); // details | notes | history | followups
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [detail, setDetail] = useState(null); // { record, notes, history, followUps }
  const [editForm, setEditForm] = useState({});
  const [isEditing, setIsEditing] = useState(false);

  const [noteText, setNoteText] = useState("");
  const [addingNote, setAddingNote] = useState(false);

  // Follow-up form
  const [fuDate, setFuDate] = useState(todayIst());
  const [fuTime, setFuTime] = useState("10:30");
  const [fuPriority, setFuPriority] = useState("Medium");
  const [fuMethod, setFuMethod] = useState("Phone Call");
  const [fuRemarks, setFuRemarks] = useState("");
  const [schedulingFu, setSchedulingFu] = useState(false);

  // Destructive confirmation
  const [confirmState, setConfirmState] = useState({ open: false, type: null });

  const loadDetail = async () => {
    if (!recordId) return;
    setLoading(true);
    try {
      const data = await adminFetch(`/${endpointBase}/${recordId}`);
      setDetail(data);
      setEditForm(buildEditState(data.record));
      setIsEditing(false);
    } catch (err) {
      showToast(err.message || "Failed to load record details.", "error");
      onClose();
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open && recordId) {
      setTab("details");
      loadDetail();
    }
  }, [open, recordId]);

  if (!open) return null;

  const rec = detail?.record;
  const canArchive = user?.role === "super_admin" || user?.role === "branch_admin";
  const canDelete = user?.role === "super_admin";

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await adminFetch(`/${endpointBase}/${recordId}`, {
        method: "PATCH",
        body: editForm,
      });
      showToast("Record updated successfully.");
      setIsEditing(false);
      await loadDetail();
      onUpdated?.(res.record);
    } catch (err) {
      showToast(err.message || "Failed to save changes.", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleQuickStatusChange = async (newStatus) => {
    if (!rec || rec.status === newStatus) return;
    if (newStatus === "Rejected" && !editForm.rejection_reason && !editForm.approval_rejection_reason) {
      setIsEditing(true);
      setEditForm((prev) => ({ ...prev, status: newStatus }));
      showToast("Please enter a rejection reason and click Save.", "info");
      return;
    }
    setSaving(true);
    try {
      await adminFetch(`/${endpointBase}/${recordId}`, {
        method: "PATCH",
        body: { status: newStatus },
      });
      showToast(`Status updated to ${newStatus}.`);
      await loadDetail();
      onUpdated?.();
    } catch (err) {
      showToast(err.message || "Could not update status.", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleQuickAssign = async (staffId) => {
    setSaving(true);
    try {
      await adminFetch(`/${endpointBase}/${recordId}`, {
        method: "PATCH",
        body: { assigned_staff_id: staffId || null },
      });
      showToast("Staff assignment updated.");
      await loadDetail();
      onUpdated?.();
    } catch (err) {
      showToast(err.message || "Could not assign staff.", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleAddNote = async (e) => {
    e.preventDefault();
    if (!noteText.trim()) return;
    setAddingNote(true);
    try {
      await adminFetch(`/${endpointBase}/${recordId}/notes`, {
        method: "POST",
        body: { note: noteText.trim() },
      });
      setNoteText("");
      showToast("Internal note added.");
      await loadDetail();
    } catch (err) {
      showToast(err.message || "Failed to add note.", "error");
    } finally {
      setAddingNote(false);
    }
  };

  const handleScheduleFollowUp = async (e) => {
    e.preventDefault();
    if (!fuDate) return;
    setSchedulingFu(true);
    try {
      await adminFetch("/follow-ups", {
        method: "POST",
        body: {
          category: followUpCategory,
          related_id: recordId,
          follow_up_date: fuDate,
          follow_up_time: fuTime || null,
          priority: fuPriority,
          communication_method: fuMethod,
          remarks: fuRemarks.trim(),
        },
      });
      setFuRemarks("");
      showToast("Follow-up scheduled.");
      await loadDetail();
    } catch (err) {
      showToast(err.message || "Failed to schedule follow-up.", "error");
    } finally {
      setSchedulingFu(false);
    }
  };

  const handleConfirmAction = async () => {
    if (!confirmState.type) return;
    setSaving(true);
    try {
      if (confirmState.type === "archive" || confirmState.type === "restore") {
        await adminFetch(`/${endpointBase}/${recordId}/archive`, {
          method: "POST",
          body: { archived: confirmState.type === "archive" },
        });
        showToast(
          confirmState.type === "archive" ? "Record archived." : "Record restored."
        );
      } else if (confirmState.type === "delete") {
        await adminFetch(`/${endpointBase}/${recordId}`, {
          method: "DELETE",
        });
        showToast("Record permanently deleted.");
      }
      setConfirmState({ open: false, type: null });
      onUpdated?.();
      onClose();
    } catch (err) {
      showToast(err.message || "Action failed.", "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/50 backdrop-blur-xs">
      <div className="flex-1" onClick={onClose} />
      <div className="relative flex h-full w-full max-w-2xl flex-col bg-white shadow-2xl border-l border-slate-200">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs font-bold text-crimson-700 bg-crimson-50 border border-crimson-100 rounded px-2 py-0.5">
                {rec ? rec[codeField] : "Loading..."}
              </span>
              {rec && <StatusBadge status={rec.status} />}
              {rec?.is_archived === 1 && (
                <span className="rounded bg-slate-200 px-2 py-0.5 text-[10px] font-bold text-slate-700">
                  Archived
                </span>
              )}
            </div>
            <h2 className="mt-1.5 font-display text-base font-bold text-navy-900 truncate">
              {rec ? rec[nameField] : title}
            </h2>
            {rec && (
              <p className="text-[11px] text-slate-500">
                Submitted {formatIstDateTime(rec.created_at)} · District:{" "}
                <strong className="text-slate-700">{rec.district || "—"}</strong>
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Close drawer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Quick Actions Bar */}
        {rec && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50 px-5 py-2.5">
            <QuickContactLinks
              mobile={rec.mobile}
              email={rec.email}
              waMessage={`Hello ${rec[nameField]}, this is V TAXI regarding your reference ${rec[codeField]}.`}
            />

            <div className="flex items-center gap-1.5">
              {canArchive && (
                <button
                  type="button"
                  onClick={() =>
                    setConfirmState({
                      open: true,
                      type: rec.is_archived ? "restore" : "archive",
                    })
                  }
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                >
                  {rec.is_archived ? (
                    <>
                      <ArchiveRestore className="h-3.5 w-3.5" />
                      Restore
                    </>
                  ) : (
                    <>
                      <Archive className="h-3.5 w-3.5" />
                      Archive
                    </>
                  )}
                </button>
              )}
              {canDelete && (
                <button
                  type="button"
                  onClick={() => setConfirmState({ open: true, type: "delete" })}
                  className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete
                </button>
              )}
            </div>
          </div>
        )}

        {/* Tabs */}
        <div className="flex border-b border-slate-200 px-5 gap-5 text-xs font-semibold">
          {[
            { id: "details", label: "Details & Edit" },
            { id: "notes", label: `Notes (${detail?.notes?.length || 0})` },
            { id: "followups", label: `Follow-ups (${detail?.followUps?.length || 0})` },
            { id: "history", label: `History (${detail?.history?.length || 0})` },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`border-b-2 py-2.5 transition ${
                tab === t.id
                  ? "border-crimson-600 text-crimson-700"
                  : "border-transparent text-slate-500 hover:text-slate-800"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5">
          {loading || !rec ? (
            <div className="flex items-center justify-center py-16 text-xs text-slate-500 gap-2">
              <Loader2 className="h-4 w-4 animate-spin text-crimson-600" />
              Loading record details…
            </div>
          ) : tab === "details" ? (
            <div className="space-y-6">
              {/* Quick Status & Assignment Controls */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                    Update Status
                  </label>
                  <select
                    value={rec.status}
                    disabled={saving}
                    onChange={(e) => handleQuickStatusChange(e.target.value)}
                    className={adminSelectCls}
                  >
                    {statuses.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>

                {user?.role !== "staff" && (
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                      Assigned Staff
                    </label>
                    <select
                      value={rec.assigned_staff_id || ""}
                      disabled={saving}
                      onChange={(e) => handleQuickAssign(e.target.value)}
                      className={adminSelectCls}
                    >
                      <option value="">Unassigned</option>
                      {staffOptions.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.full_name} ({s.role.replace("_", " ")})
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  {isEditing ? "Edit Record Information" : "Complete Information"}
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    setEditForm(buildEditState(rec));
                    setIsEditing((v) => !v);
                  }}
                  className="text-xs font-semibold text-crimson-600 hover:underline"
                >
                  {isEditing ? "Cancel editing" : "Edit fields"}
                </button>
              </div>

              {isEditing ? (
                <form onSubmit={handleSave} className="space-y-4">
                  {renderEditFields(editForm, setEditForm)}
                  <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => setIsEditing(false)}
                      className="h-9 rounded-lg border border-slate-200 px-4 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={saving}
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-crimson-600 px-4 text-xs font-semibold text-white hover:bg-crimson-700 disabled:opacity-60"
                    >
                      <Save className="h-3.5 w-3.5" />
                      {saving ? "Saving…" : "Save Changes"}
                    </button>
                  </div>
                </form>
              ) : (
                <div className="space-y-4">{renderViewFields(rec)}</div>
              )}
            </div>
          ) : tab === "notes" ? (
            <div className="space-y-5">
              <form onSubmit={handleAddNote} className="space-y-2.5">
                <label className="block text-xs font-semibold text-slate-700">
                  Add Internal Note
                </label>
                <textarea
                  rows={3}
                  value={noteText}
                  onChange={(e) => setNoteText(e.target.value)}
                  placeholder="Add call summary, quotation quoted, document verification findings…"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-800 focus:bg-white focus:border-crimson-500 focus:outline-none"
                />
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={addingNote || !noteText.trim()}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-navy-900 px-4 text-xs font-semibold text-white hover:bg-navy-800 disabled:opacity-50"
                  >
                    <MessageSquarePlus className="h-3.5 w-3.5" />
                    {addingNote ? "Adding…" : "Add Note"}
                  </button>
                </div>
              </form>

              <div className="space-y-2.5">
                {detail.notes.length === 0 ? (
                  <p className="py-8 text-center text-xs text-slate-400">
                    No internal notes added yet.
                  </p>
                ) : (
                  detail.notes.map((n) => (
                    <div
                      key={n.id}
                      className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs"
                    >
                      <div className="flex items-center justify-between text-[11px] text-slate-500">
                        <span className="font-semibold text-navy-900">
                          {n.admin_name}
                        </span>
                        <span>{formatIstDateTime(n.created_at)}</span>
                      </div>
                      <p className="mt-1.5 text-slate-700 whitespace-pre-wrap leading-relaxed">
                        {n.note}
                      </p>
                    </div>
                  ))
                )}
              </div>
            </div>
          ) : tab === "followups" ? (
            <div className="space-y-6">
              <form
                onSubmit={handleScheduleFollowUp}
                className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3"
              >
                <p className="text-xs font-bold text-navy-900 flex items-center gap-1.5">
                  <CalendarPlus className="h-4 w-4 text-crimson-600" />
                  Schedule New Follow-up (preserves previous records)
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                      Follow-up Date *
                    </label>
                    <input
                      type="date"
                      required
                      value={fuDate}
                      onChange={(e) => setFuDate(e.target.value)}
                      className={adminInputCls}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                      Time
                    </label>
                    <input
                      type="time"
                      value={fuTime}
                      onChange={(e) => setFuTime(e.target.value)}
                      className={adminInputCls}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                      Priority
                    </label>
                    <select
                      value={fuPriority}
                      onChange={(e) => setFuPriority(e.target.value)}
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
                      value={fuMethod}
                      onChange={(e) => setFuMethod(e.target.value)}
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
                    Remarks
                  </label>
                  <input
                    type="text"
                    value={fuRemarks}
                    onChange={(e) => setFuRemarks(e.target.value)}
                    placeholder="Call back to confirm quote / verify RC papers…"
                    className={adminInputCls}
                  />
                </div>
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={schedulingFu}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-crimson-600 px-4 text-xs font-semibold text-white hover:bg-crimson-700 disabled:opacity-60"
                  >
                    {schedulingFu ? "Scheduling…" : "Schedule Follow-up"}
                  </button>
                </div>
              </form>

              <div className="space-y-2.5">
                {detail.followUps.length === 0 ? (
                  <p className="py-6 text-center text-xs text-slate-400">
                    No follow-ups recorded for this record yet.
                  </p>
                ) : (
                  detail.followUps.map((f) => (
                    <div
                      key={f.id}
                      className="rounded-xl border border-slate-200 bg-white p-3.5 text-xs space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[11px] font-semibold text-navy-900">
                          {f.follow_up_code}
                        </span>
                        <StatusBadge status={f.computed_status} />
                      </div>
                      <p className="text-slate-700">
                        {formatIstDate(f.follow_up_date)}
                        {f.follow_up_time ? ` at ${f.follow_up_time}` : ""} ·{" "}
                        <span className="font-medium">{f.communication_method}</span> ·{" "}
                        <span>Priority: {f.priority}</span>
                      </p>
                      {f.remarks && (
                        <p className="text-slate-600">{f.remarks}</p>
                      )}
                      <p className="text-[11px] text-slate-400">
                        Assigned: {f.assigned_staff_name || "Unassigned"}
                      </p>
                    </div>
                  ))
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              {detail.history.length === 0 ? (
                <p className="py-8 text-center text-xs text-slate-400">
                  No status history recorded.
                </p>
              ) : (
                detail.history.map((h) => (
                  <div
                    key={h.id}
                    className="flex items-start gap-3 rounded-xl border border-slate-200 bg-white p-3.5 text-xs"
                  >
                    <Clock className="mt-0.5 h-4 w-4 text-slate-400 shrink-0" />
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {h.previous_status && (
                          <>
                            <StatusBadge status={h.previous_status} />
                            <span className="text-slate-400">→</span>
                          </>
                        )}
                        <StatusBadge status={h.new_status} />
                      </div>
                      {h.reason && (
                        <p className="mt-1.5 text-slate-600">{h.reason}</p>
                      )}
                      <p className="mt-1 text-[11px] text-slate-400">
                        By {h.changed_by_name} · {formatIstDateTime(h.created_at)}
                      </p>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>

      <ConfirmModal
        open={confirmState.open}
        title={
          confirmState.type === "delete"
            ? "Permanently Delete Record"
            : confirmState.type === "archive"
            ? "Archive Record"
            : "Restore Record"
        }
        message={
          confirmState.type === "delete"
            ? `Are you sure you want to permanently delete ${rec?.[codeField]}? This also removes its linked notes, history, and follow-ups and cannot be undone.`
            : confirmState.type === "archive"
            ? `Archive ${rec?.[codeField]}? It will be hidden from active lists and can be restored anytime.`
            : `Restore ${rec?.[codeField]} back to active records?`
        }
        confirmLabel={
          confirmState.type === "delete"
            ? "Delete Permanently"
            : confirmState.type === "archive"
            ? "Archive"
            : "Restore"
        }
        tone={confirmState.type === "delete" ? "danger" : "warning"}
        loading={saving}
        onConfirm={handleConfirmAction}
        onCancel={() => setConfirmState({ open: false, type: null })}
      />
    </div>
  );
}
