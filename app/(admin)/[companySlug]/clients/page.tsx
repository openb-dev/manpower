"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import { Contact, Download, Plus, Trash2, X } from "lucide-react";
import { loadClientDetailsBook } from "../actions";
import { friendlyPublicError, readApiJson } from "@/lib/publicErrors";
import { downloadClientDetailsExcel } from "@/lib/downloadClientDetailsExcel";
import { groupClientDetails, prepareClientDetailsRows, sharedClientValue } from "@/lib/clientDetailsOrder";

const FIELD =
  "w-full px-3 py-2 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-indigo-500 focus:outline-none bg-white";
const CELL = "border border-slate-400 p-1.5";

const emptyOfficer = {
  key: "",
  id: "",
  officerName: "",
  designation: "",
  contactOfficial: "",
  contactPersonal: "",
  whatsappNumber: "",
  emailOfficial: "",
  emailPersonal: "",
  remarks: "",
};

type Officer = typeof emptyOfficer;

type GroupForm = {
  ids: string[];
  departmentName: string;
  location: string;
  officeAddress: string;
  websiteLink: string;
  officers: Officer[];
};

const newOfficer = (): Officer => ({ ...emptyOfficer, key: Math.random().toString(36).slice(2) });

const OFFICER_FIELDS: { name: Exclude<keyof Officer, "key" | "id">; label: string; type?: string }[] = [
  { name: "officerName", label: "Officer Name" },
  { name: "designation", label: "Designation" },
  { name: "contactOfficial", label: "Contact Number (Official)" },
  { name: "contactPersonal", label: "Contact Number (Personal)" },
  { name: "whatsappNumber", label: "WhatsApp Number" },
  { name: "emailOfficial", label: "Email ID (Official)", type: "email" },
  { name: "emailPersonal", label: "Email ID (Personal)", type: "email" },
  { name: "remarks", label: "Remarks" },
];

