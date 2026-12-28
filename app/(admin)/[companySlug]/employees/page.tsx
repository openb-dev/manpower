"use client";

import React, { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import dynamic from "next/dynamic";
import { statusLabel } from "@/components/admin/SimpleGuide";
import { loadEmployeeBook, loadReportPerson } from "../actions";
import { friendlyPublicError, readApiJson } from "@/lib/publicErrors";
import AttachedDocuments from "@/components/admin/AttachedDocuments";
import IdCardPreviewModal from "@/components/admin/IdCardPreviewModal";
import ChangeCategoryForm from "@/components/employees/ChangeCategoryForm";
import { printPaperFormPdf } from "@/lib/downloadPaperFormPdf";
import { defaultValidUpto, toIdCardPerson, type IdCardPerson } from "@/lib/idCard";
import { formatDateDmy } from "@/lib/applicantFormFields";
import {
  EMPLOYMENT_CATEGORIES,
  employmentCategoryLabel,
  wageBasisLabel,
} from "@/lib/employmentCategory";

const ApplicantPaperForm = dynamic(
  () => import("@/components/admin/ApplicantPaperForm").then((mod) => mod.ApplicantPaperForm),
  { ssr: false },
);

export default function EmployeeBookPage() {
  const params = useParams();
  const companySlug = params?.companySlug as string;

  const [employees, setEmployees] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [selectedEmployee, setSelectedEmployee] = useState<any | null>(null);
  const [canChangeCategory, setCanChangeCategory] = useState(false);
  const [changingCategory, setChangingCategory] = useState(false);
  const [listError, setListError] = useState("");
  const [printingForm, setPrintingForm] = useState(false);
  const [idCardPeople, setIdCardPeople] = useState<IdCardPerson[] | null>(null);
  const [idCardValidUpto, setIdCardValidUpto] = useState(defaultValidUpto());
  const [idCardBusy, setIdCardBusy] = useState("");

  function loadEmployees() {
    setLoading(true);
    loadEmployeeBook(companySlug, {
      search,
      employmentCategory: categoryFilter === "ALL" ? undefined : categoryFilter,
    })
      .then((data) => {
        setEmployees(data.items || []);
        setTotal(data.total || 0);
        setCanChangeCategory(Boolean(data.canChangeCategory));
        setListError("");
      })
      .catch((e: any) => {
        setEmployees([]);
        setTotal(0);
        setListError(e.message || "The employee book could not be loaded.");
      })
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    loadEmployees();
  }, [companySlug, categoryFilter]);

  async function handleSoftDelete(empId: string) {
    const reason = prompt("Why is this person leaving? Write a short reason.");
    if (!reason) return;

    try {
      const res = await fetch(`/api/admin/${companySlug}`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "SOFT_DELETE_EMPLOYEE",
          employeeId: empId,
          reason,
        }),
      });
      const data = await readApiJson(res);
      if (!res.ok) alert(friendlyPublicError(data.error || "This employee could not be updated."));
      else {
        alert("Done. This person is terminated.");
        loadEmployees();
      }
    } catch (e: any) {
      alert(friendlyPublicError(e.message || "This employee could not be updated."));
    }
  }

  async function openEmployee(emp: any) {
    setChangingCategory(false);
    setSelectedEmployee(emp);
    try {
      const detail = await loadReportPerson(companySlug, "employee", emp.id);
      setSelectedEmployee({
        ...emp,
        ...detail,
      });
    } catch (err: any) {
      alert(friendlyPublicError(err.message || "Could not open this employee form."));
    }
  }

  async function loadIdCardPeople(rows: any[], validUpto = idCardValidUpto) {
    const cards: IdCardPerson[] = [];
    for (let i = 0; i < rows.length; i += 1) {
      setIdCardBusy(`Preparing ID card ${i + 1} of ${rows.length}...`);
      const detail = await loadReportPerson(companySlug, "employee", rows[i].id);
      cards.push(toIdCardPerson({ ...rows[i], ...detail }, validUpto));
    }
    return cards;
  }

  async function openIdCards(rows: any[]) {
    if (!rows.length) {
      alert("No employees to print.");
      return;
    }
    try {
      const cards = await loadIdCardPeople(rows);
      setIdCardPeople(cards);
    } catch (err: any) {
      alert(friendlyPublicError(err.message || "The ID card could not be prepared."));
    } finally {
      setIdCardBusy("");
    }
  }

  return (
    <div className="space-y-6">
      <div className={selectedEmployee ? "print:hidden space-y-6" : "space-y-6"}>
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Employees</h1>
          <p className="text-sm text-slate-500">
            People who work for this company.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <input
            type="search"
            placeholder="Type name, mobile or employee number..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && loadEmployees()}
            className="px-3 py-2 text-sm border border-slate-300 rounded-lg w-full sm:w-64 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 min-h-10"
          />
          <button
            onClick={loadEmployees}
            className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-lg shadow-xs transition"
          >
            Search
          </button>
          <button
            type="button"
            disabled={!employees.length || Boolean(idCardBusy)}
            onClick={() => openIdCards(employees.filter((emp) => emp.status === "ACTIVE"))}
            className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-sm font-semibold rounded-lg shadow-xs transition"
          >
            {idCardBusy || "Print ID cards"}
          </button>
        </div>
      </div>

      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-2">
        <button
          type="button"
          onClick={() => setCategoryFilter("ALL")}
          className={`px-3 py-1.5 text-xs font-semibold rounded-md transition ${
            categoryFilter === "ALL" ? "bg-indigo-600 text-white" : "text-slate-600 hover:bg-slate-200"
          }`}
        >
          All categories
        </button>
        {EMPLOYMENT_CATEGORIES.map((c) => (
          <button
            key={c.value}
            type="button"
            onClick={() => setCategoryFilter(c.value)}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition ${
              categoryFilter === c.value
                ? "bg-indigo-600 text-white"
                : "text-slate-600 hover:bg-slate-200"
            }`}
          >
            {c.label}
          </button>
        ))}
      </div>

      <div className="min-w-min bg-white rounded-xl shadow-sm border border-slate-200">
        {loading ? (
          <div className="p-8 text-center text-slate-500 font-medium">Loading employee records...</div>
        ) : employees.length === 0 ? (
          <div className="p-8 text-center text-slate-500">
            {listError || "No employee records found."}
          </div>
        ) : (
          <div className="rounded-xl">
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
                  <th className="p-4 text-right bg-slate-50">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {employees.map((emp) => (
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
                    <td className="p-4 text-xs font-medium text-slate-700">
                      {emp.site?.name || "—"}
                    </td>
                    <td className="p-4 font-mono">
                      ₹{Number(emp.basicRate || 0).toLocaleString()}
                      <span className="block text-[10px] text-slate-400">
                        {emp.wageBasis === "DAILY"
                          ? "daily wage"
                          : `/ ${emp.divisorDays || 26} days`}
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
                    <td className="p-4 text-right space-x-2">
                      <button
                        onClick={() => openEmployee(emp)}
                        className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold rounded"
                      >
                        View
                      </button>
                      {emp.status === "ACTIVE" && (
                        <button
                          onClick={() => handleSoftDelete(emp.id)}
                          className="px-2.5 py-1 bg-red-50 hover:bg-red-100 text-red-600 text-xs font-semibold rounded"
                        >
                          Terminate
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      </div>

      {/* PROFILE DRAWER / MODAL */}
      {selectedEmployee && (
        <div className="fixed inset-0 z-50 bg-black/50 print:static print:bg-white print:p-0 print:overflow-visible print:block">
          <div className="fixed left-1/2 top-1/2 z-[51] flex h-[min(92dvh,56rem)] w-[min(56rem,calc(100vw-1.5rem))] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-xl bg-white shadow-xl print:static print:left-auto print:top-auto print:h-auto print:w-full print:max-w-none print:translate-x-0 print:translate-y-0 print:rounded-none print:shadow-none print:overflow-visible">
            <div className="shrink-0 flex items-center justify-between border-b border-slate-200 px-6 py-4 bg-white no-print">
              <div>
                <span className="text-xs font-mono font-bold text-blue-600">{selectedEmployee.employeeCode}</span>
                <h2 className="text-xl font-bold text-slate-900">{selectedEmployee.fullName}</h2>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={Boolean(idCardBusy)}
                  onClick={() => openIdCards([selectedEmployee])}
                  className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-lg disabled:opacity-50"
                >
                  ID card
                </button>
                <button
                  type="button"
                  disabled={printingForm}
                  onClick={async () => {
                    setPrintingForm(true);
                    try {
                      await printPaperFormPdf(selectedEmployee, { slug: companySlug });
                    } catch (err: any) {
                      alert(friendlyPublicError(err.message || "The paper form could not be printed."));
                    } finally {
                      setPrintingForm(false);
                    }
                  }}
                  className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-lg disabled:opacity-50"
                >
                  {printingForm ? "Opening print..." : "Print paper form"}
                </button>
                <button
                  onClick={() => setSelectedEmployee(null)}
                  className="text-slate-400 hover:text-slate-700 text-lg font-bold"
                >
                  ✕
                </button>
              </div>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto p-6 print:overflow-visible print:p-0">
              <ApplicantPaperForm person={selectedEmployee} company={{ slug: companySlug }} />

              <div className="grid grid-cols-2 gap-3 text-sm mt-6 no-print">
                <div>
                  <span className="text-xs text-slate-400 block">Category</span>
                  <span className="font-semibold text-slate-800">
                    {employmentCategoryLabel(selectedEmployee.employmentCategory)}
                    {selectedEmployee.employmentCategory === "SUB_CONTRACTUAL" &&
                    selectedEmployee.subContract?.name
                      ? ` · ${selectedEmployee.subContract.name}`
                      : ""}
                    {selectedEmployee.employmentCategory === "SUB_CONTRACTUAL" &&
                    selectedEmployee.wageBasis
                      ? ` · ${wageBasisLabel(selectedEmployee.wageBasis)}`
                      : ""}
                  </span>
                  {canChangeCategory && !changingCategory ? (
                    <button
                      type="button"
                      onClick={() => setChangingCategory(true)}
                      className="ml-2 text-xs font-bold text-blue-600 hover:underline"
                    >
                      Change category
                    </button>
                  ) : null}
                </div>
                <div>
                  <span className="text-xs text-slate-400 block">Mobile</span>
                  <span className="font-semibold text-slate-800">{selectedEmployee.mobile}</span>
                </div>
                {changingCategory ? (
                  <ChangeCategoryForm
                    key={selectedEmployee.id}
                    companySlug={companySlug}
                    employee={selectedEmployee}
                    onCancel={() => setChangingCategory(false)}
                    onSaved={() => {
                      loadEmployees();
                      void openEmployee(selectedEmployee);
                    }}
                  />
                ) : null}
                <div>
                  <span className="text-xs text-slate-400 block">Aadhaar</span>
                  <span className="font-semibold text-slate-800">{selectedEmployee.aadhaarDisplay}</span>
                </div>
                <div>
                  <span className="text-xs text-slate-400 block">PAN</span>
                  <span className="font-semibold text-slate-800">{selectedEmployee.pan || "N/A"}</span>
                </div>
                <div>
                  <span className="text-xs text-slate-400 block">UAN / PF</span>
                  <span className="font-semibold text-slate-800">{selectedEmployee.uan || "N/A"}</span>
                </div>
                <div>
                  <span className="text-xs text-slate-400 block">ESIC IP</span>
                  <span className="font-semibold text-slate-800">{selectedEmployee.esicNo || "N/A"}</span>
                </div>
                <div>
                  <span className="text-xs text-slate-400 block">Bank Account</span>
                  <span className="font-semibold text-slate-800">{selectedEmployee.bankAccountNo || "N/A"}</span>
                </div>
                <div>
                  <span className="text-xs text-slate-400 block">Bank IFSC</span>
                  <span className="font-semibold text-slate-800">{selectedEmployee.bankIfsc || "N/A"}</span>
                </div>
                <div>
                  <span className="text-xs text-slate-400 block">Joining Date</span>
                  <span className="font-semibold text-slate-800">
                    {formatDateDmy(selectedEmployee.joiningDate)}
                  </span>
                </div>
                <div className="col-span-2">
                  <span className="text-xs text-slate-400 block">Duty site</span>
                  <span className="font-semibold text-slate-800">
                    {selectedEmployee.site?.name || selectedEmployee.formData?.shortlistSiteName || "—"}
                  </span>
                </div>
              </div>

              <div className="mt-6 no-print">
                <AttachedDocuments person={selectedEmployee} />
              </div>
            </div>

            <div className="shrink-0 border-t border-slate-200 bg-slate-50 px-6 py-3 flex justify-end no-print">
              <button
                type="button"
                onClick={() => setSelectedEmployee(null)}
                className="px-4 py-2 text-xs font-bold rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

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
