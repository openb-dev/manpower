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
const ADD_LINK = "mt-1 block text-[10px] font-bold text-indigo-700 hover:underline";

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

type Site = {
  key: string;
  location: string;
  officeAddress: string;
  websiteLink: string;
  officers: Officer[];
};

type DepartmentForm = {
  ids: string[];
  departmentName: string;
  sites: Site[];
};

const newKey = () => Math.random().toString(36).slice(2);
const newOfficer = (): Officer => ({ ...emptyOfficer, key: newKey() });
const newSite = (): Site => ({ key: newKey(), location: "", officeAddress: "", websiteLink: "", officers: [newOfficer()] });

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

function toSite(rows: any[]): Site {
  return {
    key: newKey(),
    location: rows[0].location || "",
    officeAddress: sharedClientValue(rows, "officeAddress"),
    websiteLink: sharedClientValue(rows, "websiteLink"),
    officers: rows.map((row) => {
      const officer = newOfficer();
      officer.id = row.id;
      for (const field of OFFICER_FIELDS) officer[field.name] = row[field.name] || "";
      return officer;
    }),
  };
}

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
    setForm({ ids: [], departmentName: "", sites: [newSite()] });
  }

  /** Opens the whole department, optionally with a new location or a new officer at one location. */
  function openDepartment(department: any[][], add?: "location" | number) {
    const sites = department.map(toSite);
    let added = "";
    if (add === "location") {
      const site = newSite();
      sites.push(site);
      added = site.key;
    } else if (add !== undefined) {
      const officer = newOfficer();
      sites[add].officers.push(officer);
      added = officer.key;
    }
    setFocusKey(added);
    setForm({
      ids: department.flat().map((row) => row.id),
      departmentName: department[0][0].departmentName || "",
      sites,
    });
  }

  function patchSite(siteKey: string, change: (site: Site) => Site) {
    setForm((f) => f && { ...f, sites: f.sites.map((s) => (s.key === siteKey ? change(s) : s)) });
  }

  function addOfficer(siteKey: string) {
    const officer = newOfficer();
    setFocusKey(officer.key);
    patchSite(siteKey, (site) => ({ ...site, officers: [...site.officers, officer] }));
  }

  function addSite() {
    const site = newSite();
    setFocusKey(site.key);
    setForm((f) => f && { ...f, sites: [...f.sites, site] });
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
  const departments = useMemo(() => groupClientDetails(displayRows), [displayRows]);
  const officerCount = form ? form.sites.reduce((count, site) => count + site.officers.length, 0) : 0;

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
            Departments A–Z. Each department can have several site locations, and each location several officers.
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
              {departments.length === 0 ? (
                <tr>
                  <td colSpan={14} className="border border-slate-400 p-8 text-center text-slate-400">
                    No clients yet. Add a department.
                  </td>
                </tr>
              ) : (
                departments.map((department, departmentIndex) => {
                  const departmentSize = department.flat().length;
                  return department.map((officers, siteIndex) => {
                    // One merged cell when every officer at the site has the same value, otherwise one per officer.
                    const sameWebsite = officers.every((r) => r.websiteLink === officers[0].websiteLink);
                    const sameAddress = officers.every((r) => r.officeAddress === officers[0].officeAddress);
                    return officers.map((row, i) => (
                      <tr key={row.id} className="hover:bg-indigo-50/40">
                        {siteIndex === 0 && i === 0 ? (
                          <>
                            <td rowSpan={departmentSize} className={`${CELL} text-center align-top`}>
                              {departmentIndex + 1}
                            </td>
                            <td rowSpan={departmentSize} className={`${CELL} font-semibold align-top`}>
                              {row.departmentName || "—"}
                              <button type="button" onClick={() => openDepartment(department, "location")} className={ADD_LINK}>
                                + Add location
                              </button>
                            </td>
                          </>
                        ) : null}
                        {i === 0 ? (
                          <td rowSpan={officers.length} className={`${CELL} align-top`}>
                            {row.location || "—"}
                            <button type="button" onClick={() => openDepartment(department, siteIndex)} className={ADD_LINK}>
                              + Add officer
                            </button>
                          </td>
                        ) : null}
                        <td className={CELL}>{row.officerName || "—"}</td>
                        <td className={CELL}>{row.designation || "—"}</td>
                        <td className={`${CELL} font-mono whitespace-nowrap`}>{row.contactOfficial || "—"}</td>
                        <td className={`${CELL} font-mono whitespace-nowrap`}>{row.contactPersonal || "—"}</td>
                        <td className={`${CELL} font-mono whitespace-nowrap`}>{row.whatsappNumber || "—"}</td>
                        <td className={`${CELL} whitespace-nowrap`}>{row.emailOfficial || "—"}</td>
                        <td className={`${CELL} whitespace-nowrap`}>{row.emailPersonal || "—"}</td>
                        {!sameWebsite || i === 0 ? (
                          <td rowSpan={sameWebsite ? officers.length : 1} className={`${CELL} align-top`}>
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
                          <td rowSpan={sameAddress ? officers.length : 1} className={`${CELL} align-top`}>
                            {row.officeAddress || "—"}
                          </td>
                        ) : null}
                        <td className={CELL}>{row.remarks || "—"}</td>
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
                            onClick={() => void handleDelete(row.id)}
                            className="inline-flex text-rose-600 hover:text-rose-800"
                            aria-label="Delete officer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    ));
                  });
                })
              )}
            </tbody>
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

              {form.sites.map((site, siteIndex) => (
                <section key={site.key} className="rounded-xl border-2 border-indigo-200 p-3 space-y-3">
                  <BlockHeader
                    title={`Location ${siteIndex + 1}`}
                    onRemove={
                      form.sites.length > 1
                        ? () => setForm({ ...form, sites: form.sites.filter((s) => s.key !== site.key) })
                        : undefined
                    }
                  />
                  <Field label="Site Location / City / Town">
                    <input
                      autoFocus={focusKey === site.key}
                      required={form.sites.length > 1}
                      value={site.location}
                      onChange={(e) => patchSite(site.key, (s) => ({ ...s, location: e.target.value }))}
                      className={FIELD}
                    />
                  </Field>
                  <Field label="Office address">
                    <textarea
                      rows={2}
                      value={site.officeAddress}
                      onChange={(e) => patchSite(site.key, (s) => ({ ...s, officeAddress: e.target.value }))}
                      className={FIELD}
                    />
                  </Field>
                  <Field label="Website Link">
                    <input
                      value={site.websiteLink}
                      onChange={(e) => patchSite(site.key, (s) => ({ ...s, websiteLink: e.target.value }))}
                      className={FIELD}
                      placeholder="https://..."
                    />
                  </Field>

                  {site.officers.map((officer, index) => (
                    <fieldset key={officer.key} className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
                      <BlockHeader
                        title={`Officer ${index + 1}`}
                        onRemove={
                          site.officers.length > 1
                            ? () =>
                                patchSite(site.key, (s) => ({
                                  ...s,
                                  officers: s.officers.filter((o) => o.key !== officer.key),
                                }))
                            : undefined
                        }
                      />
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {OFFICER_FIELDS.map((field) => (
                          <Field key={field.name} label={field.label}>
                            <input
                              type={field.type || "text"}
                              autoFocus={field.name === "officerName" && focusKey === officer.key}
                              required={field.name === "officerName" && !officer.id && officerCount > 1}
                              inputMode={field.name === "whatsappNumber" ? "numeric" : undefined}
                              value={officer[field.name]}
                              onChange={(e) => {
                                const value =
                                  field.name === "whatsappNumber"
                                    ? e.target.value.replace(/\D/g, "").slice(0, 10)
                                    : e.target.value;
                                patchSite(site.key, (s) => ({
                                  ...s,
                                  officers: s.officers.map((o) =>
                                    o.key === officer.key ? { ...o, [field.name]: value } : o,
                                  ),
                                }));
                              }}
                              className={FIELD}
                            />
                          </Field>
                        ))}
                      </div>
                    </fieldset>
                  ))}

                  <button
                    type="button"
                    onClick={() => addOfficer(site.key)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 border border-indigo-300 bg-indigo-50 text-indigo-800 rounded-lg text-xs font-bold"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden />
                    Add another officer
                  </button>
                </section>
              ))}

              <button
                type="button"
                onClick={addSite}
                className="inline-flex items-center gap-1.5 px-3 py-2 border border-emerald-300 bg-emerald-50 text-emerald-800 rounded-lg text-xs font-bold"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden />
                Add another location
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

function BlockHeader({ title, onRemove }: { title: string; onRemove?: () => void }) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-xs font-extrabold uppercase tracking-wide text-indigo-700">{title}</span>
      {onRemove ? (
        <button type="button" onClick={onRemove} className="text-[11px] font-bold text-rose-600 hover:underline">
          Remove
        </button>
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
