"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useSearchParams, notFound } from "next/navigation";
import { Download, FilePlus2, FolderOpen, Plus, ShoppingBag, Trash2 } from "lucide-react";
import { loadProcurementBook } from "../../../../actions";
import { friendlyPublicError, readApiJson } from "@/lib/publicErrors";
import { formatDateDmy, maskDmyInput, parseDateValue } from "@/lib/applicantFormFields";
import { moneyText } from "@/lib/purchaseGstr";
import { isWorkListTrack, workListTrackLabel, type WorkListTrack } from "@/lib/workList";
import { financialYearLabel, isFinancialYear, withFinancialYear } from "@/lib/financialYear";
import { contractsForTrack, dutySiteOptions, workAndSiteOptions } from "@/lib/workSiteOptions";
import { downloadItemPurchaseExcel } from "@/lib/downloadItemPurchaseExcel";
import ListPicker from "@/components/admin/ListPicker";

/** Typed once on SL No. 1 of the open bill (Excel columns — not a separate header form). */
type CommonFields = {
  vendorName: string;
  purchaseLocation: string;
  invoiceNo: string;
  purchaseDate: string;
  supplierGstin: string;
  paymentThrough: string;
  paymentMadeBy: string;
  deliveryCharge: string;
  cgstRate: string;
  sgstRate: string;
};

type PurchaseRow = CommonFields & {
  rowKey: string;
  id: string;
  itemName: string;
  quantity: string;
  unit: string;
  rate: string;
  amount: string;
  remarks: string;
  deliveryPlace: string;
  deliveryDate: string;
  contractId: string;
  nameOfWork: string;
};

const NEW_BILL_KEY = "__new__";

const DEFAULT_ADDRESS =
  "F-3/2, 3RD FLOOR, NABANIR APARTMENT, MOHISHGOTE-DHALIPARA, KRISHNAPUR, NEW TOWN, NORTH TWENTY FOUR PARGANAS, WEST BENGAL 700102";

const GST_RATE_OPTIONS = [
  { value: "NIL", label: "Nil" },
  { value: "5", label: "5%" },
  { value: "12", label: "12%" },
  { value: "18", label: "18%" },
] as const;

const cell =
  "w-full px-1.5 py-1 border-0 bg-transparent text-[11px] focus:outline-none focus:ring-1 focus:ring-amber-400 rounded";

