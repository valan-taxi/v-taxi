import React from "react";
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Inbox,
  Mail,
  MessageSquare,
  Phone,
  X,
} from "lucide-react";
import { STATUS_STYLES, whatsappUrl } from "../utils/constants";

export function StatusBadge({ status, className = "" }) {
  const style =
    STATUS_STYLES[status] || "bg-slate-100 text-slate-700 border-slate-200";
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap ${style} ${className}`}
    >
      {status || "—"}
    </span>
  );
}

export function StatCard({
  label,
  value,
  sublabel,
  icon: Icon,
  tone = "slate",
  onClick,
}) {
  const tones = {
    crimson: "bg-crimson-50 text-crimson-600 border-crimson-100",
    navy: "bg-slate-100 text-navy-900 border-slate-200",
    emerald: "bg-emerald-50 text-emerald-600 border-emerald-100",
    amber: "bg-amber-50 text-amber-600 border-amber-100",
    blue: "bg-blue-50 text-blue-600 border-blue-100",
    slate: "bg-slate-50 text-slate-600 border-slate-200",
  };
  const Comp = onClick ? "button" : "div";

  return (
    <Comp
      type={onClick ? "button" : undefined}
      onClick={onClick}
      className={`w-full text-left rounded-xl border border-slate-200 bg-white p-4 shadow-sm transition ${
        onClick ? "hover:border-crimson-300 hover:shadow cursor-pointer" : ""
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium text-slate-500 truncate">{label}</p>
          <p className="mt-1.5 font-display text-2xl font-bold text-navy-900 tabular-nums">
            {value ?? 0}
          </p>
          {sublabel && (
            <p className="mt-1 text-[11px] text-slate-400 truncate">{sublabel}</p>
          )}
        </div>
        {Icon && (
          <div
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${
              tones[tone] || tones.slate
            }`}
          >
            <Icon className="h-4 w-4" />
          </div>
        )}
      </div>
    </Comp>
  );
}

export function EmptyState({
  icon: Icon = Inbox,
  title = "No records found",
  description = "Try adjusting your filters or check back once new submissions arrive.",
  action,
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-white px-6 py-12 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-slate-100 text-slate-400">
        <Icon className="h-6 w-6" />
      </div>
      <h3 className="mt-3 text-sm font-semibold text-navy-900">{title}</h3>
      <p className="mt-1 max-w-sm text-xs text-slate-500 leading-relaxed">
        {description}
      </p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function TableSkeleton({ rows = 6, cols = 6 }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
      <div className="border-b border-slate-100 bg-slate-50 px-4 py-3 flex gap-4">
        {Array.from({ length: cols }).map((_, i) => (
          <div key={i} className="h-3 flex-1 rounded bg-slate-200 animate-pulse" />
        ))}
      </div>
      <div className="divide-y divide-slate-100">
        {Array.from({ length: rows }).map((_, r) => (
          <div key={r} className="px-4 py-3.5 flex gap-4">
            {Array.from({ length: cols }).map((_, c) => (
              <div
                key={c}
                className="h-3.5 flex-1 rounded bg-slate-100 animate-pulse"
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

export function Pagination({ page, totalPages, total, pageSize, onPageChange }) {
  if (!total) return null;
  const start = (page - 1) * pageSize + 1;
  const end = Math.min(total, page * pageSize);

  return (
    <div className="flex flex-col sm:flex-row items-center justify-between gap-3 border-t border-slate-200 bg-white px-4 py-3 text-xs text-slate-600 rounded-b-xl">
      <p>
        Showing <span className="font-semibold text-navy-900">{start}</span>–
        <span className="font-semibold text-navy-900">{end}</span> of{" "}
        <span className="font-semibold text-navy-900">{total}</span> records
      </p>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
          className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
          Prev
        </button>
        <span className="px-2 font-medium text-slate-700">
          Page {page} of {totalPages}
        </span>
        <button
          type="button"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
          className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed"
        >
          Next
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}

export function ConfirmModal({
  open,
  title,
  message,
  confirmLabel = "Confirm",
  tone = "danger",
  loading = false,
  onConfirm,
  onCancel,
}) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4"
      onClick={onCancel}
    >
      <div
        className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
      >
        <div className="flex items-start gap-3">
          <div
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
              tone === "danger"
                ? "bg-red-50 text-red-600"
                : "bg-amber-50 text-amber-600"
            }`}
          >
            <AlertTriangle className="h-5 w-5" />
          </div>
          <div className="flex-1">
            <h3 className="text-sm font-bold text-navy-900">{title}</h3>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
              {message}
            </p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="text-slate-400 hover:text-slate-600"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-6 flex justify-end gap-2">
          <button
            type="button"
            disabled={loading}
            onClick={onCancel}
            className="h-9 rounded-lg border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={onConfirm}
            className={`h-9 rounded-lg px-4 text-xs font-semibold text-white transition disabled:opacity-60 ${
              tone === "danger"
                ? "bg-red-600 hover:bg-red-700"
                : "bg-navy-900 hover:bg-navy-800"
            }`}
          >
            {loading ? "Processing…" : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

export function QuickContactLinks({
  mobile,
  email,
  waMessage = "",
  emailSubject = "Regarding your V TAXI submission",
  compact = false,
}) {
  return (
    <div className="flex items-center gap-1.5">
      {mobile && (
        <a
          href={`tel:${mobile}`}
          title={`Call ${mobile}`}
          className={`inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white text-slate-700 hover:border-navy-900 hover:text-navy-900 transition ${
            compact ? "p-1.5" : "px-2.5 py-1.5 text-xs font-semibold"
          }`}
        >
          <Phone className="h-3.5 w-3.5 text-crimson-600" />
          {!compact && <span>Call</span>}
        </a>
      )}
      {mobile && (
        <a
          href={whatsappUrl(mobile, waMessage)}
          target="_blank"
          rel="noopener noreferrer"
          title="WhatsApp"
          className={`inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 transition ${
            compact ? "p-1.5" : "px-2.5 py-1.5 text-xs font-semibold"
          }`}
        >
          <MessageSquare className="h-3.5 w-3.5" />
          {!compact && <span>WhatsApp</span>}
        </a>
      )}
      {email && (
        <a
          href={`mailto:${email}?subject=${encodeURIComponent(emailSubject)}`}
          title={`Email ${email}`}
          className={`inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white text-slate-700 hover:border-blue-500 hover:text-blue-700 transition ${
            compact ? "p-1.5" : "px-2.5 py-1.5 text-xs font-semibold"
          }`}
        >
          <Mail className="h-3.5 w-3.5 text-blue-600" />
          {!compact && <span>Email</span>}
        </a>
      )}
    </div>
  );
}

export const adminInputCls =
  "h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-800 placeholder:text-slate-400 focus:border-crimson-500 focus:outline-none focus:ring-2 focus:ring-crimson-500/15 transition";

export const adminSelectCls =
  "h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-800 focus:border-crimson-500 focus:outline-none focus:ring-2 focus:ring-crimson-500/15 transition";
