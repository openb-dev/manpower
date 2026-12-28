"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Download, Landmark, Pencil, Plus, X } from "lucide-react";
import { loadCrmBook } from "../actions";
import { friendlyPublicError, readApiJson } from "@/lib/publicErrors";
import { formatDateDmy, maskDmyInput } from "@/lib/applicantFormFields";
import {
  downloadEmdRegisterExcel,
  emdIssueDdNo as emdDdOf,
  emdIssueFdNo as emdFdOf,
  emdMaturityDdNo as emdMatDdOf,
  emdMaturityFdNo as emdMatFdOf,
  emdReleaseDdNo as emdRelDdOf,
  emdReleaseFdNo as emdRelFdOf,
  emdTotals,
} from "@/lib/downloadEmdRegisterExcel";
import { downloadEmdRegisterPdf } from "@/lib/downloadRegisterPdf";
import { workKindLabel } from "@/lib/workList";
import { currentFinancialYear } from "@/lib/financialYear";
import { isWorkReceived } from "@/lib/workReceived";

const FIELD =
  "w-full px-3 py-2 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-amber-500 focus:outline-none bg-white";
const SHEET =
  "w-full min-w-[76px] h-8 px-1 border-0 bg-transparent text-[11px] focus:outline-none focus:bg-amber-50 focus:ring-1 focus:ring-amber-500";

const EMD_STATUS_OPTIONS = [
  { value: "SUBMITTED", label: "Submitted" },
  { value: "HELD", label: "Held" },
  { value: "RELEASED", label: "Released" },
  { value: "FORFEITED", label: "Forfeited" },
  { value: "ADJUSTED", label: "Adjusted" },
];

const EMD_MODE_OPTIONS = [
  { value: "DEMAND_DRAFT", label: "Demand Draft" },
  { value: "FD", label: "Fixed Deposit" },
  { value: "BANK_GUARANTEE", label: "Bank Guarantee" },
  { value: "ONLINE", label: "Online" },
  { value: "OTHER", label: "Other" },
];

