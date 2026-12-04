"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, notFound } from "next/navigation";
import { BookUser, Plus, Trash2 } from "lucide-react";
import { loadCrmBook } from "../../../../actions";
import { isWorkListTrack, workListTrackLabel, type WorkListTrack } from "@/lib/workList";
import { compareDatesAsc, maskDmyInput } from "@/lib/applicantFormFields";
import { dutySiteOptions, workAndSiteOptions } from "@/lib/workSiteOptions";
import ListPicker from "@/components/admin/ListPicker";

type LedgerRow = {
  rowKey: string;
  date: string;
  particular: string;
  voucherNo: string;
  debit: string;
  credit: string;
  remarks: string;
};

function newRow(): LedgerRow {
  return {
    rowKey: `led-${crypto.randomUUID()}`,
    date: "",
    particular: "",
    voucherNo: "",
    debit: "",
    credit: "",
    remarks: "",
  };
}

function money(value: number) {
  return value.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export default function IndividualLedgerPage() {
  const params = useParams();
  const companySlug = params?.companySlug as string;
  const trackParam = params?.track as string;
  if (!isWorkListTrack(trackParam)) notFound();
  const track = trackParam as WorkListTrack;

  const [personName, setPersonName] = useState("");
  const [nameOfWork, setNameOfWork] = useState("");
  const [location, setLocation] = useState("");
  const [contracts, setContracts] = useState<any[]>([]);
  const [sites, setSites] = useState<any[]>([]);
  const [rows, setRows] = useState<LedgerRow[]>([newRow()]);

  const workOptions = useMemo(() => workAndSiteOptions(contracts, sites, track), [contracts, sites, track]);
  const siteOptions = useMemo(() => dutySiteOptions(sites), [sites]);

  useEffect(() => {
    loadCrmBook(companySlug)
      .then((crm) => {
        setContracts(crm?.contracts || []);
        setSites(crm?.sites || []);
      })
      .catch(() => {
        setContracts([]);
        setSites([]);
      });
  }, [companySlug]);

  const displayRows = useMemo(
    () => rows.slice().sort((a, b) => compareDatesAsc(a.date, b.date)),
    [rows],
  );

  const totals = useMemo(() => {
    const debit = displayRows.reduce((s, r) => s + (Number(r.debit) || 0), 0);
    const credit = displayRows.reduce((s, r) => s + (Number(r.credit) || 0), 0);
    return {
      debit: Math.round(debit * 100) / 100,
      credit: Math.round(credit * 100) / 100,
      balance: Math.round((debit - credit) * 100) / 100,
    };
  }, [displayRows]);

  const cell =
    "w-full px-1.5 py-1 border-0 bg-transparent text-[11px] focus:outline-none focus:ring-1 focus:ring-emerald-400 rounded";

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
          <span className="font-bold text-slate-700">Individual Ledger</span>
        </div>
        <span className="inline-flex items-center gap-1.5 text-[11px] uppercase font-extrabold tracking-wider bg-emerald-50 text-emerald-800 border border-emerald-200 px-2 py-0.5 rounded-md">
          <BookUser className="h-3.5 w-3.5" strokeWidth={2} aria-hidden />
          Individual Ledger
        </span>
        <h1 className="text-xl font-bold text-slate-900 mt-2">4. Individual Ledger</h1>
        <p className="text-sm text-slate-500">
          Person-wise debit / credit ledger — {workListTrackLabel(track)} works only.
        </p>
      </div>

      <div className="flex flex-wrap items-end gap-3 bg-white border border-slate-200 rounded-xl p-4">
        <label className="text-xs font-bold text-slate-700 block min-w-[220px]">
          Name Of Work
          <div className="mt-1">
            <ListPicker
              value={nameOfWork}
              options={workOptions}
              placeholder="Select name of work"
              onChange={setNameOfWork}
              emptyHint={`No ${workListTrackLabel(track)} works yet — add in Work Register.`}
              allowCustom
            />
          </div>
        </label>
        <label className="text-xs font-bold text-slate-700 block min-w-[220px]">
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
        <label className="text-xs font-bold text-slate-700 block min-w-[220px]">
          Name of Person
          <input
            value={personName}
            onChange={(e) => setPersonName(e.target.value)}
            className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
            placeholder="Person name"
          />
        </label>
        <button
          type="button"
          onClick={() => setRows((prev) => [...prev, newRow()])}
          className="inline-flex items-center gap-1.5 px-3 py-2 bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-bold rounded-lg"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden />
          Add row
        </button>
      </div>

      <div className="overflow-x-auto border border-slate-400 bg-white rounded-lg shadow-sm">
        <table className="min-w-[900px] w-full text-[11px] text-slate-800 border-collapse">
          <thead>
            <tr className="bg-slate-100">
              <th className="border border-slate-400 p-1.5 w-10">Sl</th>
              <th className="border border-slate-400 p-1.5 min-w-[100px]">Date</th>
              <th className="border border-slate-400 p-1.5 min-w-[200px]">Particular</th>
              <th className="border border-slate-400 p-1.5 min-w-[100px]">Voucher No.</th>
              <th className="border border-slate-400 p-1.5 min-w-[100px]">Debit</th>
              <th className="border border-slate-400 p-1.5 min-w-[100px]">Credit</th>
              <th className="border border-slate-400 p-1.5 min-w-[140px]">Remarks</th>
              <th className="border border-slate-400 p-1.5 w-12"> </th>
            </tr>
          </thead>
          <tbody>
            {displayRows.map((row, i) => (
              <tr key={row.rowKey}>
                <td className="border border-slate-400 p-1 text-center">{i + 1}</td>
                <td className="border border-slate-400 p-0.5">
                  <input
                    value={row.date}
                    onChange={(e) =>
                      setRows((prev) =>
                        prev.map((r) =>
                          r.rowKey === row.rowKey ? { ...r, date: maskDmyInput(e.target.value) } : r,
                        ),
                      )
                    }
                    placeholder="dd-mm-yyyy"
                    inputMode="numeric"
                    className={`${cell} font-mono`}
                  />
                </td>
                <td className="border border-slate-400 p-0.5">
                  <input
                    value={row.particular}
                    onChange={(e) =>
                      setRows((prev) =>
                        prev.map((r) => (r.rowKey === row.rowKey ? { ...r, particular: e.target.value } : r)),
                      )
                    }
                    placeholder="Particular"
                    className={cell}
                  />
                </td>
                <td className="border border-slate-400 p-0.5">
                  <input
                    value={row.voucherNo}
                    onChange={(e) =>
                      setRows((prev) =>
                        prev.map((r) => (r.rowKey === row.rowKey ? { ...r, voucherNo: e.target.value } : r)),
                      )
                    }
                    className={cell}
                  />
                </td>
                <td className="border border-slate-400 p-0.5">
                  <input
                    type="number"
                    step="0.01"
                    value={row.debit}
                    onChange={(e) =>
                      setRows((prev) => prev.map((r) => (r.rowKey === row.rowKey ? { ...r, debit: e.target.value } : r)))
                    }
                    className={`${cell} text-right font-mono`}
                  />
                </td>
                <td className="border border-slate-400 p-0.5">
                  <input
                    type="number"
                    step="0.01"
                    value={row.credit}
                    onChange={(e) =>
                      setRows((prev) =>
                        prev.map((r) => (r.rowKey === row.rowKey ? { ...r, credit: e.target.value } : r)),
                      )
                    }
                    className={`${cell} text-right font-mono`}
                  />
                </td>
                <td className="border border-slate-400 p-0.5">
                  <input
                    value={row.remarks}
                    onChange={(e) =>
                      setRows((prev) =>
                        prev.map((r) => (r.rowKey === row.rowKey ? { ...r, remarks: e.target.value } : r)),
                      )
                    }
                    className={cell}
                  />
                </td>
                <td className="border border-slate-400 p-1 text-center">
                  <button
                    type="button"
                    onClick={() =>
                      setRows((prev) => {
                        const next = prev.filter((r) => r.rowKey !== row.rowKey);
                        return next.length ? next : [newRow()];
                      })
                    }
                    className="text-rose-600 hover:text-rose-800"
                    aria-label="Remove row"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </td>
              </tr>
            ))}
            <tr className="bg-emerald-50 font-bold">
              <td className="border border-slate-400 p-1.5 text-right" colSpan={4}>
                Total =
              </td>
              <td className="border border-slate-400 p-1.5 text-right font-mono">{money(totals.debit)}</td>
              <td className="border border-slate-400 p-1.5 text-right font-mono">{money(totals.credit)}</td>
              <td className="border border-slate-400 p-1.5 text-right font-mono" colSpan={2}>
                Bal {money(totals.balance)}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}
