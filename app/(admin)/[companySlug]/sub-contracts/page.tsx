"use client";

import React, { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { Building2, Plus, Trash2, X } from "lucide-react";
import HrmHeader from "@/components/admin/HrmHeader";
import { loadSubContractsBook } from "../actions";
import { friendlyPublicError, readApiJson } from "@/lib/publicErrors";

const FIELD =
  "w-full px-3 py-2 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none bg-white";

const emptyForm = {
  id: "",
  name: "",
  contactName: "",
  mobile: "",
  email: "",
  gstin: "",
  address: "",
  remarks: "",
  active: true,
};

export default function SubContractsPage() {
  const params = useParams();
  const companySlug = params?.companySlug as string;
  const [company, setCompany] = useState<any>(null);
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [showModal, setShowModal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState(emptyForm);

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
        setError(friendlyPublicError(err.message || "Sub-contracts could not be loaded."));
      })
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    if (companySlug) loadData();
  }, [companySlug]);

  function openNew() {
    setForm(emptyForm);
    setShowModal(true);
  }

  function openEdit(row: any) {
    setForm({
      id: row.id,
      name: row.name || "",
      contactName: row.contactName || "",
      mobile: row.mobile || "",
      email: row.email || "",
      gstin: row.gstin || "",
      address: row.address || "",
      remarks: row.remarks || "",
      active: row.active !== false,
    });
    setShowModal(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!form.name.trim()) {
      alert("Please enter the party name.");
      return;
    }
    if (!/^\d{10}$/.test(form.mobile)) {
      alert("Please enter a valid 10-digit contact number.");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/${companySlug}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: form.id ? "UPDATE_SUB_CONTRACT" : "CREATE_SUB_CONTRACT",
          ...form,
        }),
      });
      const data = await readApiJson(res);
      if (!res.ok) throw new Error(data?.error || "Could not save.");
      setShowModal(false);
      loadData();
    } catch (err: any) {
      alert(friendlyPublicError(err.message || "Could not save."));
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    if (!confirm("Remove this sub-contract from the repository?")) return;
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
            Sub contracts
          </span>
          <h1 className="text-2xl font-bold text-slate-900 mt-2">Sub Contracts</h1>
          <p className="text-sm text-slate-500">
            Repository of contractor party names. Link these when registering a sub-contractual employee.
          </p>
          <p className="text-xs text-slate-400 mt-1">{companyName}</p>
        </div>
        <button
          type="button"
          onClick={openNew}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-700 hover:bg-blue-800 text-white text-[11px] font-bold rounded-lg"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden />
          Add sub-contract
        </button>
      </div>

      {loading ? (
        <div className="p-10 text-center text-slate-500 bg-white border border-slate-200 rounded-xl">Loading...</div>
      ) : error ? (
        <div className="p-6 text-red-700 bg-red-50 border border-red-200 rounded-xl">{error}</div>
      ) : (
        <div className="overflow-x-auto border border-slate-300 bg-white rounded-xl shadow-sm">
          <table className="min-w-[1000px] w-full text-left text-xs text-slate-800 border-collapse">
            <thead>
              <tr className="bg-slate-100">
                <th className="border border-slate-300 p-2 w-12 text-center">Sl.</th>
                <th className="border border-slate-300 p-2">Party Name</th>
                <th className="border border-slate-300 p-2">Contact Person</th>
                <th className="border border-slate-300 p-2">Contact No.</th>
                <th className="border border-slate-300 p-2">Email</th>
                <th className="border border-slate-300 p-2">GSTIN</th>
                <th className="border border-slate-300 p-2">Address</th>
                <th className="border border-slate-300 p-2">Status</th>
                <th className="border border-slate-300 p-2">Remarks</th>
                <th className="border border-slate-300 p-2 w-24 text-center">Action</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={10} className="border border-slate-300 p-8 text-center text-slate-400">
                    No party names yet. Add a contractor to use when registering sub-contractual employees.
                  </td>
                </tr>
              ) : (
                rows.map((row, i) => (
                  <tr key={row.id} className="hover:bg-blue-50/40">
                    <td className="border border-slate-300 p-2 text-center">{i + 1}</td>
                    <td className="border border-slate-300 p-2 font-semibold">{row.name}</td>
                    <td className="border border-slate-300 p-2">{row.contactName || "—"}</td>
                    <td className="border border-slate-300 p-2 font-mono">{row.mobile || "—"}</td>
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
                    <td className="border border-slate-300 p-2">{row.remarks || "—"}</td>
                    <td className="border border-slate-300 p-2 text-center whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openEdit(row)}
                        className="text-[10px] font-bold text-blue-700 hover:underline mr-2"
                      >
                        Edit
                      </button>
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

      {showModal ? (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-4">
          <div className="w-full sm:max-w-xl bg-white rounded-t-2xl sm:rounded-2xl shadow-xl max-h-[92dvh] overflow-y-auto">
            <div className="sticky top-0 bg-white border-b border-slate-200 px-4 py-3 flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900">
                {form.id ? "Edit sub-contract" : "Add sub-contract"}
              </h3>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center"
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSave} className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Party Name <span className="text-red-600">*</span>
                </label>
                <input
                  required
                  value={form.name}
                  onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                  className={FIELD}
                  placeholder="Contractor party name"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">Contact Person</label>
                <input
                  value={form.contactName}
                  onChange={(e) => setForm((f) => ({ ...f, contactName: e.target.value }))}
                  className={FIELD}
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Contact No. <span className="text-red-600">*</span>
                </label>
                <input
                  required
                  value={form.mobile}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, mobile: e.target.value.replace(/\D/g, "").slice(0, 10) }))
                  }
                  className={FIELD}
                  inputMode="numeric"
                  placeholder="10-digit mobile"
                  minLength={10}
                  maxLength={10}
                  pattern="[0-9]{10}"
                  title="Enter a 10-digit contact number"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">Email</label>
                <input
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                  className={FIELD}
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">GSTIN</label>
                <input
                  value={form.gstin}
                  onChange={(e) => setForm((f) => ({ ...f, gstin: e.target.value.toUpperCase() }))}
                  className={FIELD}
                />
              </div>
              <div className="sm:col-span-2">
                <label className="text-xs font-bold text-slate-700 block mb-1">Address</label>
                <textarea
                  rows={2}
                  value={form.address}
                  onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))}
                  className={FIELD}
                />
              </div>
              <div className="sm:col-span-2">
                <label className="text-xs font-bold text-slate-700 block mb-1">Remarks</label>
                <input
                  value={form.remarks}
                  onChange={(e) => setForm((f) => ({ ...f, remarks: e.target.value }))}
                  className={FIELD}
                />
              </div>
              <div className="sm:col-span-2">
                <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700">
                  <input
                    type="checkbox"
                    checked={form.active}
                    onChange={(e) => setForm((f) => ({ ...f, active: e.target.checked }))}
                  />
                  Active (shown when registering sub-contractual employees)
                </label>
              </div>
              <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 border border-slate-300 rounded-lg text-sm font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 bg-blue-700 hover:bg-blue-800 text-white rounded-lg text-sm font-bold disabled:opacity-50"
                >
                  {saving ? "Saving..." : "Save"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
