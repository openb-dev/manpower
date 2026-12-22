"use client";

import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import EmployeeIdCard from "@/components/admin/EmployeeIdCard";
import { downloadIdCardsPdf, printIdCardsPdf } from "@/lib/printIdCard";
import { idCardCompany, type IdCardPerson } from "@/lib/idCard";
import { friendlyPublicError } from "@/lib/publicErrors";

export default function IdCardPreviewModal({
  companySlug,
  people,
  validUpto,
  busy,
  onValidUptoChange,
  onBusyChange,
  onClose,
}: {
  companySlug: string;
  people: IdCardPerson[];
  validUpto: string;
  busy: string;
  onValidUptoChange: (value: string) => void;
  onBusyChange: (value: string) => void;
  onClose: () => void;
}) {
  const [mounted, setMounted] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const company = idCardCompany(companySlug);

  useEffect(() => {
    setMounted(true);
  }, []);

  async function waitForQr() {
    const root = rootRef.current;
    if (!root) throw new Error("The ID card preview is not ready.");
    const started = Date.now();
    while (Date.now() - started < 8000) {
      const pairs = root.querySelectorAll(".id-card-pair");
      const ready = Array.from(pairs).every((pair) => pair.querySelector('img[alt^="QR "]'));
      if (pairs.length && ready) return root;
      await new Promise((resolve) => window.setTimeout(resolve, 120));
    }
    return root;
  }

  if (!mounted) return null;

  return createPortal(
    <div className="fixed inset-0 z-[80] overflow-y-auto bg-black/60 p-3 sm:p-6">
      <div className="mx-auto mb-6 max-w-5xl rounded-2xl bg-white shadow-2xl">
        <div className="flex flex-col gap-3 border-b border-slate-200 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Employee ID card</h2>
            <p className="text-xs text-slate-500">
              Front and back, filled from the employee record. {people.length} card
              {people.length === 1 ? "" : "s"}.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label className="text-xs font-semibold text-slate-600">
              Valid upto
              <input
                type="text"
                value={validUpto}
                onChange={(e) => onValidUptoChange(e.target.value)}
                className="ml-2 rounded-lg border border-slate-300 px-2 py-1.5 text-xs font-mono"
                placeholder="DD.MM.YYYY"
              />
            </label>
            <button
              type="button"
              disabled={Boolean(busy)}
              onClick={async () => {
                onBusyChange("Opening print...");
                try {
                  const root = await waitForQr();
                  await printIdCardsPdf(root);
                } catch (err: any) {
                  alert(friendlyPublicError(err.message || "The ID card could not be printed."));
                } finally {
                  onBusyChange("");
                }
              }}
              className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-lg disabled:opacity-50"
            >
              Print
            </button>
            <button
              type="button"
              disabled={Boolean(busy)}
              onClick={async () => {
                onBusyChange("Making PDF...");
                try {
                  const root = await waitForQr();
                  await downloadIdCardsPdf(root, people);
                } catch (err: any) {
                  alert(friendlyPublicError(err.message || "The ID card PDF could not be made."));
                } finally {
                  onBusyChange("");
                }
              }}
              className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-lg disabled:opacity-50"
            >
              Download PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 text-xs font-bold rounded-lg border border-slate-300 bg-white"
            >
              Close
            </button>
          </div>
        </div>
        <div ref={rootRef} className="space-y-6 bg-slate-100 p-4 sm:p-6">
          {busy ? <div className="text-center text-sm font-semibold text-slate-600">{busy}</div> : null}
          {people.map((person) => (
            <EmployeeIdCard key={person.id || person.employeeCode} company={company} person={person} />
          ))}
        </div>
      </div>
    </div>,
    document.body,
  );
}
