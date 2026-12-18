"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Building2, Plus, Trash2 } from "lucide-react";
import HrmHeader from "@/components/admin/HrmHeader";
import { loadSubContractsBook } from "../actions";
import { friendlyPublicError, readApiJson } from "@/lib/publicErrors";

export default function SubContractsPage() {
  const params = useParams();
  const companySlug = params?.companySlug as string;
  const [company, setCompany] = useState<any>(null);
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  function loadData() {
    setLoading(true);
    loadSubContractsBook(companySlug)
      .then((data) => {
        setCompany(data.company || null);
        setRows(data.rows || []);
        setError("");
      })
      .catch((err) => {
        setRows([]);
        setError(friendlyPublicError(err.message || "Sub-contractors could not be loaded."));
      })
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    if (companySlug) loadData();
  }, [companySlug]);

  async function handleDelete(id: string) {
    if (!confirm("Remove this sub-contractor from the list?")) return;
    const res = await fetch(`/api/admin/${companySlug}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "DELETE_SUB_CONTRACT", id }),
    });
    const data = await readApiJson(res);
    if (!res.ok) {
      alert(friendlyPublicError(data?.error || "Could not delete."));
      return;
    }
    loadData();
  }

  const companyName = company?.legalName || company?.shortName || "Company";

  return (
    <div className="space-y-5">
      <HrmHeader companySlug={companySlug} activeTab="sub-contracts" />
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <span className="inline-flex items-center gap-1.5 text-[11px] uppercase font-extrabold tracking-wider bg-blue-50 text-blue-700 border border-blue-200 px-2 py-0.5 rounded-md">
            <Building2 className="h-3.5 w-3.5" strokeWidth={2} aria-hidden />
            Sub-contractor
          </span>
          <h1 className="text-2xl font-bold text-slate-900 mt-2">Sub-Contractors</h1>
          <p className="text-sm text-slate-500">
            Parties registered from the application form. Used when making a sub-contractual employee.
          </p>
          <p className="text-xs text-slate-400 mt-1">{companyName}</p>
        </div>
        <Link
          href={`/apply/${companySlug}?fill=admin`}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-700 hover:bg-blue-800 text-white text-[11px] font-bold rounded-lg"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden />
          Add via application form
        </Link>
      </div>

      {loading ? (
        <div className="p-10 text-center text-slate-500 bg-white border border-slate-200 rounded-xl">Loading...</div>
      ) : error ? (
        <div className="p-6 text-red-700 bg-red-50 border border-red-200 rounded-xl">{error}</div>
      ) : (
        <div className="border border-slate-300 bg-white rounded-xl shadow-sm">
          <table className="min-w-[960px] w-full text-left text-xs text-slate-800 border-collapse">
            <thead className="sticky top-0 z-10">
              <tr className="bg-slate-100">
                <th className="border border-slate-300 p-2 w-12 text-center bg-slate-100">Sl.</th>
                <th className="border border-slate-300 p-2 bg-slate-100">Party Name</th>
                <th className="border border-slate-300 p-2 bg-slate-100">Contact Person</th>
                <th className="border border-slate-300 p-2 bg-slate-100">Contact No. 1</th>
                <th className="border border-slate-300 p-2 bg-slate-100">Contact No. 2</th>
                <th className="border border-slate-300 p-2 bg-slate-100">Email</th>
                <th className="border border-slate-300 p-2 bg-slate-100">GSTIN</th>
                <th className="border border-slate-300 p-2 bg-slate-100">Address</th>
                <th className="border border-slate-300 p-2 bg-slate-100">Status</th>
                <th className="border border-slate-300 p-2 w-20 text-center bg-slate-100">Action</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={10} className="border border-slate-300 p-8 text-center text-slate-400">
                    No sub-contractors yet. Add one from the application form (Sub-Contractor).
                  </td>
                </tr>
              ) : (
                rows.map((row, i) => (
                  <tr key={row.id} className="hover:bg-blue-50/40">
                    <td className="border border-slate-300 p-2 text-center">{i + 1}</td>
                    <td className="border border-slate-300 p-2 font-semibold">{row.name}</td>
                    <td className="border border-slate-300 p-2">{row.contactName || "—"}</td>
                    <td className="border border-slate-300 p-2 font-mono">{row.mobile || "—"}</td>
                    <td className="border border-slate-300 p-2 font-mono">{row.mobile2 || "—"}</td>
                    <td className="border border-slate-300 p-2">{row.email || "—"}</td>
                    <td className="border border-slate-300 p-2 font-mono">{row.gstin || "—"}</td>
                    <td className="border border-slate-300 p-2">{row.address || "—"}</td>
                    <td className="border border-slate-300 p-2">
                      {row.active ? (
                        <span className="text-emerald-700 font-bold">Active</span>
                      ) : (
                        <span className="text-slate-400 font-bold">Inactive</span>
                      )}
                    </td>
                    <td className="border border-slate-300 p-2 text-center">
                      <button
                        type="button"
                        onClick={() => void handleDelete(row.id)}
                        className="inline-flex text-rose-600 hover:text-rose-800"
                        aria-label="Delete"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
