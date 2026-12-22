"use client";

import React, { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import HrmHeader from "@/components/admin/HrmHeader";
import IdCardPreviewModal from "@/components/admin/IdCardPreviewModal";
import { statusLabel } from "@/components/admin/SimpleGuide";
import { loadIdCardBook, loadReportPerson } from "../actions";
import { friendlyPublicError } from "@/lib/publicErrors";
import { defaultValidUpto, toIdCardPerson, type IdCardPerson } from "@/lib/idCard";
import { employmentCategoryLabel, wageBasisLabel } from "@/lib/employmentCategory";

export default function IdCardModulePage() {
  const params = useParams();
  const companySlug = params?.companySlug as string;
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [idCardPeople, setIdCardPeople] = useState<IdCardPerson[] | null>(null);
  const [idCardValidUpto, setIdCardValidUpto] = useState(defaultValidUpto());
  const [idCardBusy, setIdCardBusy] = useState("");

  function loadData(q = search) {
    setLoading(true);
    loadIdCardBook(companySlug, q)
      .then((data) => {
        setRows(data.rows || []);
        setError("");
      })
      .catch((err) => {
        setRows([]);
        setError(friendlyPublicError(err.message || "ID card list could not be loaded."));
      })
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    if (companySlug) loadData("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [companySlug]);

  async function openIdCard(row: any) {
    try {
      setIdCardBusy("Preparing ID card...");
      const detail = await loadReportPerson(companySlug, "employee", row.id);
      setIdCardPeople([toIdCardPerson({ ...row, ...detail }, idCardValidUpto)]);
    } catch (err: any) {
      alert(friendlyPublicError(err.message || "The ID card could not be prepared."));
    } finally {
      setIdCardBusy("");
    }
  }

  return (
    <div className="space-y-6">
      <HrmHeader companySlug={companySlug} activeTab="id-cards" />

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">ID Card</h1>
          <p className="text-sm text-slate-500">Employee records for ID card printing.</p>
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
          <div className="p-8 text-center text-slate-500 font-medium">Loading employee records...</div>
        ) : error ? (
          <div className="p-8 text-center text-red-700">{error}</div>
        ) : rows.length === 0 ? (
          <div className="p-8 text-center text-slate-500">No employee records found.</div>
        ) : (
          <div className="rounded-xl overflow-x-auto">
            <table className="w-full text-left text-sm text-slate-600">
              <thead className="sticky top-0 z-10 bg-slate-50 text-slate-700 font-semibold border-b border-slate-200 text-xs uppercase tracking-wider">
                <tr>
                  <th className="p-4 bg-slate-50">Employee no.</th>
                  <th className="p-4 bg-slate-50">Name</th>
                  <th className="p-4 bg-slate-50">Category</th>
                  <th className="p-4 bg-slate-50">Job</th>
                  <th className="p-4 bg-slate-50">Site</th>
                  <th className="p-4 bg-slate-50">Salary</th>
                  <th className="p-4 bg-slate-50">Aadhaar</th>
                  <th className="p-4 bg-slate-50">Stage</th>
                  <th className="p-4 text-right bg-slate-50 whitespace-nowrap">View ID card</th>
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
                    <td className="p-4 font-mono text-xs">{emp.aadhaarDisplay}</td>
                    <td className="p-4">
                      <span
                        className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-bold ${
                          emp.status === "ACTIVE"
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-slate-100 text-slate-700"
                        }`}
                      >
                        {statusLabel(emp.status)}
                      </span>
                    </td>
                    <td className="p-4 text-right">
                      <button
                        type="button"
                        disabled={Boolean(idCardBusy)}
                        onClick={() => openIdCard(emp)}
                        className="px-2.5 py-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 text-xs font-semibold rounded disabled:opacity-50"
                      >
                        View ID card
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {idCardPeople ? (
        <IdCardPreviewModal
          companySlug={companySlug}
          people={idCardPeople}
          validUpto={idCardValidUpto}
          busy={idCardBusy}
          onValidUptoChange={(value) => {
            setIdCardValidUpto(value);
            setIdCardPeople(idCardPeople.map((person) => ({ ...person, validUpto: value })));
          }}
          onBusyChange={setIdCardBusy}
          onClose={() => setIdCardPeople(null)}
        />
      ) : null}
    </div>
  );
}
