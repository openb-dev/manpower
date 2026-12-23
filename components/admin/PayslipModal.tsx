"use client";

import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import PayslipForm from "@/components/admin/PayslipForm";
import PayslipSheet from "@/components/admin/PayslipSheet";
import { downloadSheetPdf, printSheetPdf } from "@/lib/printMovementOrder";
import { movementOrderCompany } from "@/lib/movementOrder";
import {
  defaultPayslipDraft,
  payslipFigures,
  payslipFileName,
  payslipMonthLabel,
  sanitizePayslipDraft,
  type PayslipDraft,
} from "@/lib/payslip";
import { friendlyPublicError } from "@/lib/publicErrors";
import { loadPayslip, savePayslip } from "@/app/(admin)/[companySlug]/actions";

/** Mounted only after a payslip button is clicked, so `document` is always available. */
export default function PayslipModal({
  companySlug,
  person,
  monthKey,
  startIn,
  onSaved,
  onClose,
}: {
  companySlug: string;
  person: any;
  monthKey: string;
  startIn: "form" | "slip";
  onSaved: (employeeId: string) => void;
  onClose: () => void;
}) {
  const [view, setView] = useState(startIn);
  const [draft, setDraft] = useState<PayslipDraft | null>(null);
  const [exists, setExists] = useState(false);
  const [attendanceDays, setAttendanceDays] = useState<number | null>(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const rootRef = useRef<HTMLDivElement | null>(null);
  const [zoom, setZoom] = useState(1);

  useEffect(() => {
    let cancelled = false;
    loadPayslip(companySlug, person.id, monthKey)
      .then((data) => {
        if (cancelled) return;
        const fresh = defaultPayslipDraft(person, data.attendanceDays);
        setAttendanceDays(data.attendanceDays);
        setExists(Boolean(data.draft));
        setDraft(data.draft ? sanitizePayslipDraft(data.draft, fresh) : fresh);
      })
      .catch((err: any) => {
        if (!cancelled) setError(friendlyPublicError(err.message || "The payslip could not be loaded."));
      });
    return () => {
      cancelled = true;
    };
  }, [companySlug, person, monthKey]);

  // Shrink the A4 sheet to fit small screens. Below 0.6 it scrolls sideways so it stays readable.
  useEffect(() => {
    const box = rootRef.current;
    if (!box) return;
    const observer = new ResizeObserver(() => setZoom(Math.max(0.6, Math.min(1, (box.clientWidth - 32) / 794))));
    observer.observe(box);
    return () => observer.disconnect();
  }, []);

  async function run(label: string, task: () => Promise<void>) {
    setBusy(label);
    try {
      await task();
    } catch (err: any) {
      alert(friendlyPublicError(err.message || "That did not work. Please try again."));
    } finally {
      setBusy("");
    }
  }

  function save(e: React.FormEvent) {
    e.preventDefault();
    if (!draft) return;
    if (!payslipFigures(draft).totalEarnings) {
      alert("Please enter the basic salary.");
      return;
    }
    run("Saving...", async () => {
      await savePayslip(companySlug, person.id, monthKey, draft);
      setExists(true);
      setView("slip");
      onSaved(person.id);
    });
  }

  function exportSlip(label: string, exporter: typeof printSheetPdf) {
    run(label, async () => {
      if (!rootRef.current) throw new Error("The payslip is not ready.");
      await exporter(rootRef.current, ".payslip-sheet", payslipFileName(person, monthKey));
    });
  }

  const button = "px-3 py-1.5 text-xs font-bold rounded-lg disabled:opacity-50";
  const title = view === "slip" ? "Payslip" : exists ? "Edit payslip" : "Create payslip";

  return createPortal(
    <div className="fixed inset-0 z-[80] overflow-y-auto bg-black/60 p-3 sm:p-6">
      <div className={`mx-auto mb-6 rounded-2xl bg-white shadow-2xl ${view === "slip" ? "max-w-5xl" : "max-w-2xl"}`}>
        <div className="flex flex-col gap-3 border-b border-slate-200 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              {title} · {payslipMonthLabel(monthKey)}
            </h2>
            <p className="text-xs text-slate-500">
              {person.employeeCode} · {person.fullName} ·{" "}
              {attendanceDays === null ? "No attendance marked for this month" : `Attendance: ${attendanceDays} payable days`}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {busy ? <span className="text-xs font-semibold text-emerald-700">{busy}</span> : null}
            {view === "slip" ? (
              <>
                <button type="button" onClick={() => setView("form")} className={`${button} border border-slate-300 bg-white`}>
                  Edit
                </button>
                <button
                  type="button"
                  disabled={Boolean(busy) || !draft}
                  onClick={() => exportSlip("Opening print...", printSheetPdf)}
                  className={`${button} bg-blue-600 text-white hover:bg-blue-700`}
                >
                  Print
                </button>
                <button
                  type="button"
                  disabled={Boolean(busy) || !draft}
                  onClick={() => exportSlip("Making PDF...", downloadSheetPdf)}
                  className={`${button} bg-emerald-600 text-white hover:bg-emerald-700`}
                >
                  Download PDF
                </button>
              </>
            ) : null}
            <button type="button" onClick={onClose} className={`${button} border border-slate-300 bg-white`}>
              Close
            </button>
          </div>
        </div>
        <div ref={rootRef} className={`overflow-x-auto rounded-b-2xl p-4 ${view === "slip" ? "bg-slate-100" : ""}`}>
          {error ? (
            <div className="py-10 text-center text-sm font-semibold text-red-700">{error}</div>
          ) : !draft ? (
            <div className="py-10 text-center text-sm font-semibold text-slate-600">Loading payslip...</div>
          ) : view === "slip" ? (
            <div style={{ zoom }}>
              <PayslipSheet company={movementOrderCompany(companySlug)} monthKey={monthKey} draft={draft} />
            </div>
          ) : (
            <form onSubmit={save} className="space-y-5">
              <PayslipForm draft={draft} onChange={setDraft} />
              <div className="flex flex-wrap justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setDraft(defaultPayslipDraft(person, attendanceDays))}
                  className={`${button} mr-auto border border-slate-300 bg-white`}
                >
                  Reset from record
                </button>
                <button type="button" onClick={onClose} className={`${button} border border-slate-300 bg-white`}>
                  Cancel
                </button>
                <button type="submit" disabled={Boolean(busy)} className={`${button} bg-indigo-700 text-white hover:bg-indigo-800`}>
                  {exists ? "Save payslip" : "Create payslip"}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
