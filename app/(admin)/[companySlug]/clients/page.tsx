"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import { Contact, Download, Plus, Trash2, X } from "lucide-react";
import { loadClientDetailsBook } from "../actions";
import { friendlyPublicError, readApiJson } from "@/lib/publicErrors";
import { downloadClientDetailsExcel } from "@/lib/downloadClientDetailsExcel";
import {
  buildClientDepartments,
  prepareClientDetailsRows,
  type ClientDepartment,
  type ClientLocation,
  type ClientOfficer,
} from "@/lib/clientDetailsOrder";

const FIELD =
  "w-full px-3 py-2 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-indigo-500 focus:outline-none bg-white";
const CELL = "border border-slate-400 p-1.5";
const ADD_LINK = "mt-1 block text-[10px] font-bold text-indigo-700 hover:underline";

type Officer = ClientOfficer & { key: string };
type Location = ClientLocation & { key: string };

type DepartmentForm = {
  ids: string[];
  departmentName: string;
  locations: Location[];
  officers: Officer[];
};

const newKey = () => Math.random().toString(36).slice(2);
const newLocation = (): Location => ({ key: newKey(), location: "", officeAddress: "", websiteLink: "" });
const newOfficer = (): Officer => ({
  key: newKey(),
  officerName: "",
  designation: "",
  contactOfficial: "",
  contactPersonal: "",
  whatsappNumber: "",
  emailOfficial: "",
  emailPersonal: "",
  remarks: "",
});

