"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, notFound } from "next/navigation";
import { Download, Plus, ShoppingBag, Trash2 } from "lucide-react";
import { loadProcurementBook } from "../../../../actions";
import { friendlyPublicError, readApiJson } from "@/lib/publicErrors";
import { formatDateDmy, maskDmyInput, parseDateValue } from "@/lib/applicantFormFields";
import { moneyText } from "@/lib/purchaseGstr";
import { isWorkListTrack, workListTrackLabel, type WorkListTrack } from "@/lib/workList";
import { contractsForTrack, dutySiteOptions, workAndSiteOptions } from "@/lib/workSiteOptions";
import { downloadItemPurchaseExcel } from "@/lib/downloadItemPurchaseExcel";
import ListPicker from "@/components/admin/ListPicker";

type PurchaseRow = {
  rowKey: string;
  id: string;
  itemName: string;
  quantity: string;
  unit: string;
  rate: string;
  amount: string;
  vendorName: string;
  purchaseLocation: string;
  invoiceNo: string;
  purchaseDate: string;
  supplierGstin: string;
  paymentThrough: string;
  paymentMadeBy: string;
  deliveryPlace: string;
  deliveryDate: string;
  remarks: string;
  contractId: string;
};

const cell =
  "w-full px-1.5 py-1 border-0 bg-transparent text-[11px] focus:outline-none focus:ring-1 focus:ring-amber-400 rounded";

function newEmptyRow(): PurchaseRow {
  return {
    rowKey: `pur-${crypto.randomUUID()}`,
    id: "",
    itemName: "",
    quantity: "",
    unit: "",
    rate: "",
    amount: "",
    vendorName: "",
    purchaseLocation: "",
    invoiceNo: "",
    purchaseDate: formatDateDmy(new Date().toISOString(), ""),
    supplierGstin: "",
    paymentThrough: "CASH",
    paymentMadeBy: "",
    deliveryPlace: "",
    deliveryDate: "",
    remarks: "",
    contractId: "",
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
      next.amount = String(Math.round(qty * rate * 100) / 100);
    }
  }
  return next;
}

