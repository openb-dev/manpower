"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useSearchParams, notFound } from "next/navigation";
import { Banknote, Download, Eye, FileText, FolderOpen, Pencil, Plus, Trash2 } from "lucide-react";
import {
  listLabourPaymentSheetsAction,
  loadCrmBook,
  loadLabourPaymentBook,
  removeLabourPaymentLine,
  renameLabourPaymentSheetAction,
  saveLabourPaymentLineAction,
} from "../../../../actions";
import { friendlyPublicError } from "@/lib/publicErrors";
import { formatDateDmy, maskDmyInput } from "@/lib/applicantFormFields";
import {
  financialYearLabel,
  isFinancialYear,
  monthKeysInFinancialYear,
  withFinancialYear,
} from "@/lib/financialYear";

function normalizeDmy(value: string) {
  const raw = String(value || "").trim();
  if (!raw) return "";
  if (/^\d{1,2}[/-]\d{1,2}[/-]\d{4}$/.test(raw)) return formatDateDmy(raw, "");
  return maskDmyInput(raw);
}
import { isWorkListTrack, workListTrackLabel, type WorkListTrack } from "@/lib/workList";
import { dutySiteOptions, workAndSiteOptions } from "@/lib/workSiteOptions";
import {
  downloadLabourPaymentExcel,
  type LabourPaymentExportLine,
} from "@/lib/downloadLabourPaymentExcel";
import { downloadLabourPaymentPdf } from "@/lib/downloadLabourPaymentPdf";
import { labourAmount, labourPaymentFooterTotals, withRunningTotals } from "@/lib/labourPaymentMath";
import LabourPaymentSheetPreview from "@/components/admin/LabourPaymentSheetPreview";
import ListPicker from "@/components/admin/ListPicker";

type PaymentLine = {
  rowKey: string;
  id: string;
  personNo: number;
  fullName: string;
  designation: string;
  fromDate: string;
  toDate: string;
  workingDays: string;
  ratePerDay: string;
  paymentDate: string;
  actualPayment: string;
  payingThrough: string;
  paymentMode: string;
  remarks: string;
  amount: number;
  totalPaymentAmount: number;
  totalPaymentDone: number;
  balance: number;
};

const DEFAULT_ADDRESS =
  "F-3/2, 3RD FLOOR, NABANIR APARTMENT, MOHISHGOTE-DHALIPARA, KRISHNAPUR, NEW TOWN, NORTH TWENTY FOUR PARGANAS, WEST BENGAL 700102";

function currentMonthKey() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