function rateToPercent(value: string) {
  if (!value || value === "NIL") return 0;
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

function emptyCommon(): CommonFields {
  return {
    vendorName: "",
    purchaseLocation: "",
    invoiceNo: "",
    purchaseDate: "",
    supplierGstin: "",
    paymentThrough: "CASH",
    paymentMadeBy: "",
    deliveryCharge: "",
    cgstRate: "NIL",
    sgstRate: "NIL",
  };
}

function pickCommon(row: Partial<CommonFields>): CommonFields {
  return {
    vendorName: row.vendorName || "",
    purchaseLocation: row.purchaseLocation || "",
    invoiceNo: row.invoiceNo || "",
    purchaseDate: row.purchaseDate || "",
    supplierGstin: row.supplierGstin || "",
    paymentThrough: row.paymentThrough || "CASH",
    paymentMadeBy: row.paymentMadeBy || "",
    deliveryCharge: row.deliveryCharge || "",
    cgstRate: row.cgstRate || "NIL",
    sgstRate: row.sgstRate || "NIL",
  };
}

function billKeyOf(row: { invoiceNo?: string; vendorName?: string; id?: string }) {
  const inv = String(row.invoiceNo || "").trim().toLowerCase();
  if (inv) return `inv:${inv}`;
  const vendor = String(row.vendorName || "").trim().toLowerCase();
  if (vendor) return `vendor:${vendor}`;
  return row.id ? `row:${row.id}` : NEW_BILL_KEY;
}

function newEmptyRow(common?: Partial<CommonFields>, nameOfWork = ""): PurchaseRow {
  return {
    rowKey: `pur-${crypto.randomUUID()}`,
    id: "",
    itemName: "",
    quantity: "",
    unit: "Pcs",
    rate: "",
    amount: "",
    remarks: "",
    deliveryPlace: "",
    deliveryDate: "",
    contractId: "",
    nameOfWork,
    ...emptyCommon(),
    ...pickCommon(common || {}),
  };
}

function mapServerRow(row: any): PurchaseRow {
  return {
    rowKey: `pur-${row.id}`,
    id: row.id,
    itemName: row.itemName || "",
    quantity: row.quantity == null ? "" : String(row.quantity),
    unit: row.unit || "",
    rate: row.rate == null ? "" : String(row.rate),
    amount: row.amount == null ? "" : String(row.amount),
    remarks: row.remarks || "",
    deliveryPlace: row.deliveryPlace || "",
    deliveryDate: formatDateDmy(row.deliveryDate, ""),
    vendorName: row.vendorName || "",
    purchaseLocation: row.purchaseLocation || "",
    invoiceNo: row.invoiceNo || "",
    purchaseDate: formatDateDmy(row.purchaseDate, ""),
    supplierGstin: row.supplierGstin || "",
    paymentThrough: row.paymentThrough || "CASH",
    paymentMadeBy: row.paymentMadeBy || "",
    deliveryCharge: row.deliveryCharge == null ? "" : String(row.deliveryCharge),
    cgstRate: row.cgstRate || "NIL",
    sgstRate: row.sgstRate || "NIL",
    contractId: row.contractId || "",
    nameOfWork:
      row.nameOfWork ||
      row.contract?.workName ||
      row.contract?.clientName ||
      "",
  };
}

function withAmount(row: PurchaseRow, patch: Partial<PurchaseRow>): PurchaseRow {
  const next = { ...row, ...patch };
  if (patch.quantity != null || patch.rate != null) {
    const qty = Number(next.quantity);
    const rate = Number(next.rate);
    if (Number.isFinite(qty) && Number.isFinite(rate) && next.quantity !== "" && next.rate !== "") {
      next.amount = String(Math.round(qty * rate * 100) / 100);
    }
  }
  return next;
}

function stampCommon(list: PurchaseRow[], common: CommonFields): PurchaseRow[] {
  return list.map((row) => ({ ...row, ...common }));
}

function upsertAllRows(list: PurchaseRow[], row: PurchaseRow) {
  const idx = list.findIndex((r) => r.id && row.id && r.id === row.id);
  if (idx >= 0) {
    const next = list.slice();
    next[idx] = row;
    return next;
  }
  if (row.id) return [row, ...list.filter((r) => r.rowKey !== row.rowKey)];
  return list;
}

function paymentLabel(value: string) {
  const v = String(value || "").toUpperCase();
  if (v === "ONLINE") return "Online";
  if (v === "UPI") return "UPI";
  if (v === "CASH") return "Cash";
  return value || "";
}

function RateSelect({
  value,
  onChange,
  onBlur,
}: {
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
}) {
  return (
    <select
      value={value || "NIL"}
      onChange={(e) => onChange(e.target.value)}
      onBlur={onBlur}
      className={`${cell} cursor-pointer`}
    >
      {GST_RATE_OPTIONS.map((opt) => (
        <option key={opt.value} value={opt.value}>
          {opt.label}
        </option>
      ))}
    </select>
  );
}

export default function ItemPurchasePage() {
  const params = useParams();
  const searchParams = useSearchParams();
  const companySlug = params?.companySlug as string;
  const trackParam = params?.track as string;
  if (!isWorkListTrack(trackParam)) notFound();
  const track = trackParam as WorkListTrack;
  const fyParam = searchParams?.get("fy");
  const financialYear = isFinancialYear(fyParam) ? fyParam : null;

  const [company, setCompany] = useState<any>(null);
  const [allRows, setAllRows] = useState<PurchaseRow[]>([]);
  const [activeBillKey, setActiveBillKey] = useState<string>(NEW_BILL_KEY);
  const [rows, setRows] = useState<PurchaseRow[]>([newEmptyRow()]);
  const [contracts, setContracts] = useState<any[]>([]);
  const [sites, setSites] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyKey, setBusyKey] = useState("");
  const [filterNameOfWork, setFilterNameOfWork] = useState("");

  const billList = useMemo(() => {
    const work = filterNameOfWork.trim().toLowerCase();
    const map = new Map<
      string,
      { key: string; vendorName: string; invoiceNo: string; purchaseDate: string; lineCount: number; amount: number }
    >();
    for (const row of allRows) {
      if (!row.id) continue;
      if (work && String(row.nameOfWork || "").trim().toLowerCase() !== work) continue;
      const key = billKeyOf(row);
      const cur = map.get(key);
      const amount = Number(row.amount) || 0;
      if (!cur) {
        map.set(key, {
          key,
          vendorName: row.vendorName || "Shop",
          invoiceNo: row.invoiceNo || "(no bill no)",
          purchaseDate: row.purchaseDate || "",
          lineCount: 1,
          amount,
        });
      } else {
        cur.lineCount += 1;
        cur.amount += amount;
        if (!cur.purchaseDate && row.purchaseDate) cur.purchaseDate = row.purchaseDate;
      }
    }
    return Array.from(map.values()).sort((a, b) =>
      String(b.purchaseDate).localeCompare(String(a.purchaseDate)),
    );
  }, [allRows, filterNameOfWork]);

  const common = useMemo(() => pickCommon(rows[0] || emptyCommon()), [rows]);

  function openBill(key: string) {
    if (key === NEW_BILL_KEY) {
      setActiveBillKey(NEW_BILL_KEY);
      setRows([newEmptyRow(undefined, filterNameOfWork)]);
      return;
    }
    const lines = allRows.filter((r) => billKeyOf(r) === key);
    if (!lines.length) {
      openBill(NEW_BILL_KEY);
      return;
    }
    const shared = pickCommon(lines[0]);
    setActiveBillKey(key);
    setRows(stampCommon(lines, shared));
  }

  function startNewBill() {
    openBill(NEW_BILL_KEY);
  }

  function loadData() {
    setLoading(true);
    loadProcurementBook(companySlug, financialYear)
      .then((data) => {
        const mapped = (data.purchases || []).map(mapServerRow);
        setAllRows(mapped);
        setContracts(data.contracts || []);
        setSites(data.sites || []);
        setCompany(data.company || null);
        setError("");
        openBill(NEW_BILL_KEY);
      })
      .catch((err) => {
        setAllRows([]);
        openBill(NEW_BILL_KEY);
        setError(friendlyPublicError(err.message || "Item purchase could not be loaded."));
      })
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [companySlug, financialYear]);

  const trackContracts = useMemo(() => contractsForTrack(contracts, track), [contracts, track]);
  const workOptions = useMemo(() => workAndSiteOptions(contracts, sites, track), [contracts, sites, track]);
  const siteOptions = useMemo(() => dutySiteOptions(sites), [sites]);

  function contractIdForWorkName(name: string) {
    const key = String(name || "").trim().toLowerCase();
    if (!key) return "";
    const match = trackContracts.find(
      (c) => String(c.workName || c.clientName || "").trim().toLowerCase() === key,
    );
    return match?.id || "";
  }

  const itemsTotal = useMemo(
    () => rows.reduce((sum, row) => sum + (Number(row.amount) || 0), 0),
    [rows],
  );
  const deliveryCharge = Number(common.deliveryCharge) || 0;
  const taxable = itemsTotal + deliveryCharge;
  const cgstAmt = Math.round(taxable * rateToPercent(common.cgstRate)) / 100;
  const sgstAmt = Math.round(taxable * rateToPercent(common.sgstRate)) / 100;
  const grandTotal = taxable + cgstAmt + sgstAmt;

  const companyName = company?.legalName || company?.shortName || "M/s. N.K. Enterprise";
  const companyAddress = DEFAULT_ADDRESS;
  const savedRows = rows.filter((r) => r.id);

  function patchLine(rowKey: string, patch: Partial<PurchaseRow>) {
    setRows((prev) => prev.map((row) => (row.rowKey === rowKey ? withAmount(row, patch) : row)));
  }

  /** Edit common Excel columns on row 1 only — stamp onto every stored line. */
  function patchCommon(patch: Partial<CommonFields>) {
    setRows((prev) => {
      if (!prev.length) return prev;
      const nextCommon = pickCommon({ ...prev[0], ...patch });
      return stampCommon(prev, nextCommon);
    });
  }

  async function persistRowData(row: PurchaseRow, shared = common) {
    const merged = { ...row, ...shared };
    if (!merged.itemName.trim() || !merged.vendorName.trim()) return null;

    const lineShare = itemsTotal > 0 ? (Number(merged.amount) || 0) / itemsTotal : 0;
    const lineCgst = Math.round(cgstAmt * lineShare * 100) / 100;
    const lineSgst = Math.round(sgstAmt * lineShare * 100) / 100;

    setBusyKey(merged.rowKey);
    try {
      const res = await fetch(`/api/admin/${companySlug}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: merged.id ? "UPDATE_PURCHASE" : "CREATE_PURCHASE",
          id: merged.id || undefined,
          itemName: merged.itemName,
          quantity: merged.quantity,
          unit: merged.unit,
          rate: merged.rate,
          amount: merged.amount,
          taxableAmount: merged.amount,
          cgst: lineCgst,
          sgst: lineSgst,
          deliveryCharge: shared.deliveryCharge === "" ? null : Number(shared.deliveryCharge),
          cgstRate: shared.cgstRate,
          sgstRate: shared.sgstRate,
          deliveryCgstRate: shared.cgstRate,
          deliverySgstRate: shared.sgstRate,
          vendorName: merged.vendorName,
          purchaseLocation: merged.purchaseLocation,
          invoiceNo: merged.invoiceNo,
          purchaseDate: parseDateValue(merged.purchaseDate)?.toISOString().slice(0, 10),
          supplierGstin: merged.supplierGstin,
          paymentThrough: merged.paymentThrough,
          paymentMadeBy: merged.paymentMadeBy,
          deliveryPlace: merged.deliveryPlace,
          deliveryDate: parseDateValue(merged.deliveryDate)?.toISOString().slice(0, 10),
          remarks: merged.remarks,
          contractId: merged.contractId || contractIdForWorkName(merged.nameOfWork) || null,
          nameOfWork: merged.nameOfWork || "",
          ...(merged.id || !financialYear ? {} : { financialYear }),
        }),
      });
      const data = await readApiJson(res);
      if (!res.ok) throw new Error(data?.error || "Could not save.");

      const saved: PurchaseRow = {
        ...merged,
        id: data?.id || merged.id,
        rowKey: data?.id ? `pur-${data.id}` : merged.rowKey,
      };

      setRows((prev) => stampCommon(
        prev.map((r) => (r.rowKey === merged.rowKey ? saved : r)),
        pickCommon(saved),
      ));
      setAllRows((prev) => upsertAllRows(prev, saved));

      const nextKey = billKeyOf(saved);
      if (activeBillKey === NEW_BILL_KEY || activeBillKey !== nextKey) {
        setActiveBillKey(nextKey);
      }
      setError("");
      return data;
    } catch (err: any) {
      setError(friendlyPublicError(err.message || "Could not save."));
      return null;
    } finally {
      setBusyKey("");
    }
  }

  function persistRow(rowKey: string) {
    setRows((prev) => {
      const row = prev.find((r) => r.rowKey === rowKey);
      if (row) void persistRowData(row, pickCommon(prev[0] || emptyCommon()));
      return prev;
    });
  }

  function persistCommonFields() {
    setRows((prev) => {
      const shared = pickCommon(prev[0] || emptyCommon());
      const stamped = stampCommon(prev, shared);
      void (async () => {
        for (const row of stamped) {
          if (!row.itemName.trim() || !shared.vendorName.trim()) continue;
          await persistRowData(row, shared);
        }
      })();
      return stamped;
    });
  }

  async function removeRow(rowKey: string) {
    const row = rows.find((r) => r.rowKey === rowKey);
    if (!row) return;
    if (!row.id) {
      setRows((prev) => {
        const next = prev.filter((r) => r.rowKey !== rowKey);
        return next.length ? next : [newEmptyRow()];
      });
      return;
    }
    if (!confirm("Delete this purchase row?")) return;
    setBusyKey(rowKey);
    try {
      const res = await fetch(`/api/admin/${companySlug}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "DELETE_PURCHASE", id: row.id }),
      });
      const data = await readApiJson(res);
      if (!res.ok) throw new Error(data?.error || "Could not delete.");
      setAllRows((prev) => prev.filter((r) => r.id !== row.id));
      setRows((prev) => {
        const next = prev.filter((r) => r.rowKey !== rowKey);
        return next.length ? next : [newEmptyRow()];
      });
    } catch (err: any) {
      setError(friendlyPublicError(err.message || "Could not delete."));
    } finally {
      setBusyKey("");
    }
  }

  return (
    <div className="space-y-5">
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
          <span className="font-bold text-slate-700">Items Purchase</span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-[11px] uppercase font-extrabold tracking-wider bg-amber-50 text-amber-800 border border-amber-200 px-2 py-0.5 rounded-md">
            <ShoppingBag className="h-3.5 w-3.5" strokeWidth={2} aria-hidden />
            Items Purchase
          </span>
          {financialYear ? (
            <span className="text-xs font-semibold bg-slate-100 text-slate-700 px-2.5 py-1 rounded-md border border-slate-200">
              {financialYearLabel(financialYear)}
            </span>
          ) : null}
        </div>
        <h1 className="text-xl font-black text-slate-900 mt-2 tracking-tight">{companyName}</h1>
        <p className="text-[11px] text-slate-500 max-w-3xl leading-snug">{companyAddress}</p>
        <p className="text-sm text-slate-500 mt-1">
          Excel sheet only. Type shop / bill / payment / delivery charge / CGST% / SGST% on{" "}
          <span className="font-semibold">SL No. 1</span> once (rates: Nil, 5%, 12%, 18%). Other lines leave those
          columns blank. <span className="font-semibold">New bill</span> opens a fresh sheet.
        </p>
      </div>

      {error ? <div className="p-3 text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl">{error}</div> : null}

      {loading ? (
        <div className="p-10 text-center text-slate-500 bg-white border border-slate-200 rounded-xl">Loading...</div>
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3 bg-white border border-slate-200 rounded-xl p-4">
            <label className="text-xs font-bold text-slate-700 block md:col-span-2">
              Name Of Work
              <div className="mt-1">
                <ListPicker
                  value={filterNameOfWork}
                  options={workOptions}
                  placeholder="Select name of work"
                  onChange={setFilterNameOfWork}
                  emptyHint={`No ${workListTrackLabel(track)} works yet — add in Work Register.`}
                  allowCustom
                />
              </div>
            </label>
          </div>

          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-black text-slate-900">Saved bills</h2>
                <p className="text-[11px] text-slate-500">Click Edit to open one bill sheet at a time.</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() =>
                    void downloadItemPurchaseExcel({
                      companyName,
                      companyAddress,
                      rows: savedRows.map((r, i) => ({
                        ...r,
                        ...common,
                        slNo: i + 1,
                        showCommon: i === 0,
                        quantity: r.quantity === "" ? null : Number(r.quantity),
                        rate: r.rate === "" ? null : Number(r.rate),
                        amount: Number(r.amount) || 0,
                        purchaseDate: parseDateValue(common.purchaseDate)?.toISOString().slice(0, 10),
                        deliveryDate: parseDateValue(r.deliveryDate)?.toISOString().slice(0, 10),
                        paymentThrough: paymentLabel(common.paymentThrough),
                        vendorName: i === 0 ? common.vendorName : "",
                        purchaseLocation: i === 0 ? common.purchaseLocation : "",
                        invoiceNo: i === 0 ? common.invoiceNo : "",
                        supplierGstin: i === 0 ? common.supplierGstin : "",
                        paymentMadeBy: i === 0 ? common.paymentMadeBy : "",
                      })),
                      billSummary: {
                        deliveryCharge,
                        itemCgst: cgstAmt,
                        itemSgst: sgstAmt,
                        deliveryCgst: 0,
                        deliverySgst: 0,
                        itemsTotal,
                        grandTotal,
                        cgstRate: common.cgstRate,
                        sgstRate: common.sgstRate,
                        deliveryCgstRate: "NIL",
                        deliverySgstRate: "NIL",
                      },
                    })
                  }
                  disabled={!savedRows.length}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-bold rounded-lg disabled:opacity-50"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden />
                  Download Excel
                </button>
                <button
                  type="button"
                  onClick={() => setRows((prev) => [...prev, newEmptyRow(common, filterNameOfWork)])}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-amber-300 bg-amber-50 text-amber-900 text-[11px] font-bold rounded-lg hover:bg-amber-100"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden />
                  Add row
                </button>
                <button
                  type="button"
                  onClick={startNewBill}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-amber-700 hover:bg-amber-800 text-white text-[11px] font-bold rounded-lg"
                >
                  <FilePlus2 className="h-3.5 w-3.5" aria-hidden />
                  New bill
                </button>
              </div>
            </div>

            {billList.length ? (
              <div className="flex flex-wrap gap-2">
                {billList.map((b, i) => {
                  const active = activeBillKey === b.key;
                  return (
                    <button
                      key={b.key}
                      type="button"
                      onClick={() => openBill(b.key)}
                      className={`text-left rounded-xl border px-3 py-2 min-w-[180px] transition ${
                        active
                          ? "border-amber-500 bg-amber-50 ring-1 ring-amber-300"
                          : "border-slate-200 bg-slate-50 hover:border-amber-300 hover:bg-amber-50/40"
                      }`}
                    >
                      <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-900">
                        <FolderOpen className="h-3.5 w-3.5 text-amber-700" aria-hidden />
                        Bill {i + 1}: {b.invoiceNo}
                        <span className="ml-auto text-amber-800 font-bold">Edit</span>
                      </div>
                      <div className="text-[11px] text-slate-600 mt-0.5 truncate">{b.vendorName}</div>
                    </button>
                  );
                })}
              </div>
            ) : (
              <p className="text-xs text-slate-500">No saved bills yet — fill SL No. 1 and add items.</p>
            )}
          </section>

          <div className="overflow-x-auto border border-slate-400 bg-white rounded-lg shadow-sm">
            <table className="min-w-[1900px] w-full text-[10px] text-slate-800 border-collapse">
              <thead>
                <tr className="bg-slate-100">
                  <th className="border border-slate-400 p-1.5 text-center min-w-[44px]">SL No.</th>
                  <th className="border border-slate-400 p-1.5 text-center min-w-[160px]">Item / Description</th>
                  <th className="border border-slate-400 p-1.5 text-center min-w-[72px]">Quantity</th>
                  <th className="border border-slate-400 p-1.5 text-center min-w-[56px]">Unit</th>
                  <th className="border border-slate-400 p-1.5 text-center min-w-[72px]">Rate</th>
                  <th className="border border-slate-400 p-1.5 text-center min-w-[88px]">Amount</th>
                  <th className="border border-slate-400 p-1.5 text-center min-w-[140px]">Shop Name (Purchase From)</th>
                  <th className="border border-slate-400 p-1.5 text-center min-w-[120px]">Purchase Location</th>
                  <th className="border border-slate-400 p-1.5 text-center min-w-[100px]">Bill No</th>
                  <th className="border border-slate-400 p-1.5 text-center min-w-[96px]">Bill Date</th>
                  <th className="border border-slate-400 p-1.5 text-center min-w-[110px]">GST No. (If Any)</th>
                  <th className="border border-slate-400 p-1.5 text-center min-w-[110px]">
                    Payment Through
                    <div className="font-normal text-[9px] text-slate-500">(Online/Cash/UPI)</div>
                  </th>
                  <th className="border border-slate-400 p-1.5 text-center min-w-[120px]">
                    Payment made By
                    <div className="font-normal text-[9px] text-slate-500">(Name of Person)</div>
                  </th>
                  <th className="border border-slate-400 p-1.5 text-center min-w-[100px]">Delivery Charges</th>
                  <th className="border border-slate-400 p-1.5 text-center min-w-[88px]">CGST %</th>
                  <th className="border border-slate-400 p-1.5 text-center min-w-[88px]">SGST %</th>
                  <th className="border border-slate-400 p-1.5 text-center min-w-[180px]">Name Of Work</th>
                  <th className="border border-slate-400 p-1.5 text-center min-w-[120px]">Delivery Place</th>
                  <th className="border border-slate-400 p-1.5 text-center min-w-[96px]">Delivery Date</th>
                  <th className="border border-slate-400 p-1.5 text-center min-w-[110px]">Remarks</th>
                  <th className="border border-slate-400 p-1.5 text-center min-w-[44px]"> </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row, i) => {
                  const isFirst = i === 0;
                  return (
                    <tr key={row.rowKey} className="hover:bg-amber-50/40 align-top">
                      <td className="border border-slate-400 p-1.5 text-center font-mono font-semibold">{i + 1}</td>
                      <td className="border border-slate-400 p-0.5">
                        <input
                          value={row.itemName}
                          onChange={(e) => patchLine(row.rowKey, { itemName: e.target.value })}
                          onBlur={() => void persistRow(row.rowKey)}
                          placeholder="Item / Description"
                          className={cell}
                        />
                      </td>
                      <td className="border border-slate-400 p-0.5">
                        <input
                          type="number"
                          step="0.001"
                          value={row.quantity}
                          onChange={(e) => patchLine(row.rowKey, { quantity: e.target.value })}
                          onBlur={() => void persistRow(row.rowKey)}
                          className={`${cell} text-right font-mono`}
                        />
                      </td>
                      <td className="border border-slate-400 p-0.5">
                        <input
                          value={row.unit}
                          onChange={(e) => patchLine(row.rowKey, { unit: e.target.value })}
                          onBlur={() => void persistRow(row.rowKey)}
                          className={`${cell} text-center`}
                        />
                      </td>
                      <td className="border border-slate-400 p-0.5">
                        <input
                          type="number"
                          step="0.01"
                          value={row.rate}
                          onChange={(e) => patchLine(row.rowKey, { rate: e.target.value })}
                          onBlur={() => void persistRow(row.rowKey)}
                          className={`${cell} text-right font-mono`}
                        />
                      </td>
                      <td className="border border-slate-400 p-0.5">
                        <input
                          type="number"
                          step="0.01"
                          value={row.amount}
                          onChange={(e) => patchLine(row.rowKey, { amount: e.target.value })}
                          onBlur={() => void persistRow(row.rowKey)}
                          className={`${cell} text-right font-mono font-semibold`}
                        />
                      </td>

                      {/* Common columns — only on SL No. 1 */}
                      <td className="border border-slate-400 p-0.5">
                        {isFirst ? (
                          <input
                            value={row.vendorName}
                            onChange={(e) => patchCommon({ vendorName: e.target.value })}
                            onBlur={persistCommonFields}
                            placeholder="Shop name"
                            className={cell}
                          />
                        ) : null}
                      </td>
                      <td className="border border-slate-400 p-0.5">
                        {isFirst ? (
                          <ListPicker
                            value={row.purchaseLocation}
                            options={siteOptions}
                            placeholder="Location"
                            onChange={(value) => {
                              patchCommon({ purchaseLocation: value });
                              persistCommonFields();
                            }}
                            emptyHint="No sites"
                            allowCustom
                            customPlaceholder="Type location"
                          />
                        ) : null}
                      </td>
                      <td className="border border-slate-400 p-0.5">
                        {isFirst ? (
                          <input
                            value={row.invoiceNo}
                            onChange={(e) => patchCommon({ invoiceNo: e.target.value })}
                            onBlur={persistCommonFields}
                            className={`${cell} font-mono`}
                          />
                        ) : null}
                      </td>
                      <td className="border border-slate-400 p-0.5">
                        {isFirst ? (
                          <input
                            value={row.purchaseDate}
                            onChange={(e) => patchCommon({ purchaseDate: maskDmyInput(e.target.value) })}
                            onBlur={persistCommonFields}
                            placeholder="dd-mm-yyyy"
                            inputMode="numeric"
                            className={`${cell} font-mono text-center`}
                          />
                        ) : null}
                      </td>
                      <td className="border border-slate-400 p-0.5">
                        {isFirst ? (
                          <input
                            value={row.supplierGstin}
                            onChange={(e) => patchCommon({ supplierGstin: e.target.value.toUpperCase() })}
                            onBlur={persistCommonFields}
                            className={`${cell} font-mono`}
                          />
                        ) : null}
                      </td>
                      <td className="border border-slate-400 p-0.5">
                        {isFirst ? (
                          <select
                            value={row.paymentThrough}
                            onChange={(e) => {
                              patchCommon({ paymentThrough: e.target.value });
                              persistCommonFields();
                            }}
                            className={`${cell} cursor-pointer`}
                          >
                            <option value="ONLINE">Online</option>
                            <option value="CASH">Cash</option>
                            <option value="UPI">UPI</option>
                          </select>
                        ) : null}
                      </td>
                      <td className="border border-slate-400 p-0.5">
                        {isFirst ? (
                          <input
                            value={row.paymentMadeBy}
                            onChange={(e) => patchCommon({ paymentMadeBy: e.target.value })}
                            onBlur={persistCommonFields}
                            className={cell}
                          />
                        ) : null}
                      </td>
                      <td className="border border-slate-400 p-0.5">
                        {isFirst ? (
                          <input
                            type="number"
                            step="0.01"
                            value={row.deliveryCharge}
                            onChange={(e) => patchCommon({ deliveryCharge: e.target.value })}
                            onBlur={persistCommonFields}
                            className={`${cell} text-right font-mono`}
                          />
                        ) : null}
                      </td>
                      <td className="border border-slate-400 p-0.5">
                        {isFirst ? (
                          <RateSelect
                            value={row.cgstRate}
                            onChange={(value) => {
                              patchCommon({ cgstRate: value });
                              persistCommonFields();
                            }}
                          />
                        ) : null}
                      </td>
                      <td className="border border-slate-400 p-0.5">
                        {isFirst ? (
                          <RateSelect
                            value={row.sgstRate}
                            onChange={(value) => {
                              patchCommon({ sgstRate: value });
                              persistCommonFields();
                            }}
                          />
                        ) : null}
                      </td>
                      <td className="border border-slate-400 p-0.5">
                        <ListPicker
                          value={row.nameOfWork}
                          options={workOptions}
                          placeholder="Select name of work"
                          onChange={(value) => {
                            const nameOfWork = value;
                            const contractId = contractIdForWorkName(value);
                            patchLine(row.rowKey, { nameOfWork, contractId });
                            void persistRowData({ ...row, nameOfWork, contractId }, common);
                          }}
                          emptyHint={`No ${workListTrackLabel(track)} works yet — add in Work Register.`}
                          allowCustom
                          customPlaceholder="Type name of work"
                        />
                      </td>

                      <td className="border border-slate-400 p-0.5">
                        <ListPicker
                          value={row.deliveryPlace}
                          options={siteOptions}
                          placeholder="Place"
                          onChange={(value) => {
                            patchLine(row.rowKey, { deliveryPlace: value });
                            void persistRowData({ ...row, deliveryPlace: value }, common);
                          }}
                          emptyHint="No sites"
                          allowCustom
                          customPlaceholder="Type place"
                        />
                      </td>
                      <td className="border border-slate-400 p-0.5">
                        <input
                          value={row.deliveryDate}
                          onChange={(e) => patchLine(row.rowKey, { deliveryDate: maskDmyInput(e.target.value) })}
                          onBlur={() => void persistRow(row.rowKey)}
                          placeholder="dd-mm-yyyy"
                          inputMode="numeric"
                          className={`${cell} font-mono text-center`}
                        />
                      </td>
                      <td className="border border-slate-400 p-0.5">
                        <input
                          value={row.remarks}
                          onChange={(e) => patchLine(row.rowKey, { remarks: e.target.value })}
                          onBlur={() => void persistRow(row.rowKey)}
                          className={cell}
                        />
                      </td>
                      <td className="border border-slate-400 p-1 text-center">
                        <button
                          type="button"
                          disabled={busyKey === row.rowKey}
                          onClick={() => void removeRow(row.rowKey)}
                          className="inline-flex items-center justify-center w-7 h-7 rounded text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                          aria-label="Delete row"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}

                <tr className="bg-slate-50 font-semibold">
                  <td className="border border-slate-400 p-1.5 text-right" colSpan={5}>
                    Items Total=
                  </td>
                  <td className="border border-slate-400 p-1.5 text-right font-mono">{moneyText(itemsTotal)}</td>
                  <td className="border border-slate-400 p-1.5" colSpan={15} />
                </tr>
                <tr className="bg-slate-50">
                  <td className="border border-slate-400 p-1.5 text-right" colSpan={5}>
                    Delivery Charges=
                  </td>
                  <td className="border border-slate-400 p-1.5 text-right font-mono">{moneyText(deliveryCharge)}</td>
                  <td className="border border-slate-400 p-1.5" colSpan={15} />
                </tr>
                <tr className="bg-slate-50">
                  <td className="border border-slate-400 p-1.5 text-right" colSpan={5}>
                    CGST ({common.cgstRate === "NIL" ? "Nil" : `${common.cgstRate}%`})=
                  </td>
                  <td className="border border-slate-400 p-1.5 text-right font-mono">{moneyText(cgstAmt)}</td>
                  <td className="border border-slate-400 p-1.5" colSpan={15} />
                </tr>
                <tr className="bg-slate-50">
                  <td className="border border-slate-400 p-1.5 text-right" colSpan={5}>
                    SGST ({common.sgstRate === "NIL" ? "Nil" : `${common.sgstRate}%`})=
                  </td>
                  <td className="border border-slate-400 p-1.5 text-right font-mono">{moneyText(sgstAmt)}</td>
                  <td className="border border-slate-400 p-1.5" colSpan={15} />
                </tr>
                <tr className="bg-amber-50 font-bold">
                  <td className="border border-slate-400 p-1.5 text-right" colSpan={5}>
                    Grand Total=
                  </td>
                  <td className="border border-slate-400 p-1.5 text-right font-mono">{moneyText(grandTotal)}</td>
                  <td className="border border-slate-400 p-1.5" colSpan={15} />
                </tr>
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