export default function ItemPurchasePage() {
  const params = useParams();
  const companySlug = params?.companySlug as string;
  const trackParam = params?.track as string;
  if (!isWorkListTrack(trackParam)) notFound();
  const track = trackParam as WorkListTrack;

  const [company, setCompany] = useState<any>(null);
  const [rows, setRows] = useState<PurchaseRow[]>([newEmptyRow()]);
  const [contracts, setContracts] = useState<any[]>([]);
  const [sites, setSites] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyKey, setBusyKey] = useState("");

  function loadData() {
    setLoading(true);
    loadProcurementBook(companySlug)
      .then((data) => {
        const mapped = (data.purchases || []).map(mapServerRow);
        setRows(mapped.length ? mapped : [newEmptyRow()]);
        setContracts(data.contracts || []);
        setSites(data.sites || []);
        setCompany(data.company || null);
        setError("");
      })
      .catch((err) => {
        setRows([newEmptyRow()]);
        setError(friendlyPublicError(err.message || "Item purchase could not be loaded."));
      })
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    loadData();
  }, [companySlug]);

  const trackContracts = useMemo(() => contractsForTrack(contracts, track), [contracts, track]);
  const workOptions = useMemo(() => workAndSiteOptions(contracts, sites, track), [contracts, sites, track]);
  const siteOptions = useMemo(() => dutySiteOptions(sites), [sites]);

  const totalAmount = useMemo(
    () => rows.reduce((sum, row) => sum + (Number(row.amount) || 0), 0),
    [rows],
  );

  const companyName = company?.legalName || company?.shortName || "M/s. N.K. Enterprise";

  function patchRow(rowKey: string, patch: Partial<PurchaseRow>) {
    setRows((prev) => prev.map((row) => (row.rowKey === rowKey ? withAmount(row, patch) : row)));
  }

  function patchAndPersist(rowKey: string, patch: Partial<PurchaseRow>) {
    setRows((prev) => {
      const next = prev.map((row) => (row.rowKey === rowKey ? withAmount(row, patch) : row));
      const row = next.find((r) => r.rowKey === rowKey);
      if (row) void persistRowData(row);
      return next;
    });
  }

  async function persistRowData(row: PurchaseRow) {
    if (!row.itemName.trim() || !row.vendorName.trim()) return;

    setBusyKey(row.rowKey);
    try {
      const res = await fetch(`/api/admin/${companySlug}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: row.id ? "UPDATE_PURCHASE" : "CREATE_PURCHASE",
          id: row.id || undefined,
          itemName: row.itemName,
          quantity: row.quantity,
          unit: row.unit,
          rate: row.rate,
          amount: row.amount,
          vendorName: row.vendorName,
          purchaseLocation: row.purchaseLocation,
          invoiceNo: row.invoiceNo,
          purchaseDate: parseDateValue(row.purchaseDate)?.toISOString().slice(0, 10),
          supplierGstin: row.supplierGstin,
          paymentThrough: row.paymentThrough,
          paymentMadeBy: row.paymentMadeBy,
          deliveryPlace: row.deliveryPlace,
          deliveryDate: parseDateValue(row.deliveryDate)?.toISOString().slice(0, 10),
          remarks: row.remarks,
          contractId: row.contractId || null,
        }),
      });
      const data = await readApiJson(res);
      if (!res.ok) throw new Error(data?.error || "Could not save.");
      if (!row.id && data?.id) {
        setRows((prev) =>
          prev.map((r) =>
            r.rowKey === row.rowKey ? { ...r, id: data.id, rowKey: `pur-${data.id}` } : r,
          ),
        );
      }
      setError("");
    } catch (err: any) {
      setError(friendlyPublicError(err.message || "Could not save."));
    } finally {
      setBusyKey("");
    }
  }

  function persistRow(rowKey: string) {
    setRows((prev) => {
      const row = prev.find((r) => r.rowKey === rowKey);
      if (row) void persistRowData(row);
      return prev;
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

  const savedRows = rows.filter((r) => r.id);

  return (
    <div className="space-y-5">
      <div>
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mb-2">
          <Link href={`/${companySlug}/work-list`} className="font-semibold text-blue-700 hover:underline">
            Work List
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
          Horizontal purchase sheet — enter dates as dd-mm-yyyy (dashes auto-fill). Links only to{" "}
          {workListTrackLabel(track)} works.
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

      <div className="flex flex-wrap gap-2 justify-end">
        <button
          type="button"
          onClick={() =>
            void downloadItemPurchaseExcel({
              companyName,
              rows: savedRows.length
                ? savedRows.map((r) => ({
                    ...r,
                    quantity: r.quantity === "" ? null : Number(r.quantity),
                    rate: r.rate === "" ? null : Number(r.rate),
                    amount: Number(r.amount) || 0,
                    purchaseDate: parseDateValue(r.purchaseDate)?.toISOString().slice(0, 10),
                    deliveryDate: parseDateValue(r.deliveryDate)?.toISOString().slice(0, 10),
                  }))
                : [],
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
          onClick={() => setRows((prev) => [...prev, newEmptyRow()])}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-amber-700 hover:bg-amber-800 text-white text-[11px] font-bold rounded-lg"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden />
          Add row
        </button>
      </div>

      {error ? <div className="p-3 text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl">{error}</div> : null}

      {loading ? (
        <div className="p-10 text-center text-slate-500 bg-white border border-slate-200 rounded-xl">Loading...</div>
      ) : (
        <div className="overflow-x-auto border border-slate-400 bg-white rounded-lg shadow-sm">
          <table className="min-w-[2400px] w-max text-[10px] text-slate-800 border-collapse">
            <thead>
              <tr className="bg-slate-100">
                <th className="border border-slate-400 p-1.5 text-center min-w-[48px]">SL No.</th>
                <th className="border border-slate-400 p-1.5 text-center min-w-[180px]">Item / Description</th>
                <th className="border border-slate-400 p-1.5 text-center min-w-[72px]">Quantity</th>
                <th className="border border-slate-400 p-1.5 text-center min-w-[64px]">Unit</th>
                <th className="border border-slate-400 p-1.5 text-center min-w-[80px]">Rate</th>
                <th className="border border-slate-400 p-1.5 text-center min-w-[96px]">Amount</th>
                <th className="border border-slate-400 p-1.5 text-center min-w-[160px]">Shop Name (Purchase From)</th>
                <th className="border border-slate-400 p-1.5 text-center min-w-[150px]">Purchase Location</th>
                <th className="border border-slate-400 p-1.5 text-center min-w-[100px]">Bill No</th>
                <th className="border border-slate-400 p-1.5 text-center min-w-[108px]">Bill Date</th>
                <th className="border border-slate-400 p-1.5 text-center min-w-[120px]">GST No. (If Any)</th>
                <th className="border border-slate-400 p-1.5 text-center min-w-[120px]">Payment Through</th>
                <th className="border border-slate-400 p-1.5 text-center min-w-[140px]">Payment made By</th>
                <th className="border border-slate-400 p-1.5 text-center min-w-[150px]">Delivery Place</th>
                <th className="border border-slate-400 p-1.5 text-center min-w-[108px]">Delivery Date</th>
                <th className="border border-slate-400 p-1.5 text-center min-w-[140px]">Remarks</th>
                <th className="border border-slate-400 p-1.5 text-center min-w-[150px]">Link to project</th>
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
                      value={row.amount}
                      onChange={(e) => patchRow(row.rowKey, { amount: e.target.value })}
                      onBlur={() => void persistRow(row.rowKey)}
                      className={`${cell} text-right font-mono font-semibold`}
                    />
                  </td>
                  <td className="border border-slate-400 p-0.5">
                    <input
                      value={row.vendorName}
                      onChange={(e) => patchRow(row.rowKey, { vendorName: e.target.value })}
                      onBlur={() => void persistRow(row.rowKey)}
                      placeholder="Shop name"
                      className={cell}
                    />
                  </td>
                  <td className="border border-slate-400 p-0.5">
                    <ListPicker
                      value={row.purchaseLocation}
                      options={siteOptions}
                      placeholder="Select site"
                      onChange={(value) => patchAndPersist(row.rowKey, { purchaseLocation: value })}
                      emptyHint="No sites"
                      allowCustom
                      customPlaceholder="Type site"
                      buttonClassName="!py-1 !text-[11px] !rounded-md !border-0 !bg-transparent hover:!bg-amber-50"
                    />
                  </td>
                  <td className="border border-slate-400 p-0.5">
                    <input
                      value={row.invoiceNo}
                      onChange={(e) => patchRow(row.rowKey, { invoiceNo: e.target.value })}
                      onBlur={() => persistRow(row.rowKey)}
                      className={`${cell} font-mono`}
                    />
                  </td>
                  <td className="border border-slate-400 p-0.5">
                    <input
                      value={row.purchaseDate}
                      onChange={(e) => patchRow(row.rowKey, { purchaseDate: maskDmyInput(e.target.value) })}
                      onBlur={() => persistRow(row.rowKey)}
                      placeholder="dd-mm-yyyy"
                      inputMode="numeric"
                      className={`${cell} font-mono text-center`}
                    />
                  </td>
                  <td className="border border-slate-400 p-0.5">
                    <input
                      value={row.supplierGstin}
                      onChange={(e) => patchRow(row.rowKey, { supplierGstin: e.target.value.toUpperCase() })}
                      onBlur={() => persistRow(row.rowKey)}
                      className={`${cell} font-mono`}
                    />
                  </td>
                  <td className="border border-slate-400 p-0.5">
                    <select
                      value={row.paymentThrough}
                      onChange={(e) => patchAndPersist(row.rowKey, { paymentThrough: e.target.value })}
                      className={`${cell} text-center`}
                    >
                      <option value="ONLINE">Online</option>
                      <option value="CASH">Cash</option>
                      <option value="UPI">UPI</option>
                    </select>
                  </td>
                  <td className="border border-slate-400 p-0.5">
                    <input
                      value={row.paymentMadeBy}
                      onChange={(e) => patchRow(row.rowKey, { paymentMadeBy: e.target.value })}
                      onBlur={() => persistRow(row.rowKey)}
                      className={cell}
                    />
                  </td>
                  <td className="border border-slate-400 p-0.5">
                    <ListPicker
                      value={row.deliveryPlace}
                      options={siteOptions}
                      placeholder="Select site"
                      onChange={(value) => patchAndPersist(row.rowKey, { deliveryPlace: value })}
                      emptyHint="No sites"
                      allowCustom
                      customPlaceholder="Type site"
                      buttonClassName="!py-1 !text-[11px] !rounded-md !border-0 !bg-transparent hover:!bg-amber-50"
                    />
                  </td>
                  <td className="border border-slate-400 p-0.5">
                    <input
                      value={row.deliveryDate}
                      onChange={(e) => patchRow(row.rowKey, { deliveryDate: maskDmyInput(e.target.value) })}
                      onBlur={() => persistRow(row.rowKey)}
                      placeholder="dd-mm-yyyy"
                      inputMode="numeric"
                      className={`${cell} font-mono text-center`}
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
                  <td className="border border-slate-400 p-0.5">
                    <select
                      value={row.contractId}
                      onChange={(e) => patchAndPersist(row.rowKey, { contractId: e.target.value })}
                      className={cell}
                    >
                      <option value="">General</option>
                      {trackContracts.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.workName || c.clientName}
                        </option>
                      ))}
                    </select>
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
                <td className="border border-slate-400 p-1.5 text-right" colSpan={5}>
                  Total=
                </td>
                <td className="border border-slate-400 p-1.5 text-right font-mono">{moneyText(totalAmount)}</td>
                <td className="border border-slate-400 p-1.5" colSpan={12} />
              </tr>
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