function moneyText(value: number) {
  return Number(value || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function newEmptyLine(personNo: number, fromDate: string, toDate: string): PaymentLine {
  return {
    rowKey: `pay-${crypto.randomUUID()}`,
    id: "",
    personNo,
    fullName: "",
    designation: "",
    fromDate,
    toDate,
    workingDays: "",
    ratePerDay: "",
    paymentDate: "",
    actualPayment: "",
    payingThrough: "",
    paymentMode: "",
    remarks: "",
    amount: 0,
    totalPaymentAmount: 0,
    totalPaymentDone: 0,
    balance: 0,
  };
}

function recompute(lines: PaymentLine[]): PaymentLine[] {
  const base = lines.map((line) => ({
    ...line,
    personNo: Number(line.personNo) || 1,
    amount: labourAmount(Number(line.workingDays) || 0, Number(line.ratePerDay) || 0),
    actualPaymentNum: Number(line.actualPayment) || 0,
  }));
  const withTotals = withRunningTotals(
    base.map((l) => ({
      personNo: l.personNo,
      amount: l.amount,
      actualPayment: l.actualPaymentNum,
    })),
  );
  return lines.map((line, i) => ({
    ...line,
    amount: base[i].amount,
    totalPaymentAmount: withTotals[i].totalPaymentAmount,
    totalPaymentDone: withTotals[i].totalPaymentDone,
    balance: withTotals[i].balance,
  }));
}

export default function LabourPaymentPage() {
  const params = useParams();
  const searchParams = useSearchParams();
  const companySlug = params?.companySlug as string;
  const trackParam = params?.track as string;
  if (!isWorkListTrack(trackParam)) notFound();
  const track = trackParam as WorkListTrack;
  const fyParam = searchParams?.get("fy");
  const financialYear = isFinancialYear(fyParam) ? fyParam : null;
  const fyMonths = financialYear ? monthKeysInFinancialYear(financialYear) : null;

  const [monthKey, setMonthKey] = useState(() => {
    const now = currentMonthKey();
    if (!fyMonths) return now;
    if (fyMonths.includes(now)) return now;
    return fyMonths[0];
  });
  const [nameOfWork, setNameOfWork] = useState("");
  const [nameOfWorkDraft, setNameOfWorkDraft] = useState("");
  const [department, setDepartment] = useState("");
  const [location, setLocation] = useState("");
  const [companyAddress, setCompanyAddress] = useState(DEFAULT_ADDRESS);
  const [contracts, setContracts] = useState<any[]>([]);
  const [sites, setSites] = useState<any[]>([]);
  const [lines, setLines] = useState<PaymentLine[]>([]);
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [companyName, setCompanyName] = useState("M/s. N.K. Enterprise");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [viewOpen, setViewOpen] = useState(false);
  const [viewPersonNo, setViewPersonNo] = useState<number | null>(null);
  const [savedSheets, setSavedSheets] = useState<
    Array<{ key: string; monthKey: string; nameOfWork: string; lineCount: number }>
  >([]);

  const workOptions = useMemo(() => workAndSiteOptions(contracts, sites, track), [contracts, sites, track]);
  const siteOptions = useMemo(() => dutySiteOptions(sites), [sites]);
  const activeSheetKey = nameOfWork.trim() ? `pay:${monthKey}|${nameOfWork}` : "";

  function mapServerLines(serverLines: any[], fallbackFrom: string, fallbackTo: string): PaymentLine[] {
    return recompute(
      (serverLines || []).map((line: any) => ({
        rowKey: `pay-${line.id}`,
        id: line.id,
        personNo: Number(line.personNo || 1),
        fullName: line.fullName || "",
        designation: line.designation || "",
        fromDate: normalizeDmy(line.fromDate || fallbackFrom),
        toDate: normalizeDmy(line.toDate || fallbackTo),
        workingDays: line.workingDays == null ? "" : String(line.workingDays),
        ratePerDay: line.ratePerDay == null ? "" : String(line.ratePerDay),
        paymentDate: normalizeDmy(line.paymentDate || ""),
        actualPayment: line.actualPayment == null ? "" : String(line.actualPayment),
        payingThrough: line.payingThrough || "",
        paymentMode: line.paymentMode || "",
        remarks: line.remarks || "",
        amount: Number(line.amount || 0),
        totalPaymentAmount: Number(line.totalPaymentAmount || 0),
        totalPaymentDone: Number(line.totalPaymentDone || 0),
        balance: Number(line.balance || 0),
      })),
    );
  }

  useEffect(() => {
    if (!fyMonths?.length) return;
    if (!fyMonths.includes(monthKey)) setMonthKey(fyMonths[0]);
  }, [financialYear]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    setNameOfWorkDraft(nameOfWork);
  }, [nameOfWork]);

  function openSheet(sheet: { monthKey: string; nameOfWork: string }) {
    setMonthKey(sheet.monthKey);
    setNameOfWork(sheet.nameOfWork);
    setNameOfWorkDraft(sheet.nameOfWork);
    const match = workOptions.find((o) => o.value === sheet.nameOfWork);
    if (match?.department) setDepartment(match.department);
    if (match?.location) setLocation(match.location);
  }

  function loadBook() {
    setLoading(true);
    // Only sync names from attendance when a Name Of Work is selected — otherwise
    // every construction attendance person was dumped into one payment sheet.
    const workSelected = Boolean(nameOfWork.trim());
    Promise.all([
      loadLabourPaymentBook(companySlug, monthKey, track, nameOfWork || undefined, {
        syncFromAttendance: workSelected,
        departmentName: department,
        location,
        companyAddress,
        remarks: "",
        financialYear,
      }),
      loadCrmBook(companySlug, financialYear).catch(() => null),
      listLabourPaymentSheetsAction(companySlug, track, financialYear).catch(() => []),
    ])
      .then(([book, crm, sheets]) => {
        if (book.companyName) setCompanyName(book.companyName);
        if (book.defaultAddress && !companyAddress) setCompanyAddress(book.defaultAddress);
        setFromDate(book.from || "");
        setToDate(book.to || "");
        setContracts(crm?.contracts || []);
        setSites(crm?.sites || []);
        setSavedSheets(Array.isArray(sheets) ? sheets : []);
        const mapped = mapServerLines(book.lines || [], book.from || "", book.to || "");
        if (!workSelected) {
          setLines([newEmptyLine(1, book.from || "", book.to || "")]);
        } else {
          setLines(mapped.length ? mapped : [newEmptyLine(1, book.from || "", book.to || "")]);
        }
        setError("");
      })
      .catch((err: any) => {
        setLines([newEmptyLine(1, "", "")]);
        setError(friendlyPublicError(err.message || "Labour payment could not be loaded."));
      })
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    loadBook();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [companySlug, monthKey, track, nameOfWork]);

  function patchLine(rowKey: string, patch: Partial<PaymentLine>) {
    setLines((prev) => recompute(prev.map((l) => (l.rowKey === rowKey ? { ...l, ...patch } : l))));
  }

  async function onWorkPick(value: string) {
    const next = String(value || "").trim();
    const prev = String(nameOfWork || "").trim();
    const hasSaved = lines.some((l) => l.id);
    const targetExists = savedSheets.some(
      (s) => s.monthKey === monthKey && String(s.nameOfWork || "").trim().toLowerCase() === next.toLowerCase(),
    );

    // Editing an open sheet: rename Name Of Work instead of only switching sheets.
    if (hasSaved && prev && next && prev.toLowerCase() !== next.toLowerCase() && !targetExists) {
      setBusy("rename-work");
      try {
        await renameLabourPaymentSheetAction(companySlug, {
          track,
          monthKey,
          fromNameOfWork: prev,
          toNameOfWork: next,
          financialYear,
        });
        setNameOfWork(next);
        setSavedSheets((prevSheets) =>
          prevSheets.map((s) =>
            s.monthKey === monthKey && s.nameOfWork === prev ? { ...s, key: `pay:${monthKey}|${next}`, nameOfWork: next } : s,
          ),
        );
        setError("");
      } catch (err: any) {
        setError(friendlyPublicError(err.message || "Could not rename Name Of Work."));
        return;
      } finally {
        setBusy("");
      }
    } else {
      setNameOfWork(value);
    }

    const match = workOptions.find((o) => o.value === value || o.value === next);
    if (match?.department) setDepartment(match.department);
    if (match?.location) setLocation(match.location);
  }

  function addPerson() {
    const maxNo = lines.reduce((m, l) => Math.max(m, Number(l.personNo) || 0), 0);
    setLines((prev) => recompute([...prev, newEmptyLine(maxNo + 1, fromDate, toDate)]));
  }

  function addInstallment(personNo: number) {
    const template = lines.find((l) => l.personNo === personNo);
    setLines((prev) =>
      recompute([
        ...prev,
        {
          ...newEmptyLine(personNo, template?.fromDate || fromDate, template?.toDate || toDate),
          fullName: template?.fullName || "",
          designation: template?.designation || "",
          ratePerDay: template?.ratePerDay || "",
        },
      ]),
    );
  }

  async function persistLine(rowKey: string) {
    const line = lines.find((l) => l.rowKey === rowKey);
    if (!line?.fullName.trim()) return;
    setBusy(rowKey);
    try {
      const saved = await saveLabourPaymentLineAction(companySlug, {
        id: line.id || null,
        track,
        monthKey,
        nameOfWork,
        departmentName: department,
        location,
        remarks: line.remarks,
        companyAddress,
        personNo: line.personNo,
        fullName: line.fullName.trim(),
        designation: line.designation,
        fromDate: line.fromDate,
        toDate: line.toDate,
        workingDays: line.workingDays,
        ratePerDay: line.ratePerDay,
        paymentDate: line.paymentDate,
        actualPayment: line.actualPayment,
        payingThrough: line.payingThrough,
        paymentMode: line.paymentMode,
        financialYear,
      });
      setLines((prev) =>
        recompute(
          prev.map((l) =>
            l.rowKey === rowKey
              ? {
                  ...l,
                  id: saved.id,
                  amount: Number(saved.amount || l.amount),
                  payingThrough: saved.payingThrough || l.payingThrough,
                  paymentMode: saved.paymentMode || l.paymentMode,
                }
              : l,
          ),
        ),
      );
      setError("");
    } catch (err: any) {
      setError(friendlyPublicError(err.message || "Payment line could not be saved."));
    } finally {
      setBusy("");
    }
  }

  async function removeLine(rowKey: string) {
    const line = lines.find((l) => l.rowKey === rowKey);
    const ok = window.confirm(
      `Delete payment line for ${line?.fullName?.trim() || "this person"}? This cannot be undone.`,
    );
    if (!ok) return;
    setLines((prev) => {
      const next = prev.filter((l) => l.rowKey !== rowKey);
      return next.length ? recompute(next) : [newEmptyLine(1, fromDate, toDate)];
    });
    if (line?.id) {
      try {
        await removeLabourPaymentLine(companySlug, line.id);
      } catch (err: any) {
        setError(friendlyPublicError(err.message || "Line could not be removed."));
        loadBook();
      }
    }
  }

  const totals = useMemo(() => {
    const foot = labourPaymentFooterTotals(
      lines.filter((l) => l.fullName.trim()).map((l) => ({
        personNo: l.personNo,
        amount: l.amount,
        actualPayment: Number(l.actualPayment) || 0,
        totalPaymentAmount: l.totalPaymentAmount,
        totalPaymentDone: l.totalPaymentDone,
        balance: l.balance,
      })),
    );
    return {
      amount: foot.totalPaymentAmount,
      actual: foot.totalPaymentDone,
      balance: foot.balance,
    };
  }, [lines]);

  function toExportLines(scope: PaymentLine[]): LabourPaymentExportLine[] {
    return scope
      .filter((l) => l.fullName.trim())
      .map((l) => ({
        personNo: l.personNo,
        fullName: l.fullName,
        designation: l.designation,
        fromDate: l.fromDate,
        toDate: l.toDate,
        workingDays: Number(l.workingDays) || 0,
        ratePerDay: Number(l.ratePerDay) || 0,
        amount: l.amount,
        totalPaymentAmount: l.totalPaymentAmount,
        paymentDate: l.paymentDate,
        actualPayment: Number(l.actualPayment) || 0,
        totalPaymentDone: l.totalPaymentDone,
        balance: l.balance,
        payingThrough: l.payingThrough,
        paymentMode: l.paymentMode,
        remarks: l.remarks,
      }));
  }

  const filledExportLines = useMemo(() => toExportLines(lines), [lines]);

  const viewExportLines = useMemo(() => {
    if (viewPersonNo == null) return filledExportLines;
    return filledExportLines.filter((l) => l.personNo === viewPersonNo);
  }, [filledExportLines, viewPersonNo]);

  const exportMeta = useMemo(
    () => ({
      companyName,
      companyAddress,
      nameOfWork,
      department,
      location,
    }),
    [companyName, companyAddress, nameOfWork, department, location],
  );

  const toolBtn =
    "inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-[11px] font-bold disabled:opacity-50";

  const cell =
    "w-full px-1.5 py-1 border-0 bg-transparent text-[10px] focus:outline-none focus:ring-1 focus:ring-emerald-400 rounded";

  return (
    <div className="space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mb-2">
            <Link
              href={withFinancialYear(`/${companySlug}/work-list`, financialYear)}
              className="font-semibold text-blue-700 hover:underline"
            >
              Work Index
            </Link>
            <span>/</span>
            <Link
              href={withFinancialYear(`/${companySlug}/work-list/${track}`, financialYear)}
              className="font-semibold text-blue-700 hover:underline"
            >
              {workListTrackLabel(track)}
            </Link>
            <span>/</span>
            <Link
              href={withFinancialYear(`/${companySlug}/work-list/${track}/expenditure`, financialYear)}
              className="font-semibold text-blue-700 hover:underline"
            >
              Work Expenditure
            </Link>
            <span>/</span>
            <span className="font-bold text-slate-700">Labour Payment</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-[11px] uppercase font-extrabold tracking-wider bg-emerald-50 text-emerald-800 border border-emerald-200 px-2 py-0.5 rounded-md">
            <Banknote className="h-3.5 w-3.5" strokeWidth={2} aria-hidden />
            Labour Payment
          </span>
          {financialYear ? (
            <span className="text-xs font-semibold bg-slate-100 text-slate-700 px-2.5 py-1 rounded-md border border-slate-200">
              {financialYearLabel(financialYear)}
            </span>
          ) : null}
          </div>
          <h1 className="text-xl font-bold text-slate-900 mt-2">{companyName}</h1>
          <p className="text-xs text-slate-500 max-w-3xl">{companyAddress}</p>
          <p className="text-xs text-slate-500 mt-1">
            Choose Name Of Work — names and designations then fill from Labour Attendance for this
            track (including attendance rows that had no work name set yet).
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={addPerson}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-bold rounded-lg"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden />
            Add person
          </button>
          <button
            type="button"
            disabled={filledExportLines.length === 0}
            onClick={() => {
              setViewPersonNo(null);
              setViewOpen(true);
            }}
            className={`${toolBtn} border-blue-300 bg-blue-50 text-blue-900`}
          >
            <Eye className="h-3.5 w-3.5" aria-hidden />
            View
          </button>
          <button
            type="button"
            disabled={filledExportLines.length === 0}
            onClick={() => void downloadLabourPaymentExcel({ ...exportMeta, lines: filledExportLines })}
            className={`${toolBtn} border-emerald-300 bg-emerald-50 text-emerald-900`}
          >
            <Download className="h-3.5 w-3.5" aria-hidden />
            Download Excel
          </button>
          <button
            type="button"
            disabled={filledExportLines.length === 0}
            onClick={() => void downloadLabourPaymentPdf({ ...exportMeta, lines: filledExportLines })}
            className={`${toolBtn} border-rose-300 bg-rose-50 text-rose-900`}
          >
            <FileText className="h-3.5 w-3.5" aria-hidden />
            Download PDF
          </button>
        </div>
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-3">
        <div>
          <h2 className="text-sm font-black text-slate-900">Saved payment sheets</h2>
          <p className="text-[11px] text-slate-500">Open one sheet to edit — same as Items Purchase bills.</p>
        </div>
        {savedSheets.length ? (
          <div className="flex flex-wrap gap-2">
            {savedSheets.map((sheet) => {
              const active = activeSheetKey === sheet.key;
              const [y, m] = sheet.monthKey.split("-").map(Number);
              const label = new Date(y, (m || 1) - 1, 1).toLocaleString("en-IN", {
                month: "short",
                year: "numeric",
              });
              return (
                <button
                  key={sheet.key}
                  type="button"
                  onClick={() => openSheet(sheet)}
                  className={`text-left rounded-xl border px-3 py-2 min-w-[180px] transition ${
                    active
                      ? "border-emerald-500 bg-emerald-50 ring-1 ring-emerald-300"
                      : "border-slate-200 bg-slate-50 hover:border-emerald-300 hover:bg-emerald-50/40"
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-900">
                    <FolderOpen className="h-3.5 w-3.5 text-emerald-700" aria-hidden />
                    {label}
                    <span className="ml-auto inline-flex items-center gap-1 text-emerald-800">
                      <Pencil className="h-3 w-3" aria-hidden />
                      Edit
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-600 mt-0.5 truncate">{sheet.nameOfWork}</div>
                  <div className="text-[10px] text-slate-400 mt-0.5">{sheet.lineCount} line(s)</div>
                </button>
              );
            })}
          </div>
        ) : (
          <p className="text-xs text-slate-500">No saved sheets yet — pick Name Of Work and save lines.</p>
        )}
      </section>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3 bg-white border border-slate-200 rounded-xl p-4">
        <label className="text-xs font-bold text-slate-700 block">
          Month
          <input
            type="month"
            value={monthKey}
            min={fyMonths?.[0]}
            max={fyMonths?.[fyMonths.length - 1]}
            onChange={(e) => setMonthKey(e.target.value)}
            className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
          />
        </label>
        <label className="text-xs font-bold text-slate-700 block">
          Name Of Work
          <div className="mt-1">
            <ListPicker
              value={nameOfWork}
              options={workOptions}
              placeholder="Select name of work"
              onChange={(value) => void onWorkPick(value)}
              emptyHint={`No ${workListTrackLabel(track)} works yet — add in Work Register.`}
              allowCustom
            />
          </div>
          <input
            value={nameOfWorkDraft}
            onChange={(e) => setNameOfWorkDraft(e.target.value)}
            onBlur={() => void onWorkPick(nameOfWorkDraft)}
            placeholder="Or type / edit name of work"
            className="mt-2 w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
          />
        </label>
        <label className="text-xs font-bold text-slate-700 block">
          Department Name
          <input
            value={department}
            onChange={(e) => setDepartment(e.target.value)}
            className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
          />
        </label>
        <label className="text-xs font-bold text-slate-700 block">
          Site / Location
          <div className="mt-1">
            <ListPicker
              value={location}
              options={siteOptions}
              placeholder="Select site"
              onChange={setLocation}
              emptyHint="No duty sites yet."
              allowCustom
              customPlaceholder="Type site name"
            />
          </div>
        </label>
        <label className="text-xs font-bold text-slate-700 block md:col-span-2 xl:col-span-4">
          Address
          <textarea
            value={companyAddress}
            onChange={(e) => setCompanyAddress(e.target.value)}
            rows={2}
            className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
          />
        </label>
      </div>

      {error ? <div className="p-3 text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl">{error}</div> : null}

      {loading ? (
        <div className="p-10 text-center text-slate-500 bg-white border border-slate-200 rounded-xl">Loading...</div>
      ) : (
        <div className="overflow-x-auto border border-slate-400 bg-white rounded-lg shadow-sm">
          <table className="min-w-[1900px] w-max text-[10px] text-slate-800 border-collapse">
            <thead>
              <tr className="bg-emerald-50">
                <th colSpan={3} className="border border-slate-400 p-1.5 text-center">
                  Employee details
                </th>
                <th colSpan={2} className="border border-slate-400 p-1.5 text-center">
                  Period
                </th>
                <th colSpan={4} className="border border-slate-400 p-1.5 text-center">
                  Total Billing Details
                </th>
                <th colSpan={4} className="border border-slate-400 p-1.5 text-center">
                  Payment Details
                </th>
                <th rowSpan={2} className="border border-slate-400 p-1.5 text-center align-middle min-w-[110px] leading-tight">
                  Paying Through
                </th>
                <th rowSpan={2} className="border border-slate-400 p-1.5 text-center align-middle min-w-[100px] leading-tight">
                  Mode of Payment
                </th>
                <th rowSpan={2} className="border border-slate-400 p-1.5 text-center align-middle min-w-[100px]">
                  Remarks
                </th>
                <th rowSpan={2} className="border border-slate-400 p-1.5 text-center align-middle min-w-[72px]">
                  Actions
                </th>
              </tr>
              <tr className="bg-slate-100">
                <th className="border border-slate-400 p-1.5 min-w-[48px]">SL No.</th>
                <th className="border border-slate-400 p-1.5 min-w-[140px]">Name of Person</th>
                <th className="border border-slate-400 p-1.5 min-w-[110px]">Designation</th>
                <th className="border border-slate-400 p-1.5 min-w-[88px]">From</th>
                <th className="border border-slate-400 p-1.5 min-w-[88px]">To</th>
                <th className="border border-slate-400 p-1.5 min-w-[72px]">Working Days</th>
                <th className="border border-slate-400 p-1.5 min-w-[80px]">Rate Per Day</th>
                <th className="border border-slate-400 p-1.5 min-w-[80px]">Amount</th>
                <th className="border border-slate-400 p-1.5 min-w-[100px]">Total Payment Amount</th>
                <th className="border border-slate-400 p-1.5 min-w-[96px]">Date of Payment</th>
                <th className="border border-slate-400 p-1.5 min-w-[96px]">Actual Payment Done</th>
                <th className="border border-slate-400 p-1.5 min-w-[96px]">Total Payment Done</th>
                <th className="border border-slate-400 p-1.5 min-w-[80px]">Balance</th>
              </tr>
            </thead>
            <tbody>
              {lines.map((line) => (
                <tr key={line.rowKey} className="hover:bg-emerald-50/30">
                  <td className="border border-slate-400 p-0.5">
                    <input
                      type="number"
                      min={1}
                      value={line.personNo}
                      onChange={(e) => patchLine(line.rowKey, { personNo: Number(e.target.value) || 1 })}
                      onBlur={() => void persistLine(line.rowKey)}
                      className={`${cell} text-center font-mono`}
                    />
                  </td>
                  <td className="border border-slate-400 p-0.5">
                    <input
                      value={line.fullName}
                      onChange={(e) => patchLine(line.rowKey, { fullName: e.target.value })}
                      onBlur={() => void persistLine(line.rowKey)}
                      placeholder="Name"
                      className={cell}
                      readOnly={Boolean(line.id && line.fullName)}
                    />
                  </td>
                  <td className="border border-slate-400 p-0.5">
                    <input
                      value={line.designation}
                      onChange={(e) => patchLine(line.rowKey, { designation: e.target.value })}
                      onBlur={() => void persistLine(line.rowKey)}
                      placeholder="Designation"
                      className={cell}
                      readOnly={Boolean(line.id && line.designation)}
                    />
                  </td>
                  <td className="border border-slate-400 p-0.5">
                    <input
                      value={line.fromDate}
                      onChange={(e) => patchLine(line.rowKey, { fromDate: maskDmyInput(e.target.value) })}
                      onBlur={() => void persistLine(line.rowKey)}
                      placeholder="dd-mm-yyyy"
                      inputMode="numeric"
                      className={`${cell} font-mono`}
                    />
                  </td>
                  <td className="border border-slate-400 p-0.5">
                    <input
                      value={line.toDate}
                      onChange={(e) => patchLine(line.rowKey, { toDate: maskDmyInput(e.target.value) })}
                      onBlur={() => void persistLine(line.rowKey)}
                      placeholder="dd-mm-yyyy"
                      inputMode="numeric"
                      className={`${cell} font-mono`}
                    />
                  </td>
                  <td className="border border-slate-400 p-0.5">
                    <input
                      type="number"
                      value={line.workingDays}
                      onChange={(e) => patchLine(line.rowKey, { workingDays: e.target.value })}
                      onBlur={() => void persistLine(line.rowKey)}
                      className={`${cell} text-right font-mono`}
                    />
                  </td>
                  <td className="border border-slate-400 p-0.5">
                    <input
                      type="number"
                      step="0.01"
                      value={line.ratePerDay}
                      onChange={(e) => patchLine(line.rowKey, { ratePerDay: e.target.value })}
                      onBlur={() => void persistLine(line.rowKey)}
                      className={`${cell} text-right font-mono`}
                    />
                  </td>
                  <td className="border border-slate-400 p-1 text-right font-mono font-semibold">
                    {moneyText(line.amount)}
                  </td>
                  <td className="border border-slate-400 p-1 text-right font-mono font-bold">
                    {moneyText(line.totalPaymentAmount)}
                  </td>
                  <td className="border border-slate-400 p-0.5">
                    <input
                      value={line.paymentDate}
                      onChange={(e) => patchLine(line.rowKey, { paymentDate: maskDmyInput(e.target.value) })}
                      onBlur={() => void persistLine(line.rowKey)}
                      placeholder="dd-mm-yyyy"
                      inputMode="numeric"
                      className={`${cell} font-mono`}
                    />
                  </td>
                  <td className="border border-slate-400 p-0.5">
                    <input
                      type="number"
                      step="0.01"
                      value={line.actualPayment}
                      onChange={(e) => patchLine(line.rowKey, { actualPayment: e.target.value })}
                      onBlur={() => void persistLine(line.rowKey)}
                      className={`${cell} text-right font-mono`}
                    />
                  </td>
                  <td className="border border-slate-400 p-1 text-right font-mono font-bold">
                    {moneyText(line.totalPaymentDone)}
                  </td>
                  <td
                    className={`border border-slate-400 p-1 text-right font-mono font-bold ${
                      line.balance < 0 ? "text-rose-700" : "text-emerald-700"
                    }`}
                  >
                    {moneyText(line.balance)}
                  </td>
                  <td className="border border-slate-400 p-0.5">
                    <input
                      value={line.payingThrough}
                      onChange={(e) => patchLine(line.rowKey, { payingThrough: e.target.value })}
                      onBlur={() => void persistLine(line.rowKey)}
                      placeholder="Who paid / through"
                      className={cell}
                    />
                  </td>
                  <td className="border border-slate-400 p-0.5">
                    <input
                      value={line.paymentMode}
                      onChange={(e) => patchLine(line.rowKey, { paymentMode: e.target.value })}
                      onBlur={() => void persistLine(line.rowKey)}
                      placeholder="Cash / UPI / Bank"
                      className={cell}
                    />
                  </td>
                  <td className="border border-slate-400 p-0.5">
                    <input
                      value={line.remarks}
                      onChange={(e) => patchLine(line.rowKey, { remarks: e.target.value })}
                      onBlur={() => void persistLine(line.rowKey)}
                      placeholder="-"
                      className={cell}
                    />
                  </td>
                  <td className="border border-slate-400 p-1 text-center">
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        title="View"
                        aria-label="View"
                        disabled={!line.fullName.trim()}
                        onClick={() => {
                          setViewPersonNo(line.personNo);
                          setViewOpen(true);
                        }}
                        className="text-blue-700 hover:text-blue-900 disabled:opacity-40"
                      >
                        <Eye className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        title="Add payment installment"
                        disabled={Boolean(busy) || !line.fullName.trim()}
                        onClick={() => addInstallment(line.personNo)}
                        className="text-emerald-700 hover:text-emerald-900 disabled:opacity-40"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        title="Delete"
                        onClick={() => void removeLine(line.rowKey)}
                        className="text-rose-600 hover:text-rose-800"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              <tr className="bg-emerald-50 font-bold">
                <td className="border border-slate-400 p-1.5" colSpan={7} />
                <td className="border border-slate-400 p-1.5 text-center">Total =</td>
                <td className="border border-slate-400 p-1.5 text-right font-mono">{moneyText(totals.amount)}</td>
                <td className="border border-slate-400 p-1.5" />
                <td className="border border-slate-400 p-1.5" />
                <td className="border border-slate-400 p-1.5 text-right font-mono">{moneyText(totals.actual)}</td>
                <td
                  className={`border border-slate-400 p-1.5 text-right font-mono ${
                    totals.balance < 0 ? "text-rose-700" : ""
                  }`}
                >
                  {moneyText(totals.balance)}
                </td>
                <td className="border border-slate-400 p-1.5" />
                <td className="border border-slate-400 p-1.5" />
                <td className="border border-slate-400 p-1.5" />
                <td className="border border-slate-400 p-1.5" />
              </tr>
            </tbody>
          </table>
        </div>
      )}

      {viewOpen && viewExportLines.length > 0 ? (
        <div
          className="fixed inset-0 z-[10060] flex items-center justify-center bg-black/55 p-2 sm:p-4"
          role="presentation"
          onClick={() => setViewOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="View labour payment sheet"
            className="w-full max-w-[98vw] max-h-[94vh] overflow-auto rounded-xl bg-slate-100 shadow-2xl p-3 sm:p-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sticky top-0 z-10 flex flex-wrap items-center justify-between gap-2 mb-3 bg-slate-100/95 backdrop-blur py-1">
              <div className="text-sm font-bold text-slate-800">
                View — client labour payment sheet
                {viewPersonNo != null ? ` · SL ${viewPersonNo}` : ""}
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className={`${toolBtn} border-emerald-300 bg-emerald-50 text-emerald-900`}
                  onClick={() => void downloadLabourPaymentExcel({ ...exportMeta, lines: viewExportLines })}
                >
                  Excel
                </button>
                <button
                  type="button"
                  className={`${toolBtn} border-rose-300 bg-rose-50 text-rose-900`}
                  onClick={() => void downloadLabourPaymentPdf({ ...exportMeta, lines: viewExportLines })}
                >
                  PDF
                </button>
                <button
                  type="button"
                  className={`${toolBtn} border-slate-300 bg-white`}
                  onClick={() => setViewOpen(false)}
                >
                  Close
                </button>
              </div>
            </div>
            <div className="overflow-x-auto rounded-lg border border-slate-300 bg-white shadow">
              <LabourPaymentSheetPreview {...exportMeta} lines={viewExportLines} />
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
