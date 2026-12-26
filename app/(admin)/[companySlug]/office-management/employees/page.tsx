"use client";

import React, { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import OfficeAdminHeader from "@/components/admin/OfficeAdminHeader";
import { statusLabel } from "@/components/admin/SimpleGuide";
import { loadOfficeEmployeeBook } from "../../actions";
import { friendlyPublicError } from "@/lib/publicErrors";
import { formatDateDmy } from "@/lib/applicantFormFields";

export default function OfficeEmployeeDetailsPage() {
  const params = useParams();
  const companySlug = params?.companySlug as string;
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");

  function loadData(q = search) {
    setLoading(true);
    loadOfficeEmployeeBook(companySlug, q)
      .then((data) => {
        setRows(data.rows || []);
        setError("");
      })
      .catch((err) => {
        setRows([]);
        setError(friendlyPublicError(err.message || "The employee list could not be loaded."));
      })
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    if (companySlug) loadData("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [companySlug]);

  return (
    <div className="space-y-6">
      <OfficeAdminHeader companySlug={companySlug} activeTab="employees" />

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Employee Details</h1>
          <p className="text-sm text-slate-500">Employees on the office register.</p>
        </div>
        <div className="flex items-center gap-2">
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
            className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-lg shadow-xs transition"
          >
            Search
          </button>
        </div>
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-slate-200">
        {loading ? (
          <div className="p-8 text-center text-slate-500 font-medium">Loading employees...</div>
        ) : error ? (
          <div className="p-8 text-center text-red-700">{error}</div>
        ) : rows.length === 0 ? (
          <div className="p-8 text-center text-slate-500">No employees found.</div>
        ) : (
          <div className="rounded-xl overflow-x-auto">
            <table className="w-full text-left text-sm text-slate-600">
              <thead className="bg-slate-50 text-slate-700 font-semibold border-b border-slate-200 text-xs uppercase tracking-wider">
                <tr>
                  <th className="p-4">Employee no.</th>
                  <th className="p-4">Name</th>
                  <th className="p-4">Job</th>
                  <th className="p-4">Site</th>
                  <th className="p-4">Joined</th>
                  <th className="p-4">Stage</th>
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
                      <span className="font-medium text-slate-800">{emp.jobRole?.name || "—"}</span>
                      <span className="block text-xs text-slate-400">{emp.roleCategory?.name}</span>
                    </td>
                    <td className="p-4 text-xs font-medium text-slate-700">{emp.site?.name || "—"}</td>
                    <td className="p-4 text-xs">{formatDateDmy(emp.joiningDate, "—")}</td>
                    <td className="p-4">
                      <span className="inline-block px-2.5 py-0.5 rounded-full text-xs font-bold bg-slate-100 text-slate-700">
                        {statusLabel(emp.status)}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
