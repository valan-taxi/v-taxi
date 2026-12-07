import React, { useCallback, useEffect, useState } from "react";
import { Download, MapPin, Search } from "lucide-react";
import AdminLayout from "../components/AdminLayout";
import { adminInputCls, TableSkeleton } from "../components/UI";
import { adminFetch } from "../utils/api";
import { useToast } from "../context/AuthContext";

export default function DistrictReportsPage() {
  const { showToast } = useToast();
  const [districts, setDistricts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");

  const loadDistricts = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (fromDate) qs.set("from", fromDate);
      if (toDate) qs.set("to", toDate);
      const res = await adminFetch(
        `/reports/districts${qs.toString() ? `?${qs.toString()}` : ""}`
      );
      setDistricts(res.districts || []);
    } catch (err) {
      showToast(err.message || "Failed to load district statistics.", "error");
    } finally {
      setLoading(false);
    }
  }, [fromDate, toDate, showToast]);

  useEffect(() => {
    loadDistricts();
  }, [loadDistricts]);

  const filtered = districts.filter(
    (d) =>
      !search.trim() ||
      d.name.toLowerCase().includes(search.trim().toLowerCase()) ||
      d.code.toLowerCase().includes(search.trim().toLowerCase()) ||
      d.tamil_name.includes(search.trim())
  );

  const totals = filtered.reduce(
    (acc, d) => {
      acc.enq += d.customer_enquiries;
      acc.prt += d.partner_applications;
      acc.drv += d.driver_applications;
      acc.appPrt += d.approved_partners;
      acc.appDrv += d.approved_drivers;
      acc.declVeh += d.declared_vehicles;
      acc.onbVeh += d.onboarded_vehicles;
      acc.fu += d.pending_follow_ups;
      return acc;
    },
    { enq: 0, prt: 0, drv: 0, appPrt: 0, appDrv: 0, declVeh: 0, onbVeh: 0, fu: 0 }
  );

  const exportDistrictCsv = () => {
    const headers = [
      "District",
      "Code",
      "Office Type",
      "Customer Enquiries",
      "Partner Applications",
      "Approved Partners",
      "Declared Vehicles",
      "Onboarded Vehicles",
      "Driver Applications",
      "Approved Drivers",
      "Pending Follow-ups",
    ];
    const rows = filtered.map((d) => [
      d.name,
      d.code,
      d.office_type,
      d.customer_enquiries,
      d.partner_applications,
      d.approved_partners,
      d.declared_vehicles,
      d.onboarded_vehicles,
      d.driver_applications,
      d.approved_drivers,
      d.pending_follow_ups,
    ]);
    const csv =
      "\uFEFF" +
      [headers, ...rows]
        .map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(","))
        .join("\r\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "vtaxi-tamilnadu-38-districts.csv";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast("District report exported.");
  };

  return (
    <AdminLayout
      title="District-wise Reports"
      subtitle="Live performance across all 38 districts of Tamil Nadu"
      actions={
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <div className="relative w-60">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter district name or code…"
                className={`${adminInputCls} pl-8`}
              />
            </div>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="h-9 rounded-lg border border-slate-200 px-2.5 text-xs"
            />
            <span className="text-slate-400">to</span>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="h-9 rounded-lg border border-slate-200 px-2.5 text-xs"
            />
          </div>

          <button
            type="button"
            onClick={exportDistrictCsv}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5" />
            Export Districts CSV
          </button>
        </div>
      }
    >
      {loading ? (
        <TableSkeleton rows={10} cols={9} />
      ) : (
        <div className="rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500">
                <tr>
                  <th className="px-4 py-3">District ({filtered.length})</th>
                  <th className="px-3 py-3 text-right">Customer Enquiries</th>
                  <th className="px-3 py-3 text-right">Partner Apps</th>
                  <th className="px-3 py-3 text-right">Approved Partners</th>
                  <th className="px-3 py-3 text-right">Declared Vehicles</th>
                  <th className="px-3 py-3 text-right">Onboarded Vehicles</th>
                  <th className="px-3 py-3 text-right">Driver Apps</th>
                  <th className="px-3 py-3 text-right">Approved Drivers</th>
                  <th className="px-4 py-3 text-right">Pending Follow-ups</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((d) => (
                  <tr key={d.id} className="hover:bg-slate-50/80 transition">
                    <td className="px-4 py-2.5">
                      <div className="flex items-center gap-2">
                        <MapPin
                          className={`h-3.5 w-3.5 shrink-0 ${
                            d.office_type === "Corporate Office"
                              ? "text-crimson-600"
                              : "text-slate-400"
                          }`}
                        />
                        <div>
                          <p className="font-semibold text-navy-900">
                            {d.name}{" "}
                            <span className="font-normal text-slate-400">
                              ({d.code})
                            </span>
                          </p>
                          <p className="text-[10px] text-slate-500">
                            {d.tamil_name} · {d.office_type}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-right font-semibold tabular-nums">
                      {d.customer_enquiries}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums">
                      {d.partner_applications}
                    </td>
                    <td className="px-3 py-2.5 text-right text-emerald-700 font-semibold tabular-nums">
                      {d.approved_partners}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums">
                      {d.declared_vehicles}
                    </td>
                    <td className="px-3 py-2.5 text-right text-teal-700 font-semibold tabular-nums">
                      {d.onboarded_vehicles}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums">
                      {d.driver_applications}
                    </td>
                    <td className="px-3 py-2.5 text-right text-emerald-700 font-semibold tabular-nums">
                      {d.approved_drivers}
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums">
                      {d.pending_follow_ups > 0 ? (
                        <span className="inline-flex rounded-full bg-amber-50 border border-amber-200 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                          {d.pending_follow_ups}
                        </span>
                      ) : (
                        0
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="border-t-2 border-slate-200 bg-slate-50 font-bold text-navy-900">
                <tr>
                  <td className="px-4 py-3">Total ({filtered.length} districts)</td>
                  <td className="px-3 py-3 text-right tabular-nums">{totals.enq}</td>
                  <td className="px-3 py-3 text-right tabular-nums">{totals.prt}</td>
                  <td className="px-3 py-3 text-right tabular-nums">{totals.appPrt}</td>
                  <td className="px-3 py-3 text-right tabular-nums">{totals.declVeh}</td>
                  <td className="px-3 py-3 text-right tabular-nums">{totals.onbVeh}</td>
                  <td className="px-3 py-3 text-right tabular-nums">{totals.drv}</td>
                  <td className="px-3 py-3 text-right tabular-nums">{totals.appDrv}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{totals.fu}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}
    </AdminLayout>
  );
}