function moneyCell(value: unknown) {
  if (value == null || value === "") return "—";
  const n = Number(value);
  if (Number.isNaN(n)) return "—";
  return n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function DateTextInput({
  value,
  onChange,
  className = FIELD,
}: {
  value: string;
  onChange: (value: string) => void;
  className?: string;
}) {
  return (
    <input
      type="text"
      inputMode="numeric"
      autoComplete="off"
      placeholder="dd-mm-yyyy"
      value={value}
      onChange={(e) => onChange(maskDmyInput(e.target.value))}
      className={className}
    />
  );
}

type Contract = any;

type EmdForm = {
  id: string;
  clientName: string;
  workLocation: string;
  contractType: string;
  workName: string;
  departmentName: string;
  tenderNo: string;
  tenderOpening: string;
  estimateCost: string;
  tenderAmount: string;
  favouring: string;
  emdRegdSerialNo: string;
  emdFdNo: string;
  emdInstrumentNo: string;
  emdDate: string;
  emdAmount: string;
  emdBankName: string;
  emdMaturityFdNo: string;
  emdMaturityInstrumentNo: string;
  emdMaturityDate: string;
  emdMaturityAmount: string;
  emdReleaseFdNo: string;
  emdRefundRef: string;
  emdRefundDate: string;
  emdReleaseAmount: string;
  makeAgency: string;
  applicantAgency: string;
  emdRemark: string;
  emdStatus: string;
  emdPercent: string;
  emdMode: string;
};

const emptyForm = (): EmdForm => ({
  id: "",
  clientName: "",
  workLocation: "",
  contractType: "A",
  workName: "",
  departmentName: "",
  tenderNo: "",
  tenderOpening: "",
  estimateCost: "",
  tenderAmount: "",
  favouring: "",
  emdRegdSerialNo: "",
  emdFdNo: "",
  emdInstrumentNo: "",
  emdDate: "",
  emdAmount: "",
  emdBankName: "",
  emdMaturityFdNo: "",
  emdMaturityInstrumentNo: "",
  emdMaturityDate: "",
  emdMaturityAmount: "",
  emdReleaseFdNo: "",
  emdRefundRef: "",
  emdRefundDate: "",
  emdReleaseAmount: "",
  makeAgency: "",
  applicantAgency: "",
  emdRemark: "",
  emdStatus: "SUBMITTED",
  emdPercent: "",
  emdMode: "DEMAND_DRAFT",
});

export default function EmdRegisterPage() {
  const params = useParams();
  const companySlug = params?.companySlug as string;
  const [company, setCompany] = useState<any>(null);
  const [contracts, setContracts] = useState<Contract[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [showModal, setShowModal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [receivingId, setReceivingId] = useState("");
  const [editingContract, setEditingContract] = useState<Contract | null>(null);
  const [form, setForm] = useState<EmdForm>(emptyForm());

  const companyLabel = company?.legalName || company?.shortName || "M/s N.K. Enterprise";

  const emdRows = useMemo(() => {
    return contracts
      .slice()
      .sort((a, b) =>
        String(a.emdDate || a.createdAt || "").localeCompare(String(b.emdDate || b.createdAt || "")),
      );
  }, [contracts]);

  function loadData() {
    setLoading(true);
    loadCrmBook(companySlug)
      .then((data) => {
        setCompany(data.company || null);
        setContracts(data.contracts || []);
        setError("");
      })
      .catch((err) => {
        setContracts([]);
        setError(friendlyPublicError(err.message || "EMD Register could not be loaded."));
      })
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    if (companySlug) loadData();
  }, [companySlug]);

  function patchForm(patch: Partial<EmdForm>) {
    setForm((prev) => ({ ...prev, ...patch }));
  }

  function openNew() {
    setEditingContract(null);
    setForm(emptyForm());
    setShowModal(true);
  }

  function openEdit(c: Contract) {
    setEditingContract(c);
    setForm({
      id: c.id,
      clientName: c.clientName || "",
      workLocation: c.workLocation || "",
      contractType: c.contractType || "A",
      workName: c.workName || "",
      departmentName: c.departmentName || "",
      tenderNo: c.tenderNo || "",
      tenderOpening: formatDateDmy(c.tenderOpening, ""),
      estimateCost: c.estimateCost != null ? String(c.estimateCost) : "",
      tenderAmount: c.tenderAmount != null ? String(c.tenderAmount) : "",
      favouring: c.favouring || "",
      emdRegdSerialNo: c.emdRegdSerialNo || "",
      emdFdNo: c.emdFdNo || "",
      emdInstrumentNo: c.emdInstrumentNo || "",
      emdDate: formatDateDmy(c.emdDate, ""),
      emdAmount: c.emdAmount != null ? String(c.emdAmount) : "",
      emdBankName: c.emdBankName || "",
      emdMaturityFdNo: c.emdMaturityFdNo || "",
      emdMaturityInstrumentNo: c.emdMaturityInstrumentNo || "",
      emdMaturityDate: formatDateDmy(c.emdMaturityDate, ""),
      emdMaturityAmount: c.emdMaturityAmount != null ? String(c.emdMaturityAmount) : "",
      emdReleaseFdNo: c.emdReleaseFdNo || "",
      emdRefundRef: c.emdRefundRef || "",
      emdRefundDate: formatDateDmy(c.emdRefundDate, ""),
      emdReleaseAmount: c.emdReleaseAmount != null ? String(c.emdReleaseAmount) : "",
      makeAgency: c.makeAgency || c.agencyName || "",
      applicantAgency: c.applicantAgency || c.applicantAccount || "",
      emdRemark: c.emdRemark || "",
      emdStatus: c.emdStatus || "SUBMITTED",
      emdPercent: c.emdPercent != null ? String(c.emdPercent) : "",
      emdMode: c.emdMode || "DEMAND_DRAFT",
    });
    setShowModal(true);
  }

  function toggleRow(id: string) {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  function toggleAll(rows: Contract[]) {
    const ids = rows.map((r) => r.id);
    const all = ids.length > 0 && ids.every((id) => selectedIds.includes(id));
    setSelectedIds(all ? [] : ids);
  }

  function requireSelected(rows: Contract[]) {
    const picked = rows.filter((r) => selectedIds.includes(r.id));
    if (!picked.length) {
      alert("Select at least one EMD row to download.");
      return null;
    }
    return picked;
  }

  async function setWorkReceived(c: Contract, received: boolean) {
    if (!received && !confirm("Mark this work as not received? It will be removed from the Work Register and stay here.")) return;
    setReceivingId(c.id);
    try {
      const res = await fetch(`/api/admin/${companySlug}`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "SET_WORK_RECEIVED", id: c.id, received }),
      });
      const data = await readApiJson(res);
      if (!res.ok) throw new Error(data?.error || "This could not be saved.");
      setContracts((prev) => prev.map((row) => (row.id === c.id ? { ...row, workStatus: data.workStatus } : row)));
    } catch (err: any) {
      alert(friendlyPublicError(err.message || "This could not be saved."));
    } finally {
      setReceivingId("");
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!form.workName.trim() && !form.clientName.trim()) {
      alert("Enter Name Of Work or client name.");
      return;
    }
    const isEdit = Boolean(editingContract?.id);
    const c = editingContract || {};
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/${companySlug}`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: isEdit ? "UPDATE_CONTRACT" : "CREATE_CONTRACT",
          id: isEdit ? editingContract!.id : undefined,
          clientName: form.clientName || c.clientName || form.workName || "EMD Entry",
          workLocation: form.workLocation || c.workLocation || null,
          departmentName: form.departmentName || c.departmentName || null,
          contractType: form.contractType || c.contractType || "A",
          workName: form.workName || c.workName || null,
          agreementNo: c.agreementNo || null,
          workStatus: c.workStatus || "TENDER_EMD",
          tenderNo: form.tenderNo || null,
          tenderOpening: form.tenderOpening || null,
          estimateCost: form.estimateCost || null,
          tenderAmount: form.tenderAmount || null,
          emdAmount: form.emdAmount || null,
          emdPercent: form.emdPercent || null,
          emdMode: form.emdMode,
          emdInstrumentNo: form.emdInstrumentNo || null,
          emdFdNo: form.emdFdNo || null,
          emdDate: form.emdDate || null,
          emdBankName: form.emdBankName || null,
          emdStatus: form.emdStatus,
          emdRefundDate: form.emdRefundDate || null,
          emdRefundRef: form.emdRefundRef || null,
          emdRegdSerialNo: form.emdRegdSerialNo || null,
          favouring: form.favouring || null,
          emdMaturityDate: form.emdMaturityDate || null,
          emdMaturityInstrumentNo: form.emdMaturityInstrumentNo || null,
          emdMaturityFdNo: form.emdMaturityFdNo || null,
          emdMaturityAmount: form.emdMaturityAmount || null,
          emdReleaseFdNo: form.emdReleaseFdNo || null,
          emdReleaseAmount: form.emdReleaseAmount || null,
          emdEstimateDetails: c.emdEstimateDetails || null,
          agencyName: form.makeAgency || c.agencyName || null,
          applicantAccount: form.applicantAgency || c.applicantAccount || null,
          makeAgency: form.makeAgency || null,
          applicantAgency: form.applicantAgency || null,
          emdRemark: form.emdRemark || null,
          pgRemark: c.pgRemark || null,
          pgTenderDetails: c.pgTenderDetails || null,
          pgAmount: c.pgAmount ?? null,
          pgPercent: c.pgPercent ?? null,
          pgMode: c.pgMode || null,
          pgInstrumentNo: c.pgInstrumentNo || null,
          pgFdNo: c.pgFdNo || null,
          pgBgNo: c.pgBgNo || null,
          pgBankName: c.pgBankName || null,
          pgDate: c.pgDate || null,
          pgExpiryDate: c.pgExpiryDate || null,
          pgClaimDate: c.pgClaimDate || null,
          pgStatus: c.pgStatus || null,
          pgReleaseDate: c.pgReleaseDate || null,
          pgReleaseRef: c.pgReleaseRef || null,
          pgRegdSerialNo: c.pgRegdSerialNo || null,
          pgMaturityInstrumentNo: c.pgMaturityInstrumentNo || null,
          pgMaturityAmount: c.pgMaturityAmount ?? null,
          pgReleaseAmount: c.pgReleaseAmount ?? null,
          pgMaturityFdNo: c.pgMaturityFdNo || null,
          pgMaturityBgNo: c.pgMaturityBgNo || null,
          pgReleaseFdNo: c.pgReleaseFdNo || null,
          pgReleaseBgNo: c.pgReleaseBgNo || null,
          regRef: c.regRef || null,
          workingDays: c.workingDays || null,
          awardedDate: c.awardedDate || null,
          pgLetterStatus: c.pgLetterStatus || null,
          workOrderStatus: c.workOrderStatus || null,
          workPayments: c.workPayments || [],
          measurementBookNo: c.measurementBookNo || null,
          lccNo: c.lccNo || null,
          startAgreement: c.startAgreement || null,
          startActual: c.startActual || null,
          completionAgreement: c.completionAgreement || null,
          completionActual: c.completionActual || null,
          billNumber: c.billNumber || null,
          billDate: c.billDate || null,
          grossAmount: c.grossAmount ?? null,
          securityDeposit: c.securityDeposit ?? null,
          incomeTaxTds: c.incomeTaxTds ?? null,
          gstRecovery: c.gstRecovery ?? null,
          labourCess: c.labourCess ?? null,
          waterCharge: c.waterCharge ?? null,
          esiPfDeduction: c.esiPfDeduction ?? null,
          withheldAmount: c.withheldAmount ?? null,
          otherRecovery: c.otherRecovery ?? null,
          totalDeductions: c.totalDeductions ?? null,
          netAmount: c.netAmount ?? null,
          voucherNumber: c.voucherNumber || null,
          bankReceivedDate: c.bankReceivedDate || null,
          reimburseDate: c.reimburseDate || null,
          otherDetails: c.otherDetails || null,
          remarks: c.remarks || null,
          ...(isEdit ? {} : { financialYear: currentFinancialYear() }),
        }),
      });
      const data = await readApiJson(res);
      if (!res.ok) throw new Error(data?.error || "EMD entry could not be saved.");
      setShowModal(false);
      setEditingContract(null);
      loadData();
    } catch (err: any) {
      alert(friendlyPublicError(err.message || "EMD entry could not be saved."));
    } finally {
      setSaving(false);
    }
  }

  const pickedCount = emdRows.filter((r) => selectedIds.includes(r.id)).length;
  const totals = emdTotals(emdRows);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <span className="inline-flex items-center gap-1.5 text-[11px] uppercase font-extrabold tracking-wider bg-amber-50 text-amber-800 border border-amber-200 px-2 py-0.5 rounded-md">
            <Landmark className="h-3.5 w-3.5" strokeWidth={2} aria-hidden />
            EMD Register
          </span>
          <h1 className="text-2xl font-bold text-slate-900 mt-2">EMD Register</h1>
          <p className="text-sm text-slate-500">
            Pre-contract earnest money — issue, maturity and release. Enter every EMD here; choose Yes under Work received to show that work in the Work Register.
          </p>
          <p className="text-xs text-slate-400 mt-1">
            <Link href={`/${companySlug}/dashboard`} className="font-semibold text-blue-700 hover:underline">
              Dashboard
            </Link>
            <span className="mx-1">·</span>
            <Link href={`/${companySlug}/work-list`} className="font-semibold text-blue-700 hover:underline">
              Work Index
            </Link>
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={openNew}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-amber-700 hover:bg-amber-800 text-white text-[11px] font-bold rounded-lg"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden />
            New EMD Entry
          </button>
          <button
            type="button"
            onClick={() => {
              const picked = requireSelected(emdRows);
              if (!picked) return;
              void downloadEmdRegisterExcel({ companyName: companyLabel, rows: picked });
            }}
            disabled={!pickedCount}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-bold rounded-lg disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" aria-hidden />
            Download Excel
          </button>
          <button
            type="button"
            onClick={() => {
              const picked = requireSelected(emdRows);
              if (!picked) return;
              void downloadEmdRegisterPdf({ companyName: companyLabel, rows: picked });
            }}
            disabled={!pickedCount}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-slate-800 hover:bg-slate-900 text-white text-[11px] font-bold rounded-lg disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" aria-hidden />
            Download PDF
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-3.5 shadow-sm">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Works</div>
          <div className="text-2xl font-black text-slate-900 mt-0.5">{emdRows.length}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3.5 shadow-sm">
          <div className="text-[11px] font-bold uppercase tracking-wider text-amber-600">EMD Total</div>
          <div className="text-xl font-black text-amber-700 mt-0.5">₹{totals.issue.toLocaleString("en-IN")}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3.5 shadow-sm">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Selected</div>
          <div className="text-2xl font-black text-slate-900 mt-0.5">{pickedCount}</div>
        </div>
      </div>

      {loading ? (
        <div className="p-10 text-center text-slate-500 bg-white border border-slate-200 rounded-xl">Loading EMD Register...</div>
      ) : error ? (
        <div className="p-6 text-red-700 bg-red-50 border border-red-200 rounded-xl">{error}</div>
      ) : (
        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
          <div className="px-5 py-3.5 bg-amber-50/60 border-b border-amber-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-black text-slate-900">EMD Register ( {companyLabel} )</h3>
              <p className="text-[11px] text-amber-800">
                Same columns as the office EMD Register: issue, maturity and release with FD No. and DD No.
              </p>
            </div>
            <button
              type="button"
              onClick={() => toggleAll(emdRows)}
              disabled={!emdRows.length}
              className="px-3 py-1.5 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-[11px] font-bold rounded-lg disabled:opacity-50"
            >
              {emdRows.length && emdRows.every((r) => selectedIds.includes(r.id)) ? "Deselect all" : "Select all"}
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="min-w-[2400px] w-max text-left text-[10px] text-slate-800 border-collapse">
              <thead className="bg-slate-100 text-slate-800 font-bold">
                <tr>
                  <th rowSpan={2} className="border border-slate-300 p-1.5 text-center align-middle w-8">
                    <input
                      type="checkbox"
                      checked={emdRows.length > 0 && emdRows.every((r) => selectedIds.includes(r.id))}
                      onChange={() => toggleAll(emdRows)}
                      aria-label="Select all"
                    />
                  </th>
                  <th rowSpan={2} className="border border-slate-300 p-1.5 text-center align-middle whitespace-nowrap">SL NO.</th>
                  <th rowSpan={2} className="border border-slate-300 p-1.5 text-center align-middle whitespace-nowrap">Reg Sl No</th>
                  <th rowSpan={2} className="border border-slate-300 p-1.5 text-center align-middle">Department / Division</th>
                  <th rowSpan={2} className="border border-slate-300 p-1.5 text-center align-middle">NIT No.</th>
                  <th rowSpan={2} className="border border-slate-300 p-1.5 text-center align-middle min-w-[180px]">Name of Work</th>
                  <th rowSpan={2} className="border border-slate-300 p-1.5 text-center align-middle">Work received?</th>
                  <th rowSpan={2} className="border border-slate-300 p-1.5 text-center align-middle">Kind</th>
                  <th rowSpan={2} className="border border-slate-300 p-1.5 text-center align-middle">Estimate Cost</th>
                  <th rowSpan={2} className="border border-slate-300 p-1.5 text-center align-middle">Tender Amount</th>
                  <th rowSpan={2} className="border border-slate-300 p-1.5 text-center align-middle">Favouring</th>
                  <th colSpan={5} className="border border-slate-300 p-1.5 text-center">EMD issue Details</th>
                  <th colSpan={4} className="border border-slate-300 p-1.5 text-center">
                    EMD Maturity details
                    <br />
                    (As per Agreement)
                  </th>
                  <th colSpan={4} className="border border-slate-300 p-1.5 text-center">
                    EMD Release details
                    <br />
                    (As per Actual)
                  </th>
                  <th rowSpan={2} className="border border-slate-300 p-1.5 text-center align-middle">Make Agency</th>
                  <th rowSpan={2} className="border border-slate-300 p-1.5 text-center align-middle">Applicant Agency</th>
                  <th rowSpan={2} className="border border-slate-300 p-1.5 text-center align-middle">Remark/Status</th>
                  <th rowSpan={2} className="border border-slate-300 p-1.5 text-center align-middle">Edit</th>
                </tr>
                <tr>
                  <th className="border border-slate-300 p-1.5 text-center">FD No.</th>
                  <th className="border border-slate-300 p-1.5 text-center">DD No.</th>
                  <th className="border border-slate-300 p-1.5 text-center">Date</th>
                  <th className="border border-slate-300 p-1.5 text-center">Amount</th>
                  <th className="border border-slate-300 p-1.5 text-center">Bank Name</th>
                  <th className="border border-slate-300 p-1.5 text-center">FD No.</th>
                  <th className="border border-slate-300 p-1.5 text-center">DD No.</th>
                  <th className="border border-slate-300 p-1.5 text-center">Date</th>
                  <th className="border border-slate-300 p-1.5 text-center">Amount</th>
                  <th className="border border-slate-300 p-1.5 text-center">FD No.</th>
                  <th className="border border-slate-300 p-1.5 text-center">DD No.</th>
                  <th className="border border-slate-300 p-1.5 text-center">Date</th>
                  <th className="border border-slate-300 p-1.5 text-center">Amount</th>
                </tr>
              </thead>
              <tbody>
                {emdRows.length === 0 ? (
                  <tr>
                    <td colSpan={28} className="border border-slate-300 p-8 text-center text-slate-500">
                      No EMD entries yet. Click &quot;New EMD Entry&quot; to create one, or add a work in Work Index and edit EMD here.
                    </td>
                  </tr>
                ) : (
                  emdRows.map((c, index) => (
                    <tr key={c.id} className="hover:bg-amber-50/40">
                      <td className="border border-slate-300 p-1.5 text-center">
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(c.id)}
                          onChange={() => toggleRow(c.id)}
                          aria-label={`Select ${c.workName || "EMD"}`}
                        />
                      </td>
                      <td className="border border-slate-300 p-1.5 text-center font-mono">{index + 1}</td>
                      <td className="border border-slate-300 p-1.5 text-center font-mono">{c.emdRegdSerialNo || "—"}</td>
                      <td className="border border-slate-300 p-1.5">{c.departmentName || "—"}</td>
                      <td className="border border-slate-300 p-1.5 font-mono">{c.tenderNo || "—"}</td>
                      <td className="border border-slate-300 p-1.5 min-w-[180px]">{c.workName || "—"}</td>
                      <td className="border border-slate-300 p-1.5 text-center">
                        <select
                          value={isWorkReceived(c) ? "YES" : "NO"}
                          disabled={receivingId === c.id}
                          onChange={(e) => void setWorkReceived(c, e.target.value === "YES")}
                          aria-label={`Work received: ${c.workName || c.clientName || "EMD"}`}
                          className={`px-2 py-1 rounded border text-[11px] font-bold disabled:opacity-50 ${
                            isWorkReceived(c)
                              ? "bg-emerald-50 border-emerald-300 text-emerald-800"
                              : "bg-white border-slate-300 text-slate-600"
                          }`}
                        >
                          <option value="NO">No</option>
                          <option value="YES">Yes</option>
                        </select>
                      </td>
                      <td className="border border-slate-300 p-1.5 whitespace-nowrap">{workKindLabel(c.contractType)}</td>
                      <td className="border border-slate-300 p-1.5 text-right font-mono">{moneyCell(c.estimateCost)}</td>
                      <td className="border border-slate-300 p-1.5 text-right font-mono">{moneyCell(c.tenderAmount)}</td>
                      <td className="border border-slate-300 p-1.5">{c.favouring || "—"}</td>
                      <td className="border border-slate-300 p-1.5 font-mono">{emdFdOf(c) || "—"}</td>
                      <td className="border border-slate-300 p-1.5 font-mono">{emdDdOf(c) || "—"}</td>
                      <td className="border border-slate-300 p-1.5 whitespace-nowrap">{c.emdDate ? formatDateDmy(c.emdDate) : "—"}</td>
                      <td className="border border-slate-300 p-1.5 text-right font-mono">{moneyCell(c.emdAmount)}</td>
                      <td className="border border-slate-300 p-1.5">{c.emdBankName || "—"}</td>
                      <td className="border border-slate-300 p-1.5 font-mono">{emdMatFdOf(c) || "—"}</td>
                      <td className="border border-slate-300 p-1.5 font-mono">{emdMatDdOf(c) || "—"}</td>
                      <td className="border border-slate-300 p-1.5 whitespace-nowrap">{c.emdMaturityDate ? formatDateDmy(c.emdMaturityDate) : "—"}</td>
                      <td className="border border-slate-300 p-1.5 text-right font-mono">{moneyCell(c.emdMaturityAmount)}</td>
                      <td className="border border-slate-300 p-1.5 font-mono">{emdRelFdOf(c) || "—"}</td>
                      <td className="border border-slate-300 p-1.5 font-mono">{emdRelDdOf(c) || "—"}</td>
                      <td className="border border-slate-300 p-1.5 whitespace-nowrap">{c.emdRefundDate ? formatDateDmy(c.emdRefundDate) : "—"}</td>
                      <td className="border border-slate-300 p-1.5 text-right font-mono">{moneyCell(c.emdReleaseAmount)}</td>
                      <td className="border border-slate-300 p-1.5">{c.makeAgency || c.agencyName || "—"}</td>
                      <td className="border border-slate-300 p-1.5">{c.applicantAgency || c.applicantAccount || "—"}</td>
                      <td className="border border-slate-300 p-1.5">
                        {c.emdRemark || c.remarks || (c.emdStatus ? String(c.emdStatus).replace(/_/g, " ") : "—")}
                      </td>
                      <td className="border border-slate-300 p-1.5 text-center whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => openEdit(c)}
                          className="inline-flex items-center gap-1 px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded text-[11px]"
                        >
                          <Pencil className="h-3 w-3" aria-hidden />
                          Edit
                        </button>
                      </td>
                    </tr>
                  ))
                )}
                {emdRows.length ? (
                  <>
                  <tr className="bg-slate-50 font-bold">
                    <td className="border border-slate-300 p-1.5" colSpan={11} />
                    <td className="border border-slate-300 p-1.5 text-right" colSpan={3}>EMD Issue Total</td>
                    <td className="border border-slate-300 p-1.5 text-right font-mono">{moneyCell(totals.issue)}</td>
                    <td className="border border-slate-300 p-1.5" />
                    <td className="border border-slate-300 p-1.5 text-right" colSpan={3}>EMD Maturity Total</td>
                    <td className="border border-slate-300 p-1.5 text-right font-mono">{moneyCell(totals.maturity)}</td>
                    <td className="border border-slate-300 p-1.5 text-right" colSpan={3}>EMD Release Total</td>
                    <td className="border border-slate-300 p-1.5 text-right font-mono">{moneyCell(totals.release)}</td>
                    <td className="border border-slate-300 p-1.5" colSpan={4} />
                  </tr>
                  <tr className="bg-amber-50 font-bold">
                    <td className="border border-slate-300 p-1.5" colSpan={11} />
                    <td className="border border-slate-300 p-1.5 text-right" colSpan={12}>Difference (Issue - Release)</td>
                    <td className="border border-slate-300 p-1.5 text-right font-mono">{moneyCell(totals.difference)}</td>
                    <td className="border border-slate-300 p-1.5" colSpan={4} />
                  </tr>
                  </>
                ) : null}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {showModal ? (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-[98vw] w-full my-6 shadow-2xl flex flex-col max-h-[94vh] overflow-hidden border border-slate-200">
            <div className="px-6 py-4 bg-amber-900 text-white flex items-center justify-between shrink-0">
              <div>
                <div className="text-[10px] uppercase font-mono font-bold text-amber-200">EMD Register</div>
                <h2 className="text-lg font-bold mt-1">
                  {editingContract
                    ? `Edit EMD — ${form.workName || form.clientName || "Work"}`
                    : "New EMD Entry"}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="w-8 h-8 rounded-full bg-amber-800 hover:bg-amber-700 flex items-center justify-center"
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form noValidate onSubmit={handleSave} className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <label className="text-xs font-bold text-slate-700 block">
                  Kind of work
                  <select
                    value={form.contractType}
                    onChange={(e) => patchForm({ contractType: e.target.value })}
                    className={`mt-1 ${FIELD}`}
                  >
                    <option value="A">A · Manpower</option>
                    <option value="B">B · Construction</option>
                    <option value="C">C · Supply</option>
                  </select>
                </label>
                <label className="text-xs font-bold text-slate-700 block">
                  Client name
                  <input
                    value={form.clientName}
                    onChange={(e) => patchForm({ clientName: e.target.value })}
                    placeholder="e.g. K. Das & Co."
                    className={`mt-1 ${FIELD}`}
                  />
                </label>
                <label className="text-xs font-bold text-slate-700 block">
                  Site / location
                  <input
                    value={form.workLocation}
                    onChange={(e) => patchForm({ workLocation: e.target.value })}
                    className={`mt-1 ${FIELD}`}
                  />
                </label>
                <label className="text-xs font-bold text-slate-700 block md:col-span-2">
                  Name Of Work
                  <input value={form.workName} onChange={(e) => patchForm({ workName: e.target.value })} className={`mt-1 ${FIELD}`} />
                </label>
                <label className="text-xs font-bold text-slate-700 block">
                  Reg Sl No
                  <input value={form.emdRegdSerialNo} onChange={(e) => patchForm({ emdRegdSerialNo: e.target.value })} className={`mt-1 ${FIELD}`} />
                </label>
                <label className="text-xs font-bold text-slate-700 block">
                  Department / Division
                  <input value={form.departmentName} onChange={(e) => patchForm({ departmentName: e.target.value })} className={`mt-1 ${FIELD}`} />
                </label>
                <label className="text-xs font-bold text-slate-700 block">
                  NIT No.
                  <input value={form.tenderNo} onChange={(e) => patchForm({ tenderNo: e.target.value })} className={`mt-1 ${FIELD}`} />
                </label>
                <label className="text-xs font-bold text-slate-700 block">
                  Favouring
                  <input value={form.favouring} onChange={(e) => patchForm({ favouring: e.target.value })} className={`mt-1 ${FIELD}`} />
                </label>
                <label className="text-xs font-bold text-slate-700 block">
                  Estimate Cost
                  <input type="number" step="0.01" value={form.estimateCost} onChange={(e) => patchForm({ estimateCost: e.target.value })} className={`mt-1 ${FIELD}`} />
                </label>
                <label className="text-xs font-bold text-slate-700 block">
                  Tender Amount
                  <input type="number" step="0.01" value={form.tenderAmount} onChange={(e) => patchForm({ tenderAmount: e.target.value })} className={`mt-1 ${FIELD}`} />
                </label>
                <label className="text-xs font-bold text-slate-700 block">
                  EMD %
                  <input type="number" step="0.01" value={form.emdPercent} onChange={(e) => patchForm({ emdPercent: e.target.value })} className={`mt-1 ${FIELD}`} />
                </label>
              </div>

              <div className="overflow-x-auto border border-slate-400 bg-white rounded-lg">
                <table className="min-w-[1800px] w-max text-[10px] text-slate-800 border-collapse">
                  <thead className="bg-slate-100 font-bold">
                    <tr>
                      <th colSpan={5} className="border border-slate-400 p-1.5 text-center">EMD issue Details</th>
                      <th colSpan={4} className="border border-slate-400 p-1.5 text-center">EMD Maturity</th>
                      <th colSpan={4} className="border border-slate-400 p-1.5 text-center">EMD Release</th>
                    </tr>
                    <tr>
                      <th className="border border-slate-400 p-1">FD No.</th>
                      <th className="border border-slate-400 p-1">DD No.</th>
                      <th className="border border-slate-400 p-1">Date</th>
                      <th className="border border-slate-400 p-1">Amount</th>
                      <th className="border border-slate-400 p-1">Bank</th>
                      <th className="border border-slate-400 p-1">FD No.</th>
                      <th className="border border-slate-400 p-1">DD No.</th>
                      <th className="border border-slate-400 p-1">Date</th>
                      <th className="border border-slate-400 p-1">Amount</th>
                      <th className="border border-slate-400 p-1">FD No.</th>
                      <th className="border border-slate-400 p-1">DD No.</th>
                      <th className="border border-slate-400 p-1">Date</th>
                      <th className="border border-slate-400 p-1">Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td className="border border-slate-400 p-0">
                        <input value={form.emdFdNo} onChange={(e) => patchForm({ emdFdNo: e.target.value })} className={SHEET} />
                      </td>
                      <td className="border border-slate-400 p-0">
                        <input value={form.emdInstrumentNo} onChange={(e) => patchForm({ emdInstrumentNo: e.target.value })} className={SHEET} />
                      </td>
                      <td className="border border-slate-400 p-0">
                        <DateTextInput value={form.emdDate} onChange={(v) => patchForm({ emdDate: v })} className={SHEET} />
                      </td>
                      <td className="border border-slate-400 p-0">
                        <input type="number" step="0.01" value={form.emdAmount} onChange={(e) => patchForm({ emdAmount: e.target.value })} className={SHEET} />
                      </td>
                      <td className="border border-slate-400 p-0">
                        <input value={form.emdBankName} onChange={(e) => patchForm({ emdBankName: e.target.value })} className={SHEET} />
                      </td>
                      <td className="border border-slate-400 p-0">
                        <input value={form.emdMaturityFdNo} onChange={(e) => patchForm({ emdMaturityFdNo: e.target.value })} className={SHEET} />
                      </td>
                      <td className="border border-slate-400 p-0">
                        <input value={form.emdMaturityInstrumentNo} onChange={(e) => patchForm({ emdMaturityInstrumentNo: e.target.value })} className={SHEET} />
                      </td>
                      <td className="border border-slate-400 p-0">
                        <DateTextInput value={form.emdMaturityDate} onChange={(v) => patchForm({ emdMaturityDate: v })} className={SHEET} />
                      </td>
                      <td className="border border-slate-400 p-0">
                        <input type="number" step="0.01" value={form.emdMaturityAmount} onChange={(e) => patchForm({ emdMaturityAmount: e.target.value })} className={SHEET} />
                      </td>
                      <td className="border border-slate-400 p-0">
                        <input value={form.emdReleaseFdNo} onChange={(e) => patchForm({ emdReleaseFdNo: e.target.value })} className={SHEET} />
                      </td>
                      <td className="border border-slate-400 p-0">
                        <input value={form.emdRefundRef} onChange={(e) => patchForm({ emdRefundRef: e.target.value })} className={SHEET} />
                      </td>
                      <td className="border border-slate-400 p-0">
                        <DateTextInput value={form.emdRefundDate} onChange={(v) => patchForm({ emdRefundDate: v })} className={SHEET} />
                      </td>
                      <td className="border border-slate-400 p-0">
                        <input type="number" step="0.01" value={form.emdReleaseAmount} onChange={(e) => patchForm({ emdReleaseAmount: e.target.value })} className={SHEET} />
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <label className="text-xs font-bold text-slate-700 block">
                  Make Agency
                  <input value={form.makeAgency} onChange={(e) => patchForm({ makeAgency: e.target.value })} className={`mt-1 ${FIELD}`} />
                </label>
                <label className="text-xs font-bold text-slate-700 block">
                  Applicant Agency
                  <input value={form.applicantAgency} onChange={(e) => patchForm({ applicantAgency: e.target.value })} className={`mt-1 ${FIELD}`} />
                </label>
                <label className="text-xs font-bold text-slate-700 block">
                  EMD Mode
                  <select value={form.emdMode} onChange={(e) => patchForm({ emdMode: e.target.value })} className={`mt-1 ${FIELD}`}>
                    {EMD_MODE_OPTIONS.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="text-xs font-bold text-slate-700 block">
                  EMD Status
                  <select value={form.emdStatus} onChange={(e) => patchForm({ emdStatus: e.target.value })} className={`mt-1 ${FIELD}`}>
                    {EMD_STATUS_OPTIONS.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="text-xs font-bold text-slate-700 block md:col-span-2">
                  Remark / Status
                  <input value={form.emdRemark} onChange={(e) => patchForm({ emdRemark: e.target.value })} className={`mt-1 ${FIELD}`} />
                </label>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                <button type="button" onClick={() => setShowModal(false)} className="px-4 py-2 border border-slate-300 rounded-xl text-xs font-bold text-slate-700">
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 bg-amber-700 hover:bg-amber-800 text-white rounded-xl text-xs font-bold disabled:opacity-50"
                >
                  {saving ? "Saving..." : editingContract ? "Update EMD" : "Create EMD"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
