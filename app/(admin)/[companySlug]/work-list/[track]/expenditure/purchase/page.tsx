"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, notFound } from "next/navigation";
import { Download, FilePlus2, FolderOpen, Plus, ShoppingBag, Trash2 } from "lucide-react";
import { loadProcurementBook } from "../../../../actions";
import { friendlyPublicError, readApiJson } from "@/lib/publicErrors";
import { formatDateDmy, maskDmyInput, parseDateValue } from "@/lib/applicantFormFields";
import { moneyText } from "@/lib/purchaseGstr";
import { isWorkListTrack, workListTrackLabel, type WorkListTrack } from "@/lib/workList";
import { contractsForTrack, dutySiteOptions, workAndSiteOptions } from "@/lib/workSiteOptions";
import { downloadItemPurchaseExcel } from "@/lib/downloadItemPurchaseExcel";
import ListPicker from "@/components/admin/ListPicker";

type BillHeader = {
  vendorName: string;
  purchaseLocation: string;
  invoiceNo: string;
  purchaseDate: string;
  supplierGstin: string;
  paymentThrough: string;
  paymentMadeBy: string;
  deliveryPlace: string;
  deliveryDate: string;
  contractId: string;
};

type PurchaseRow = BillHeader & {
  rowKey: string;
  id: string;
  itemName: string;
  hsn: string;
  quantity: string;
  unit: string;
  rate: string;
  amount: string;
  taxableAmount: string;
  cgst: string;
  sgst: string;
  remarks: string;
};

const NEW_BILL_KEY = "__new__";

const cell =
  "w-full px-1.5 py-1 border-0 bg-transparent text-[11px] focus:outline-none focus:ring-1 focus:ring-amber-400 rounded";

const headerInput =
  "mt-1 w-full px-2.5 py-2 border border-slate-300 rounded-lg text-xs bg-white focus:outline-none focus:ring-2 focus:ring-amber-400";

function emptyHeader(): BillHeader {
  return {
    vendorName: "",
    purchaseLocation: "",
    invoiceNo: "",
    purchaseDate: "",
    supplierGstin: "",
    paymentThrough: "CASH",
    paymentMadeBy: "",
    deliveryPlace: "",
    deliveryDate: "",
    contractId: "",
  };
}

function headerFromRow(row: PurchaseRow): BillHeader {
  return {
    vendorName: row.vendorName || "",
    purchaseLocation: row.purchaseLocation || "",
    invoiceNo: row.invoiceNo || "",
    purchaseDate: row.purchaseDate || "",
    supplierGstin: row.supplierGstin || "",
    paymentThrough: row.paymentThrough || "CASH",
    paymentMadeBy: row.paymentMadeBy || "",
    deliveryPlace: row.deliveryPlace || "",
    deliveryDate: row.deliveryDate || "",
    contractId: row.contractId || "",
  };
}

function applyHeader(row: PurchaseRow, header: BillHeader): PurchaseRow {
  return { ...row, ...header };
}

function billKeyOf(row: { invoiceNo?: string; vendorName?: string; id?: string }): string {
  const inv = String(row.invoiceNo || "").trim().toLowerCase();
  if (inv) return `inv:${inv}`;
  const vendor = String(row.vendorName || "").trim().toLowerCase();
  if (vendor) return `vendor:${vendor}`;
  return row.id ? `row:${row.id}` : NEW_BILL_KEY;
}

function newEmptyRow(header?: BillHeader): PurchaseRow {
  return {
    rowKey: `pur-${crypto.randomUUID()}`,
    id: "",
    itemName: "",
    hsn: "",
    quantity: "",
    unit: "Pcs",
    rate: "",
    amount: "",
    taxableAmount: "",
    cgst: "",
    sgst: "",
    remarks: "",
    ...(header || emptyHeader()),
  };
}

