"use client";

import React, { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import HrmHeader from "@/components/admin/HrmHeader";
import PayslipModal from "@/components/admin/PayslipModal";
import { statusLabel } from "@/components/admin/SimpleGuide";
import { listPayslipEmployeeIds, loadMovementOrderBook, loadReportPerson } from "../actions";
import { friendlyPublicError } from "@/lib/publicErrors";
import { employmentCategoryLabel, wageBasisLabel } from "@/lib/employmentCategory";
import { isMonthKey } from "@/lib/payslip";

function thisMonth() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

export default function PayslipModulePage() {
  const params = useParams();
  const companySlug = params?.companySlug as string;
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [monthKey, setMonthKey] = useState(thisMonth);
  const [opened, setOpened] = useState<{ person: any; startIn: "form" | "slip" } | null>(null);
  const [created, setCreated] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);

  function loadData(q = search) {
    setLoading(true);
    loadMovementOrderBook(companySlug, q)
      .then((data) => {
        setRows(data.rows || []);
        setError("");
      })
      .catch((err) => {
        setRows([]);
        setError(friendlyPublicError(err.message || "Payslip list could not be loaded."));
      })
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    if (companySlug) loadData("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [companySlug]);

  useEffect(() => {
    let cancelled = false;
    setCreated(new Set());
    if (!companySlug) return;
    listPayslipEmployeeIds(companySlug, monthKey)
      .then((ids) => {
        if (!cancelled) setCreated(new Set(ids));
      })
      .catch((err: any) => {
        if (!cancelled) setError(friendlyPublicError(err.message || "Payslip list could not be loaded."));
      });
    return () => {
      cancelled = true;
    };
  }, [companySlug, monthKey]);

  async function openPayslip(row: any, startIn: "form" | "slip") {
    if (!isMonthKey(monthKey)) {
      alert("Please choose the month.");
      return;
    }
    try {
      setBusy(true);
      const detail = await loadReportPerson(companySlug, "employee", row.id);
      setOpened({ person: { ...row, ...detail }, startIn });
    } catch (err: any) {
      alert(friendlyPublicError(err.message || "The payslip could not be prepared."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <HrmHeader companySlug={companySlug} activeTab="payslips" />

      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Payslip</h1>
          <p className="text-sm text-slate-500">Choose the month, then create the pay slip of an employee.</p>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <label className="text-xs font-bold text-slate-700">
            Month
            <input
              type="month"
              value={monthKey}
              onChange={(e) => setMonthKey(e.target.value)}
              className="mt-1 block px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white min-h-10"
            />
          </label>
          <input
            type="search"
            placeholder="Type name, mobile or employee number..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && loadData()}
            className="px-3 py-2 text-sm border border-slate-300 rounded-lg w-full sm:w-64 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 min-h-10"
          />
          <button
            onClick={() => loadData()}
            className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-lg shadow-xs transition min-h-10"
          >
            Search
          </button>
        </div>
      </div>

      <div className="min-w-min bg-white rounded-xl shadow-sm border border-slate-200">
        {loading ? (
          <div className="p-8 text-center text-slate-500 font-medium">Loading employee records...</div>
        ) : error ? (
          <div className="p-8 text-center text-red-700">{error}</div>
        ) : rows.length === 0 ? (
          <div className="p-8 text-center text-slate-500">No employee records found.</div>
        ) : (
          <table className="w-full text-left text-sm text-slate-600">
            <thead className="sticky top-0 z-10 bg-slate-50 text-slate-700 font-semibold border-b border-slate-200 text-xs uppercase tracking-wider">
              <tr>
                {["Employee no.", "Name", "Category", "Job", "Site", "Salary", "UAN / ESIC", "Stage"].map((label) => (
                  <th key={label} className="p-4 bg-slate-50">{label}</th>
                ))}
                <th className="p-4 text-right bg-slate-50 whitespace-nowrap">Payslip</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((emp) => (
                <tr key={emp.id} className="hover:bg-slate-50/80 transition">
                  <td className="p-4 font-mono font-bold text-blue-600">{emp.employeeCode}</td>
                  <td className="p-4 font-semibold text-slate-900">
                    {emp.fullName}
                    <span className="block text-xs text-slate-400 font-normal">{emp.mobile}</span>
                  </td>
                  <td className="p-4">
                    <span className="inline-block px-2.5 py-0.5 rounded-full text-xs font-bold bg-indigo-50 text-indigo-800">
                      {employmentCategoryLabel(emp.employmentCategory)}
                    </span>
                    {emp.employmentCategory === "SUB_CONTRACTUAL" && emp.subContract?.name ? (
                      <span className="block text-[10px] text-slate-500 mt-0.5">
                        {emp.subContract.name}
                        {emp.wageBasis ? ` · ${wageBasisLabel(emp.wageBasis)}` : ""}
                      </span>
                    ) : null}
                  </td>
                  <td className="p-4">
                    <span className="font-medium text-slate-800">{emp.jobRole?.name}</span>
                    <span className="block text-xs text-slate-400">{emp.roleCategory?.name}</span>
                  </td>
                  <td className="p-4 text-xs font-medium text-slate-700">{emp.site?.name || "—"}</td>
                  <td className="p-4 font-mono">
                    ₹{Number(emp.basicRate || 0).toLocaleString()}
                    <span className="block text-[10px] text-slate-400">
                      {emp.wageBasis === "DAILY" ? "daily wage" : `/ ${emp.divisorDays || 26} days`}
                    </span>
                  </td>
                  <td className="p-4 font-mono text-xs">
                    {emp.uan || "—"}
                    <span className="block text-slate-400">{emp.esicNo || "—"}</span>
                  </td>
                  <td className="p-4">
                    <span
                      className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-bold ${
                        emp.status === "ACTIVE" ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-700"
                      }`}
                    >
                      {statusLabel(emp.status)}
                    </span>
                  </td>
                  <td className="p-4 text-right whitespace-nowrap">
                    {created.has(emp.id) ? (
                      <>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => openPayslip(emp, "slip")}
                          className="px-2.5 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-semibold rounded disabled:opacity-50"
                        >
                          View payslip
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => openPayslip(emp, "form")}
                          className="ml-2 text-xs font-bold text-blue-700 hover:underline disabled:opacity-50"
                        >
                          Edit
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => openPayslip(emp, "form")}
                        className="px-2.5 py-1 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded disabled:opacity-50"
                      >
                        Create payslip
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {opened ? (
        <PayslipModal
          companySlug={companySlug}
          person={opened.person}
          startIn={opened.startIn}
          monthKey={monthKey}
          onSaved={(id) => setCreated((ids) => new Set(ids).add(id))}
          onClose={() => setOpened(null)}
        />
      ) : null}
    </div>
  );
}