const OFFICER_FIELDS: { name: keyof ClientOfficer; label: string; type?: string }[] = [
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
  const [form, setForm] = useState<DepartmentForm | null>(null);
  // Key of the officer or location just added, so the form opens or scrolls to it.
  const [focusKey, setFocusKey] = useState("");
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
    setFocusKey("");
    setForm({ ids: [], departmentName: "", locations: [newLocation()], officers: [newOfficer()] });
  }

  /** Opens the whole department, optionally with one more blank location or officer. */
  function openDepartment(department: ClientDepartment, add?: "location" | "officer") {
    const locations: Location[] = department.locations.map((entry) => ({ ...entry, key: newKey() }));
    const officers: Officer[] = department.officers.map(({ rowIds: _rowIds, ...entry }) => ({ ...entry, key: newKey() }));
    let added = "";
    if (add === "location") {
      const location = newLocation();
      locations.push(location);
      added = location.key;
    } else if (add === "officer") {
      const officer = newOfficer();
      officers.push(officer);
      added = officer.key;
    }
    setFocusKey(added);
    setForm({ ids: department.ids, departmentName: department.departmentName, locations, officers });
  }

  function patchLocation(key: string, changes: Partial<ClientLocation>) {
    setForm((f) => f && { ...f, locations: f.locations.map((l) => (l.key === key ? { ...l, ...changes } : l)) });
  }

  function patchOfficer(key: string, changes: Partial<ClientOfficer>) {
    setForm((f) => f && { ...f, officers: f.officers.map((o) => (o.key === key ? { ...o, ...changes } : o)) });
  }

  function addLocation() {
    const location = newLocation();
    setFocusKey(location.key);
    setForm((f) => f && { ...f, locations: [...f.locations, location] });
  }

  function addOfficer() {
    const officer = newOfficer();
    setFocusKey(officer.key);
    setForm((f) => f && { ...f, officers: [...f.officers, officer] });
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!form) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/${companySlug}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "SAVE_CLIENT_DEPARTMENT", ...form }),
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

  async function post(body: Record<string, unknown>) {
    const res = await fetch(`/api/admin/${companySlug}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await readApiJson(res);
    if (!res.ok) alert(friendlyPublicError(data?.error || "Could not delete."));
    return res.ok;
  }

  async function removeOfficer(officer: ClientDepartment["officers"][number]) {
    if (!confirm(`Delete officer ${officer.officerName || ""}?`)) return;
    if (await post({ action: "REMOVE_CLIENT_OFFICER", ids: officer.rowIds })) loadData();
  }

  async function removeDepartment(department: ClientDepartment) {
    if (!confirm(`Delete ${department.departmentName || "this entry"} and its locations?`)) return;
    for (const id of department.ids) {
      if (!(await post({ action: "DELETE_CLIENT_DETAIL", id }))) break;
    }
    loadData();
  }

  const companyName = company?.legalName || company?.shortName || "M/s. N.K. Enterprise";
  const displayRows = useMemo(() => prepareClientDetailsRows(rows), [rows]);
  const departments = useMemo(() => buildClientDepartments(displayRows), [displayRows]);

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
            Departments A–Z. Each department keeps its site locations and its officers as two separate lists.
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
            Add department
          </button>
        </div>
      </div>

      {loading ? (
        <div className="p-10 text-center text-slate-500 bg-white border border-slate-200 rounded-xl">Loading...</div>
      ) : error ? (
        <div className="p-6 text-red-700 bg-red-50 border border-red-200 rounded-xl">{error}</div>
      ) : (
        <div className="overflow-x-auto border border-slate-400 bg-white rounded-lg shadow-sm">
          <table className="min-w-[1800px] w-max text-[10px] text-slate-800 border-collapse">
            <thead>
              <tr className="bg-slate-100">
                {[
                  ["Sl. No.", "min-w-[48px]"],
                  ["Department Name", "min-w-[160px]"],
                  ["Site Locations", "min-w-[260px]"],
                  ["Officer Name", "min-w-[140px]"],
                  ["Designation", "min-w-[120px]"],
                  ["Contact Number (Official)", "min-w-[130px]"],
                  ["Contact Number (Personal)", "min-w-[130px]"],
                  ["WhatsApp Number", "min-w-[120px]"],
                  ["Email ID (Official)", "min-w-[160px]"],
                  ["Email ID (Personal)", "min-w-[160px]"],
                  ["Remarks", "min-w-[140px]"],
                  ["Action", "min-w-[88px]"],
                ].map(([label, width]) => (
                  <th key={label} className={`${CELL} text-center ${width}`}>
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            {departments.length === 0 ? (
              <tbody>
                <tr>
                  <td colSpan={12} className="border border-slate-400 p-8 text-center text-slate-400">
                    No clients yet. Add a department.
                  </td>
                </tr>
              </tbody>
            ) : (
              departments.map((department, departmentIndex) => {
                const officers = department.officers.length ? department.officers : [null];
                return (
                  <tbody key={department.ids[0]}>
                    {officers.map((officer, i) => (
                      <tr key={i} className="hover:bg-indigo-50/40">
                        {i === 0 ? (
                          <>
                            <td rowSpan={officers.length} className={`${CELL} text-center align-top`}>
                              {departmentIndex + 1}
                            </td>
                            <td rowSpan={officers.length} className={`${CELL} font-semibold align-top`}>
                              {department.departmentName || "—"}
                              <button type="button" onClick={() => openDepartment(department, "officer")} className={ADD_LINK}>
                                + Add officer
                              </button>
                            </td>
                            <td rowSpan={officers.length} className={`${CELL} align-top`}>
                              {department.locations.length === 0 ? "—" : null}
                              <ul className="space-y-1.5">
                                {department.locations.map((entry, n) => (
                                  <li key={n} className="max-w-[300px]">
                                    <span className="font-semibold">
                                      {department.locations.length > 1 ? `${n + 1}. ` : ""}
                                      {entry.location || "—"}
                                    </span>
                                    {entry.officeAddress ? <span className="block">{entry.officeAddress}</span> : null}
                                    {entry.websiteLink ? (
                                      <a
                                        href={entry.websiteLink.startsWith("http") ? entry.websiteLink : `https://${entry.websiteLink}`}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="block text-blue-700 hover:underline break-all"
                                      >
                                        {entry.websiteLink}
                                      </a>
                                    ) : null}
                                  </li>
                                ))}
                              </ul>
                              <button type="button" onClick={() => openDepartment(department, "location")} className={ADD_LINK}>
                                + Add location
                              </button>
                            </td>
                          </>
                        ) : null}
                        <td className={CELL}>{officer?.officerName || "—"}</td>
                        <td className={CELL}>{officer?.designation || "—"}</td>
                        <td className={`${CELL} font-mono whitespace-nowrap`}>{officer?.contactOfficial || "—"}</td>
                        <td className={`${CELL} font-mono whitespace-nowrap`}>{officer?.contactPersonal || "—"}</td>
                        <td className={`${CELL} font-mono whitespace-nowrap`}>{officer?.whatsappNumber || "—"}</td>
                        <td className={`${CELL} whitespace-nowrap`}>{officer?.emailOfficial || "—"}</td>
                        <td className={`${CELL} whitespace-nowrap`}>{officer?.emailPersonal || "—"}</td>
                        <td className={CELL}>{officer?.remarks || "—"}</td>
                        <td className={`${CELL} text-center whitespace-nowrap`}>
                          <button
                            type="button"
                            onClick={() => openDepartment(department)}
                            className="text-[10px] font-bold text-blue-700 hover:underline mr-2"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => void (officer ? removeOfficer(officer) : removeDepartment(department))}
                            className="inline-flex text-rose-600 hover:text-rose-800"
                            aria-label={officer ? "Delete officer" : "Delete department"}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                );
              })
            )}
          </table>
        </div>
      )}

      {form ? (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-4">
          <div className="w-full sm:max-w-2xl bg-white rounded-t-2xl sm:rounded-2xl shadow-xl max-h-[92dvh] overflow-y-auto">
            <div className="sticky top-0 z-10 bg-white border-b border-slate-200 px-4 py-3 flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900">
                {form.ids.length ? "Edit department" : "Add department"}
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
              <Field label="Department Name">
                <input
                  value={form.departmentName}
                  onChange={(e) => setForm({ ...form, departmentName: e.target.value })}
                  className={FIELD}
                />
              </Field>

              <section className="rounded-xl border-2 border-emerald-200 p-3 space-y-3">
                <h4 className="text-sm font-extrabold text-emerald-800">Site locations</h4>
                {form.locations.map((location, index) => (
                  <fieldset key={location.key} className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
                    <BlockHeader
                      title={`Location ${index + 1}`}
                      onRemove={() => setForm({ ...form, locations: form.locations.filter((l) => l.key !== location.key) })}
                    />
                    <Field label="Site Location / City / Town">
                      <input
                        autoFocus={focusKey === location.key}
                        value={location.location}
                        onChange={(e) => patchLocation(location.key, { location: e.target.value })}
                        className={FIELD}
                      />
                    </Field>
                    <Field label="Office address">
                      <textarea
                        rows={2}
                        value={location.officeAddress}
                        onChange={(e) => patchLocation(location.key, { officeAddress: e.target.value })}
                        className={FIELD}
                      />
                    </Field>
                    <Field label="Website Link">
                      <input
                        value={location.websiteLink}
                        onChange={(e) => patchLocation(location.key, { websiteLink: e.target.value })}
                        className={FIELD}
                        placeholder="https://..."
                      />
                    </Field>
                  </fieldset>
                ))}
                <button
                  type="button"
                  onClick={addLocation}
                  className="inline-flex items-center gap-1.5 px-3 py-2 border border-emerald-300 bg-emerald-50 text-emerald-800 rounded-lg text-xs font-bold"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden />
                  Add location
                </button>
              </section>

              <section className="rounded-xl border-2 border-indigo-200 p-3 space-y-3">
                <h4 className="text-sm font-extrabold text-indigo-800">Officers</h4>
                {form.officers.map((officer, index) => (
                  <fieldset key={officer.key} className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
                    <BlockHeader
                      title={`Officer ${index + 1}`}
                      onRemove={() => setForm({ ...form, officers: form.officers.filter((o) => o.key !== officer.key) })}
                    />
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {OFFICER_FIELDS.map((field) => (
                        <Field key={field.name} label={field.label}>
                          <input
                            type={field.type || "text"}
                            autoFocus={field.name === "officerName" && focusKey === officer.key}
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
                  onClick={addOfficer}
                  className="inline-flex items-center gap-1.5 px-3 py-2 border border-indigo-300 bg-indigo-50 text-indigo-800 rounded-lg text-xs font-bold"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden />
                  Add officer
                </button>
              </section>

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

function BlockHeader({ title, onRemove }: { title: string; onRemove: () => void }) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-xs font-extrabold uppercase tracking-wide text-indigo-700">{title}</span>
      <button type="button" onClick={onRemove} className="text-[11px] font-bold text-rose-600 hover:underline">
        Remove
      </button>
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
