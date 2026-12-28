"use client";

import React, { useEffect, useState } from "react";
import { loadSubContractsBook } from "@/app/(admin)/[companySlug]/actions";
import { EMPLOYMENT_CATEGORIES, WAGE_BASES } from "@/lib/employmentCategory";
import { friendlyPublicError, readApiJson } from "@/lib/publicErrors";

const FIELD = "w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white text-slate-900 min-h-10";
const LABEL = "block text-xs font-semibold text-slate-700 mb-1";

export default function ChangeCategoryForm({
  companySlug,
  employee,
  onSaved,
  onCancel,
}: {
  companySlug: string;
  employee: any;
  onSaved: () => void;
  onCancel: () => void;
}) {
  const [category, setCategory] = useState<string>(employee.employmentCategory || "");
  const [subContractId, setSubContractId] = useState<string>(employee.subContractId || "");
  const [wageBasis, setWageBasis] = useState<string>(employee.wageBasis || "MONTHLY");
  const [amount, setAmount] = useState("");
  const [divisorDays, setDivisorDays] = useState("26");
  const [parties, setParties] = useState<Array<{ id: string; name: string }>>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const isSub = category === "SUB_CONTRACTUAL";
  const nextBasis = isSub ? wageBasis : "MONTHLY";
  const payChanges = nextBasis !== (employee.wageBasis || "MONTHLY");
  const current = employee.subContract;
  const partyOptions =
    current && !parties.some((party) => party.id === current.id) ? [current, ...parties] : parties;

  useEffect(() => {
    if (!isSub) return;
    loadSubContractsBook(companySlug, { activeOnly: true })
      .then((data) => setParties(data.rows || []))
      .catch(() => setError("The contractor list could not be loaded."));
  }, [companySlug, isSub]);

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      const res = await fetch(`/api/admin/${companySlug}`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "CHANGE_EMPLOYEE_CATEGORY",
          employeeId: employee.id,
          employmentCategory: category,
          subContractId: isSub ? subContractId : null,
          wageBasis: nextBasis,
          ...(payChanges ? { basicRate: amount, divisorDays } : {}),
        }),
      });
      const data = await readApiJson(res);
      if (!res.ok) throw new Error(data.error || "The category could not be changed.");
      onSaved();
    } catch (err: any) {
      setError(friendlyPublicError(err.message || "The category could not be changed."));
      setSaving(false);
    }
  }

  return (
    <form onSubmit={save} className="col-span-2 rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-3">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label htmlFor="change-category" className={LABEL}>Employment category</label>
          <select id="change-category" required value={category} onChange={(e) => setCategory(e.target.value)} className={FIELD}>
            {EMPLOYMENT_CATEGORIES.map((item) => (
              <option key={item.value} value={item.value}>{item.label}</option>
            ))}
          </select>
        </div>

        {isSub ? (
          <>
            <div>
              <label htmlFor="change-party" className={LABEL}>Contractor (party name)</label>
              <select id="change-party" required value={subContractId} onChange={(e) => setSubContractId(e.target.value)} className={FIELD}>
                <option value="">Select party name</option>
                {partyOptions.map((party) => (
                  <option key={party.id} value={party.id}>{party.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="change-wage" className={LABEL}>Wage type</label>
              <select id="change-wage" required value={wageBasis} onChange={(e) => setWageBasis(e.target.value)} className={FIELD}>
                {WAGE_BASES.map((item) => (
                  <option key={item.value} value={item.value}>{item.label}</option>
                ))}
              </select>
            </div>
          </>
        ) : null}

        {payChanges ? (
          <>
            <div>
              <label htmlFor="change-amount" className={LABEL}>
                {nextBasis === "DAILY" ? "New daily wage (₹)" : "New monthly salary (₹)"}
              </label>
              <input id="change-amount" type="number" required min="0.01" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} className={FIELD} />
            </div>
            {nextBasis === "MONTHLY" ? (
              <div>
                <label htmlFor="change-divisor" className={LABEL}>Divisor days for full pay</label>
                <input id="change-divisor" type="number" required min="1" max="31" step="1" value={divisorDays} onChange={(e) => setDivisorDays(e.target.value)} className={FIELD} />
              </div>
            ) : null}
          </>
        ) : null}
      </div>

      <p className="text-xs text-slate-500">
        {payChanges
          ? `Pay changes from ${employee.wageBasis === "DAILY" ? "daily to monthly" : "monthly to daily"}, so a new amount is needed.`
          : "The salary stays the same."}
      </p>
      {error ? <p role="alert" className="text-sm text-red-700">{error}</p> : null}

      <div className="flex justify-end gap-2">
        <button type="button" onClick={onCancel} disabled={saving} className="px-4 py-2 text-xs font-bold rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800">
          Cancel
        </button>
        <button type="submit" disabled={saving} className="px-4 py-2 text-xs font-bold rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white">
          {saving ? "Saving..." : "Save category"}
        </button>
      </div>
    </form>
  );
}