function mapServerRow(row: any): PurchaseRow {
  return {
    rowKey: `pur-${row.id}`,
    id: row.id,
    itemName: row.itemName || "",
    hsn: row.hsn || "",
    quantity: row.quantity == null ? "" : String(row.quantity),
    unit: row.unit || "",
    rate: row.rate == null ? "" : String(row.rate),
    amount: row.amount == null ? "" : String(row.amount),
    taxableAmount: row.taxableAmount == null ? "" : String(row.taxableAmount),
    cgst: row.cgst == null ? "" : String(row.cgst),
    sgst: row.sgst == null ? "" : String(row.sgst),
    vendorName: row.vendorName || "",
    purchaseLocation: row.purchaseLocation || "",
    invoiceNo: row.invoiceNo || "",
    purchaseDate: formatDateDmy(row.purchaseDate, ""),
    supplierGstin: row.supplierGstin || "",
    paymentThrough: row.paymentThrough || "CASH",
    paymentMadeBy: row.paymentMadeBy || "",
    deliveryPlace: row.deliveryPlace || "",
    deliveryDate: formatDateDmy(row.deliveryDate, ""),
    remarks: row.remarks || "",
    contractId: row.contractId || "",
  };
}

function withAmount(row: PurchaseRow, patch: Partial<PurchaseRow>): PurchaseRow {
  const next = { ...row, ...patch };
  if (patch.quantity != null || patch.rate != null) {
    const qty = Number(next.quantity);
    const rate = Number(next.rate);
    if (Number.isFinite(qty) && Number.isFinite(rate) && next.quantity !== "" && next.rate !== "") {
      const line = String(Math.round(qty * rate * 100) / 100);
      next.amount = line;
      if (patch.taxableAmount == null && (row.taxableAmount === "" || row.taxableAmount === row.amount)) {
        next.taxableAmount = line;
      }
    }
  }
  if (patch.amount != null && patch.taxableAmount == null && (row.taxableAmount === "" || row.taxableAmount === row.amount)) {
    next.taxableAmount = next.amount;
  }
  return next;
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

export default function ItemPurchasePage() {
  const params = useParams();
  const companySlug = params?.companySlug as string;
  const trackParam = params?.track as string;
  if (!isWorkListTrack(trackParam)) notFound();
  const track = trackParam as WorkListTrack;

  const [company, setCompany] = useState<any>(null);
  const [allRows, setAllRows] = useState<PurchaseRow[]>([]);
  const [activeBillKey, setActiveBillKey] = useState<string>(NEW_BILL_KEY);
  const [bill, setBill] = useState<BillHeader>(emptyHeader());
  const [rows, setRows] = useState<PurchaseRow[]>([newEmptyRow()]);
  const [contracts, setContracts] = useState<any[]>([]);
  const [sites, setSites] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyKey, setBusyKey] = useState("");
  const [headerSaving, setHeaderSaving] = useState(false);

  const billList = useMemo(() => {
    const map = new Map<
      string,
      { key: string; vendorName: string; invoiceNo: string; purchaseDate: string; lineCount: number; taxable: number }
    >();
    for (const row of allRows) {
      if (!row.id) continue;
      const key = billKeyOf(row);
      const cur = map.get(key);
      const taxable = Number(row.taxableAmount || row.amount) || 0;
      if (!cur) {
        map.set(key, {
          key,
          vendorName: row.vendorName || "Shop",
          invoiceNo: row.invoiceNo || "(no bill no)",
          purchaseDate: row.purchaseDate || "",
          lineCount: 1,
          taxable,
        });
      } else {
        cur.lineCount += 1;
        cur.taxable += taxable;
        if (!cur.purchaseDate && row.purchaseDate) cur.purchaseDate = row.purchaseDate;
      }
    }
    return Array.from(map.values()).sort((a, b) =>
      String(b.purchaseDate).localeCompare(String(a.purchaseDate)),
    );
  }, [allRows]);

  function openBill(key: string) {
    if (key === NEW_BILL_KEY) {
      const header = emptyHeader();
      setActiveBillKey(NEW_BILL_KEY);
      setBill(header);
      setRows([newEmptyRow(header)]);
      return;
    }
    const lines = allRows.filter((r) => billKeyOf(r) === key);
    if (!lines.length) {
      openBill(NEW_BILL_KEY);
      return;
    }
    setActiveBillKey(key);
    setBill(headerFromRow(lines[0]));
    setRows(lines);
  }

  function startNewBill() {
    // Current bill lines stay saved in allRows; open a blank bill for the next invoice.
    openBill(NEW_BILL_KEY);
  }

  function closeBillAndNew() {
    if (!bill.invoiceNo.trim() && rows.some((r) => r.itemName.trim() && !r.id)) {
      if (!confirm("This bill has unsaved item lines and no Bill No yet. Start a new bill anyway?")) return;
    }
    startNewBill();
  }

  function loadData() {
    setLoading(true);
    loadProcurementBook(companySlug)
      .then((data) => {
        const mapped = (data.purchases || []).map(mapServerRow);
        setAllRows(mapped);
        setContracts(data.contracts || []);
        setSites(data.sites || []);
        setCompany(data.company || null);
        setError("");
        if (mapped.length) {
          const firstKey = billKeyOf(mapped[0]);
          const lines = mapped.filter((r) => billKeyOf(r) === firstKey);
          setActiveBillKey(firstKey);
          setBill(headerFromRow(lines[0]));
          setRows(lines);
        } else {
          openBill(NEW_BILL_KEY);
        }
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
  }, [companySlug]);

  const trackContracts = useMemo(() => contractsForTrack(contracts, track), [contracts, track]);
  const workOptions = useMemo(() => workAndSiteOptions(contracts, sites, track), [contracts, sites, track]);
  const siteOptions = useMemo(() => dutySiteOptions(sites), [sites]);

  const sheetTotals = useMemo(() => {
    return rows.reduce(
      (acc, row) => {
        acc.taxable += Number(row.taxableAmount || row.amount) || 0;
        acc.cgst += Number(row.cgst) || 0;
        acc.sgst += Number(row.sgst) || 0;
        acc.amount += Number(row.amount) || 0;
        return acc;
      },
      { taxable: 0, cgst: 0, sgst: 0, amount: 0 },
    );
  }, [rows]);

  const companyName = company?.legalName || company?.shortName || "M/s. N.K. Enterprise";
  const savedRows = rows.filter((r) => r.id);
  const isNewBill = activeBillKey === NEW_BILL_KEY;

  function patchRow(rowKey: string, patch: Partial<PurchaseRow>) {
    setRows((prev) => prev.map((row) => (row.rowKey === rowKey ? withAmount(row, patch) : row)));
  }

  async function persistRowData(row: PurchaseRow, header = bill) {
    const merged = applyHeader(row, header);
    if (!merged.itemName.trim() || !merged.vendorName.trim()) return null;

    setBusyKey(merged.rowKey);
    try {
      const res = await fetch(`/api/admin/${companySlug}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: merged.id ? "UPDATE_PURCHASE" : "CREATE_PURCHASE",
          id: merged.id || undefined,
          itemName: merged.itemName,
          hsn: merged.hsn,
          quantity: merged.quantity,
          unit: merged.unit,
          rate: merged.rate,
          amount: merged.amount,
          taxableAmount: merged.taxableAmount || merged.amount,
          cgst: merged.cgst,
          sgst: merged.sgst,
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
          contractId: merged.contractId || null,
        }),
      });
      const data = await readApiJson(res);
      if (!res.ok) throw new Error(data?.error || "Could not save.");

      const saved: PurchaseRow = {
        ...merged,
        id: data?.id || merged.id,
        rowKey: data?.id ? `pur-${data.id}` : merged.rowKey,
      };

      setRows((prev) => prev.map((r) => (r.rowKey === merged.rowKey ? saved : applyHeader(r, header))));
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
      if (row) void persistRowData(row, bill);
      return prev;
    });
  }

  function patchBill(patch: Partial<BillHeader>) {
    setBill((prev) => ({ ...prev, ...patch }));
  }

  async function applyBillHeaderToOpenLines(nextBill?: BillHeader) {
    const header = nextBill || bill;
    setBill(header);
    const nextRows = rows.map((row) => applyHeader(row, header));
    setRows(nextRows);
    const toSave = nextRows.filter((r) => r.id && r.itemName.trim() && header.vendorName.trim());
    if (!toSave.length) return;
    setHeaderSaving(true);
    try {
      for (const row of toSave) {
        await persistRowData(row, header);
      }
      if (header.invoiceNo.trim()) {
        setActiveBillKey(billKeyOf(header));
      }
    } finally {
      setHeaderSaving(false);
    }
  }

  async function removeRow(rowKey: string) {
    const row = rows.find((r) => r.rowKey === rowKey);
    if (!row) return;
    if (!row.id) {
      setRows((prev) => {
        const next = prev.filter((r) => r.rowKey !== rowKey);
        return next.length ? next : [newEmptyRow(bill)];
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
        return next.length ? next : [newEmptyRow(bill)];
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
          <Link href={`/${companySlug}/work-list`} className="font-semibold text-blue-700 hover:underline">
            Work Index
          </Link>
          <span>/</span>
          <Link href={`/${companySlug}/work-list/${track}`} className="font-semibold text-blue-700 hover:underline">
            {workListTrackLabel(track)}
          </Link>
          <span>/</span>
          <Link
            href={`/${companySlug}/work-list/${track}/expenditure`}
            className="font-semibold text-blue-700 hover:underline"
          >
            Work Expenditure
          </Link>
          <span>/</span>
          <span className="font-bold text-slate-700">Items Purchase</span>
        </div>
        <span className="inline-flex items-center gap-1.5 text-[11px] uppercase font-extrabold tracking-wider bg-amber-50 text-amber-800 border border-amber-200 px-2 py-0.5 rounded-md">
          <ShoppingBag className="h-3.5 w-3.5" strokeWidth={2} aria-hidden />
          Items Purchase
        </span>
        <h1 className="text-2xl font-bold text-slate-900 mt-2">{companyName}</h1>
        <p className="text-sm text-slate-500">
          Open one bill at a time. Fill the bill header once, add item lines, then{" "}
          <span className="font-semibold text-slate-700">Close bill & new</span> for the next invoice.
        </p>
        {workOptions.length > 0 ? (
          <div className="mt-3 flex flex-wrap gap-1.5 max-w-3xl">
            {workOptions.map((opt) => (
              <span
                key={opt.value}
                className="inline-flex items-center px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-700"
              >
                {opt.label}
              </span>
            ))}
          </div>
        ) : null}
      </div>

      {error ? <div className="p-3 text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl">{error}</div> : null}

      {loading ? (
        <div className="p-10 text-center text-slate-500 bg-white border border-slate-200 rounded-xl">Loading...</div>
      ) : (
        <>
          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-black text-slate-900">Saved bills</h2>
                <p className="text-[11px] text-slate-500">Click a bill to open it, or start a new one.</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={startNewBill}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-bold rounded-lg border border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100"
                >
                  <FilePlus2 className="h-3.5 w-3.5" aria-hidden />
                  New bill
                </button>
                <button
                  type="button"
                  onClick={closeBillAndNew}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-bold rounded-lg bg-amber-700 hover:bg-amber-800 text-white"
                >
                  Close bill &amp; new
                </button>
              </div>
            </div>

            {billList.length ? (
              <div className="flex flex-wrap gap-2">
                {billList.map((b) => {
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
                        {b.invoiceNo}
                      </div>
                      <div className="text-[11px] text-slate-600 mt-0.5 truncate">{b.vendorName}</div>
                      <div className="text-[10px] text-slate-500 mt-1">
                        {b.lineCount} line{b.lineCount === 1 ? "" : "s"}
                        {b.purchaseDate ? ` · ${b.purchaseDate}` : ""}
                        {" · "}₹{moneyText(b.taxable)}
                      </div>
                    </button>
                  );
                })}
              </div>
            ) : (
              <p className="text-xs text-slate-500">No saved bills yet. Fill the header and add the first item line.</p>
            )}
          </section>

          <section className="rounded-2xl border border-amber-200 bg-amber-50/40 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-black text-slate-900">
                  {isNewBill ? "New bill header" : "Open bill header"}
                </h2>
                <p className="text-[11px] text-slate-500">
                  Shop, bill no, GST and site — once for this invoice only.
                </p>
              </div>
              <button
                type="button"
                disabled={headerSaving || !bill.vendorName.trim()}
                onClick={() => void applyBillHeaderToOpenLines()}
                className="px-3 py-1.5 text-[11px] font-bold rounded-lg bg-amber-700 hover:bg-amber-800 text-white disabled:opacity-50"
              >
                {headerSaving ? "Saving…" : "Apply header to lines"}
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <label className="text-[11px] font-bold text-slate-600 block">
                Shop Name (Purchase From)
                <input
                  value={bill.vendorName}
                  onChange={(e) => patchBill({ vendorName: e.target.value })}
                  onBlur={() => void applyBillHeaderToOpenLines()}
                  placeholder="e.g. SHREE DURGA ENTERPRISES"
                  className={headerInput}
                />
              </label>
              <label className="text-[11px] font-bold text-slate-600 block">
                Bill No
                <input
                  value={bill.invoiceNo}
                  onChange={(e) => patchBill({ invoiceNo: e.target.value })}
                  onBlur={() => void applyBillHeaderToOpenLines()}
                  placeholder="e.g. SDE/26-27/1085"
                  className={`${headerInput} font-mono`}
                />
              </label>
              <label className="text-[11px] font-bold text-slate-600 block">
                Bill Date
                <input
                  value={bill.purchaseDate}
                  onChange={(e) => patchBill({ purchaseDate: maskDmyInput(e.target.value) })}
                  onBlur={() => void applyBillHeaderToOpenLines()}
                  placeholder="dd-mm-yyyy"
                  inputMode="numeric"
                  className={`${headerInput} font-mono`}
                />
              </label>
              <label className="text-[11px] font-bold text-slate-600 block">
                GST No. (If Any)
                <input
                  value={bill.supplierGstin}
                  onChange={(e) => patchBill({ supplierGstin: e.target.value.toUpperCase() })}
                  onBlur={() => void applyBillHeaderToOpenLines()}
                  className={`${headerInput} font-mono`}
                />
              </label>
              <label className="text-[11px] font-bold text-slate-600 block">
                Purchase Location
                <div className="mt-1">
                  <ListPicker
                    value={bill.purchaseLocation}
                    options={siteOptions}
                    placeholder="Select site"
                    onChange={(value) => {
                      const next = { ...bill, purchaseLocation: value };
                      setBill(next);
                      void applyBillHeaderToOpenLines(next);
                    }}
                    emptyHint="No sites"
                    allowCustom
                    customPlaceholder="Type site"
                  />
                </div>
              </label>
              <label className="text-[11px] font-bold text-slate-600 block">
                Delivery Place
                <div className="mt-1">
                  <ListPicker
                    value={bill.deliveryPlace}
                    options={siteOptions}
                    placeholder="Select site"
                    onChange={(value) => {
                      const next = { ...bill, deliveryPlace: value };
                      setBill(next);
                      void applyBillHeaderToOpenLines(next);
                    }}
                    emptyHint="No sites"
                    allowCustom
                    customPlaceholder="Type site"
                  />
                </div>
              </label>
              <label className="text-[11px] font-bold text-slate-600 block">
                Delivery Date
                <input
                  value={bill.deliveryDate}
                  onChange={(e) => patchBill({ deliveryDate: maskDmyInput(e.target.value) })}
                  onBlur={() => void applyBillHeaderToOpenLines()}
                  placeholder="dd-mm-yyyy"
                  inputMode="numeric"
                  className={`${headerInput} font-mono`}
                />
              </label>
              <label className="text-[11px] font-bold text-slate-600 block">
                Payment Through
                <select
                  value={bill.paymentThrough}
                  onChange={(e) => {
                    const next = { ...bill, paymentThrough: e.target.value };
                    setBill(next);
                    void applyBillHeaderToOpenLines(next);
                  }}
                  className={headerInput}
                >
                  <option value="ONLINE">Online</option>
                  <option value="CASH">Cash</option>
                  <option value="UPI">UPI</option>
                </select>
              </label>
              <label className="text-[11px] font-bold text-slate-600 block">
                Payment made By
                <input
                  value={bill.paymentMadeBy}
                  onChange={(e) => patchBill({ paymentMadeBy: e.target.value })}
                  onBlur={() => void applyBillHeaderToOpenLines()}
                  className={headerInput}
                />
              </label>
              <label className="text-[11px] font-bold text-slate-600 block sm:col-span-2 lg:col-span-3">
                Link to project
                <select
                  value={bill.contractId}
                  onChange={(e) => {
                    const next = { ...bill, contractId: e.target.value };
                    setBill(next);
                    void applyBillHeaderToOpenLines(next);
                  }}
                  className={headerInput}
                >
                  <option value="">General</option>
                  {trackContracts.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.workName || c.clientName}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </section>

          <div className="flex flex-wrap gap-2 justify-end">
            <button
              type="button"
              onClick={() =>
                void downloadItemPurchaseExcel({
                  companyName,
                  rows: savedRows.length
                    ? savedRows.map((r) => ({
                        ...applyHeader(r, bill),
                        quantity: r.quantity === "" ? null : Number(r.quantity),
                        rate: r.rate === "" ? null : Number(r.rate),
                        taxableAmount:
                          r.taxableAmount === "" ? Number(r.amount) || 0 : Number(r.taxableAmount) || 0,
                        cgst: r.cgst === "" ? 0 : Number(r.cgst) || 0,
                        sgst: r.sgst === "" ? 0 : Number(r.sgst) || 0,
                        amount: Number(r.amount) || 0,
                        purchaseDate: parseDateValue(bill.purchaseDate || r.purchaseDate)?.toISOString().slice(0, 10),
                        deliveryDate: parseDateValue(bill.deliveryDate || r.deliveryDate)?.toISOString().slice(0, 10),
                      }))
                    : [],
                })
              }
              disabled={!savedRows.length}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-bold rounded-lg disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" aria-hidden />
              Download this bill Excel
            </button>
            <button
              type="button"
              onClick={() => setRows((prev) => [...prev, newEmptyRow(bill)])}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-amber-700 hover:bg-amber-800 text-white text-[11px] font-bold rounded-lg"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden />
              Add item line
            </button>
          </div>

          <div className="overflow-x-auto border border-slate-400 bg-white rounded-lg shadow-sm">
            <table className="min-w-[1200px] w-full text-[10px] text-slate-800 border-collapse">
              <thead>
                <tr className="bg-slate-100">
                  <th className="border border-slate-400 p-1.5 text-center min-w-[48px]">SL No.</th>
                  <th className="border border-slate-400 p-1.5 text-center min-w-[220px]">Item / Description</th>
                  <th className="border border-slate-400 p-1.5 text-center min-w-[72px]">HSN / SAC</th>
                  <th className="border border-slate-400 p-1.5 text-center min-w-[72px]">Quantity</th>
                  <th className="border border-slate-400 p-1.5 text-center min-w-[64px]">Unit</th>
                  <th className="border border-slate-400 p-1.5 text-center min-w-[80px]">Rate</th>
                  <th className="border border-slate-400 p-1.5 text-center min-w-[96px]">Taxable Amount</th>
                  <th className="border border-slate-400 p-1.5 text-center min-w-[88px]">CGST</th>
                  <th className="border border-slate-400 p-1.5 text-center min-w-[88px]">SGST</th>
                  <th className="border border-slate-400 p-1.5 text-center min-w-[96px]">Amount</th>
                  <th className="border border-slate-400 p-1.5 text-center min-w-[140px]">Remarks</th>
                  <th className="border border-slate-400 p-1.5 text-center min-w-[56px]"> </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row, i) => (
                  <tr key={row.rowKey} className="hover:bg-amber-50/40">
                    <td className="border border-slate-400 p-1.5 text-center font-mono">{i + 1}</td>
                    <td className="border border-slate-400 p-0.5">
                      <input
                        value={row.itemName}
                        onChange={(e) => patchRow(row.rowKey, { itemName: e.target.value })}
                        onBlur={() => void persistRow(row.rowKey)}
                        placeholder="Item / Description"
                        className={cell}
                      />
                    </td>
                    <td className="border border-slate-400 p-0.5">
                      <input
                        value={row.hsn}
                        onChange={(e) => patchRow(row.rowKey, { hsn: e.target.value })}
                        onBlur={() => void persistRow(row.rowKey)}
                        placeholder="HSN"
                        className={`${cell} font-mono text-center`}
                      />
                    </td>
                    <td className="border border-slate-400 p-0.5">
                      <input
                        type="number"
                        step="0.001"
                        value={row.quantity}
                        onChange={(e) => patchRow(row.rowKey, { quantity: e.target.value })}
                        onBlur={() => void persistRow(row.rowKey)}
                        className={`${cell} text-right font-mono`}
                      />
                    </td>
                    <td className="border border-slate-400 p-0.5">
                      <input
                        value={row.unit}
                        onChange={(e) => patchRow(row.rowKey, { unit: e.target.value })}
                        onBlur={() => void persistRow(row.rowKey)}
                        className={`${cell} text-center`}
                      />
                    </td>
                    <td className="border border-slate-400 p-0.5">
                      <input
                        type="number"
                        step="0.01"
                        value={row.rate}
                        onChange={(e) => patchRow(row.rowKey, { rate: e.target.value })}
                        onBlur={() => void persistRow(row.rowKey)}
                        className={`${cell} text-right font-mono`}
                      />
                    </td>
                    <td className="border border-slate-400 p-0.5">
                      <input
                        type="number"
                        step="0.01"
                        value={row.taxableAmount}
                        onChange={(e) => patchRow(row.rowKey, { taxableAmount: e.target.value })}
                        onBlur={() => void persistRow(row.rowKey)}
                        className={`${cell} text-right font-mono`}
                      />
                    </td>
                    <td className="border border-slate-400 p-0.5">
                      <input
                        type="number"
                        step="0.01"
                        value={row.cgst}
                        onChange={(e) => patchRow(row.rowKey, { cgst: e.target.value })}
                        onBlur={() => void persistRow(row.rowKey)}
                        className={`${cell} text-right font-mono`}
                      />
                    </td>
                    <td className="border border-slate-400 p-0.5">
                      <input
                        type="number"
                        step="0.01"
                        value={row.sgst}
                        onChange={(e) => patchRow(row.rowKey, { sgst: e.target.value })}
                        onBlur={() => void persistRow(row.rowKey)}
                        className={`${cell} text-right font-mono`}
                      />
                    </td>
                    <td className="border border-slate-400 p-0.5">
                      <input
                        type="number"
                        step="0.01"
                        value={row.amount}
                        onChange={(e) => patchRow(row.rowKey, { amount: e.target.value })}
                        onBlur={() => void persistRow(row.rowKey)}
                        className={`${cell} text-right font-mono font-semibold`}
                      />
                    </td>
                    <td className="border border-slate-400 p-0.5">
                      <input
                        value={row.remarks}
                        onChange={(e) => patchRow(row.rowKey, { remarks: e.target.value })}
                        onBlur={() => persistRow(row.rowKey)}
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
                ))}
                <tr className="bg-amber-50 font-bold">
                  <td className="border border-slate-400 p-1.5 text-right" colSpan={6}>
                    Total=
                  </td>
                  <td className="border border-slate-400 p-1.5 text-right font-mono">
                    {moneyText(sheetTotals.taxable)}
                  </td>
                  <td className="border border-slate-400 p-1.5 text-right font-mono">
                    {moneyText(sheetTotals.cgst)}
                  </td>
                  <td className="border border-slate-400 p-1.5 text-right font-mono">
                    {moneyText(sheetTotals.sgst)}
                  </td>
                  <td className="border border-slate-400 p-1.5 text-right font-mono">
                    {moneyText(sheetTotals.amount)}
                  </td>
                  <td className="border border-slate-400 p-1.5" colSpan={2} />
                </tr>
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