export default function ClientsDetailsPage() {
  const params = useParams();
  const companySlug = params?.companySlug as string;
  const [company, setCompany] = useState<any>(null);
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [form, setForm] = useState<GroupForm | null>(null);
  const [saving, setSaving] = useState(false);

  function loadData() {
    setLoading(true);
    loadClientDetailsBook(companySlug)
      .then((data) => {
        setCompany(data.company || null);
        setRows(data.rows || []);
        setError("");
      })
      .catch((err) => {
        setRows([]);
        setError(friendlyPublicError(err.message || "Clients details could not be loaded."));
      })
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    if (companySlug) loadData();
  }, [companySlug]);

  function openNew() {
    setForm({ ids: [], departmentName: "", location: "", officeAddress: "", websiteLink: "", officers: [newOfficer()] });
  }

  function openGroup(group: any[], addOfficer = false) {
    const officers: Officer[] = group.map((row) => {
      const officer = newOfficer();
      officer.id = row.id;
      for (const field of OFFICER_FIELDS) officer[field.name] = row[field.name] || "";
      return officer;
    });
    setForm({
      ids: group.map((row) => row.id),
      departmentName: group[0].departmentName || "",
      location: group[0].location || "",
      officeAddress: sharedClientValue(group, "officeAddress"),
      websiteLink: sharedClientValue(group, "websiteLink"),
      officers: addOfficer ? [...officers, newOfficer()] : officers,
    });
  }

  function patchOfficer(key: string, partial: Partial<Officer>) {
    setForm((f) => f && { ...f, officers: f.officers.map((o) => (o.key === key ? { ...o, ...partial } : o)) });
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!form) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/${companySlug}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "SAVE_CLIENT_GROUP", ...form }),
      });
      const data = await readApiJson(res);
      if (!res.ok) throw new Error(data?.error || "Could not save.");
      setForm(null);
      loadData();
    } catch (err: any) {
      alert(friendlyPublicError(err.message || "Could not save."));
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    if (!confirm("Delete this officer?")) return;
    const res = await fetch(`/api/admin/${companySlug}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "DELETE_CLIENT_DETAIL", id }),
    });
    const data = await readApiJson(res);
    if (!res.ok) {
      alert(friendlyPublicError(data?.error || "Could not delete."));
      return;
    }
    loadData();
  }

  const companyName = company?.legalName || company?.shortName || "M/s. N.K. Enterprise";
  const displayRows = useMemo(() => prepareClientDetailsRows(rows), [rows]);
  const groups = useMemo(() => groupClientDetails(displayRows), [displayRows]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <span className="inline-flex items-center gap-1.5 text-[11px] uppercase font-extrabold tracking-wider bg-indigo-50 text-indigo-700 border border-indigo-200 px-2 py-0.5 rounded-md">
            <Contact className="h-3.5 w-3.5" strokeWidth={2} aria-hidden />
            Clients details
          </span>
          <h1 className="text-2xl font-bold text-slate-900 mt-2">CLIENTS DETAILS</h1>
          <p className="text-sm text-slate-500">
            Departments A–Z. All officers of one department and site location are listed together.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void downloadClientDetailsExcel({ companyName, rows: displayRows })}
            disabled={!displayRows.length}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-bold rounded-lg disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" aria-hidden />
            Download Excel
          </button>
          <button
            type="button"
            onClick={openNew}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-indigo-700 hover:bg-indigo-800 text-white text-[11px] font-bold rounded-lg"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden />
            Add department / site
          </button>
        </div>
      </div>

      {loading ? (
        <div className="p-10 text-center text-slate-500 bg-white border border-slate-200 rounded-xl">Loading...</div>
      ) : error ? (
        <div className="p-6 text-red-700 bg-red-50 border border-red-200 rounded-xl">{error}</div>
      ) : (
        <div className="overflow-x-auto border border-slate-400 bg-white rounded-lg shadow-sm">
          <table className="min-w-[2200px] w-max text-[10px] text-slate-800 border-collapse">
            <thead>
              <tr className="bg-slate-100">
                {[
                  ["Sl. No.", "min-w-[48px]"],
                  ["Department Name", "min-w-[160px]"],
                  ["Site Location / City / Town", "min-w-[140px]"],
                  ["Officer Name", "min-w-[140px]"],
                  ["Designation", "min-w-[120px]"],
                  ["Contact Number (Official)", "min-w-[130px]"],
                  ["Contact Number (Personal)", "min-w-[130px]"],
                  ["WhatsApp Number", "min-w-[120px]"],
                  ["Email ID (Official)", "min-w-[160px]"],
                  ["Email ID (Personal)", "min-w-[160px]"],
                  ["Website Link", "min-w-[160px]"],
                  ["Office address", "min-w-[220px]"],
                  ["Remarks", "min-w-[140px]"],
                  ["Action", "min-w-[88px]"],
                ].map(([label, width]) => (
                  <th key={label} className={`${CELL} text-center ${width}`}>
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {groups.length === 0 ? (
                <tr>
                  <td colSpan={14} className="border border-slate-400 p-8 text-center text-slate-400">
                    No clients yet. Add a department / site.
                  </td>
                </tr>
              ) : (
                groups.map((group, groupIndex) => {
                  // One merged cell when every officer has the same value, otherwise one per officer.
                  const sameWebsite = group.every((r) => r.websiteLink === group[0].websiteLink);
                  const sameAddress = group.every((r) => r.officeAddress === group[0].officeAddress);
                  return group.map((row, i) => (
                    <tr key={row.id} className="hover:bg-indigo-50/40">
                      {i === 0 ? (
                        <>
                          <td rowSpan={group.length} className={`${CELL} text-center align-top`}>
                            {groupIndex + 1}
                          </td>
                          <td rowSpan={group.length} className={`${CELL} font-semibold align-top`}>
                            {row.departmentName || "—"}
                            <button
                              type="button"
                              onClick={() => openGroup(group, true)}
                              className="mt-1 block text-[10px] font-bold text-indigo-700 hover:underline"
                            >
                              + Add officer
                            </button>
                          </td>
                          <td rowSpan={group.length} className={`${CELL} align-top`}>
                            {row.location || "—"}
                          </td>
                        </>
                      ) : null}
                      <td className={CELL}>{row.officerName || "—"}</td>
                      <td className={CELL}>{row.designation || "—"}</td>
                      <td className={`${CELL} font-mono whitespace-nowrap`}>{row.contactOfficial || "—"}</td>
                      <td className={`${CELL} font-mono whitespace-nowrap`}>{row.contactPersonal || "—"}</td>
                      <td className={`${CELL} font-mono whitespace-nowrap`}>{row.whatsappNumber || "—"}</td>
                      <td className={`${CELL} whitespace-nowrap`}>{row.emailOfficial || "—"}</td>
                      <td className={`${CELL} whitespace-nowrap`}>{row.emailPersonal || "—"}</td>
                      {!sameWebsite || i === 0 ? (
                        <td rowSpan={sameWebsite ? group.length : 1} className={`${CELL} align-top`}>
                          {row.websiteLink ? (
                            <a
                              href={row.websiteLink.startsWith("http") ? row.websiteLink : `https://${row.websiteLink}`}
                              target="_blank"
                              rel="noreferrer"
                              className="text-blue-700 hover:underline break-all"
                            >
                              {row.websiteLink}
                            </a>
                          ) : (
                            "—"
                          )}
                        </td>
                      ) : null}
                      {!sameAddress || i === 0 ? (
                        <td rowSpan={sameAddress ? group.length : 1} className={`${CELL} align-top`}>
                          {row.officeAddress || "—"}
                        </td>
                      ) : null}
                      <td className={CELL}>{row.remarks || "—"}</td>
                      <td className={`${CELL} text-center whitespace-nowrap`}>
                        <button
                          type="button"
                          onClick={() => openGroup(group)}
                          className="text-[10px] font-bold text-blue-700 hover:underline mr-2"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDelete(row.id)}
                          className="inline-flex text-rose-600 hover:text-rose-800"
                          aria-label="Delete officer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  ));
                })
              )}
            </tbody>
          </table>
        </div>
      )}

      {form ? (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-4">
          <div className="w-full sm:max-w-2xl bg-white rounded-t-2xl sm:rounded-2xl shadow-xl max-h-[92dvh] overflow-y-auto">
            <div className="sticky top-0 bg-white border-b border-slate-200 px-4 py-3 flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900">
                {form.ids.length ? "Edit client detail" : "Add client detail"}
              </h3>
              <button
                type="button"
                onClick={() => setForm(null)}
                className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center"
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSave} className="p-4 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Field label="Department Name">
                  <input
                    value={form.departmentName}
                    onChange={(e) => setForm({ ...form, departmentName: e.target.value })}
                    className={FIELD}
                  />
                </Field>
                <Field label="Site Location / City / Town">
                  <input
                    value={form.location}
                    onChange={(e) => setForm({ ...form, location: e.target.value })}
                    className={FIELD}
                  />
                </Field>
                <div className="sm:col-span-2">
                  <Field label="Office address">
                    <textarea
                      rows={2}
                      value={form.officeAddress}
                      onChange={(e) => setForm({ ...form, officeAddress: e.target.value })}
                      className={FIELD}
                    />
                  </Field>
                </div>
                <div className="sm:col-span-2">
                  <Field label="Website Link">
                    <input
                      value={form.websiteLink}
                      onChange={(e) => setForm({ ...form, websiteLink: e.target.value })}
                      className={FIELD}
                      placeholder="https://..."
                    />
                  </Field>
                </div>
              </div>

              {form.officers.map((officer, index) => (
                <fieldset key={officer.key} className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-extrabold uppercase tracking-wide text-indigo-700">
                      Officer {index + 1}
                    </span>
                    {form.officers.length > 1 ? (
                      <button
                        type="button"
                        onClick={() => setForm({ ...form, officers: form.officers.filter((o) => o.key !== officer.key) })}
                        className="text-[11px] font-bold text-rose-600 hover:underline"
                      >
                        Remove
                      </button>
                    ) : null}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {OFFICER_FIELDS.map((field) => (
                      <Field key={field.name} label={field.label}>
                        <input
                          type={field.type || "text"}
                          required={field.name === "officerName" && form.officers.length > 1}
                          inputMode={field.name === "whatsappNumber" ? "numeric" : undefined}
                          value={officer[field.name]}
                          onChange={(e) =>
                            patchOfficer(officer.key, {
                              [field.name]:
                                field.name === "whatsappNumber"
                                  ? e.target.value.replace(/\D/g, "").slice(0, 10)
                                  : e.target.value,
                            })
                          }
                          className={FIELD}
                        />
                      </Field>
                    ))}
                  </div>
                </fieldset>
              ))}

              <button
                type="button"
                onClick={() => setForm({ ...form, officers: [...form.officers, newOfficer()] })}
                className="inline-flex items-center gap-1.5 px-3 py-2 border border-indigo-300 bg-indigo-50 text-indigo-800 rounded-lg text-xs font-bold"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden />
                Add another officer
              </button>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setForm(null)}
                  className="px-4 py-2 border border-slate-300 rounded-lg text-sm font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 bg-indigo-700 hover:bg-indigo-800 text-white rounded-lg text-sm font-bold disabled:opacity-50"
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

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="text-xs font-bold text-slate-700 block mb-1">{label}</label>
      {children}
    </div>
  );
}
