"use client";

import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import MovementOrderForm from "@/components/admin/MovementOrderForm";
import { downloadMovementOrderPdf, printMovementOrderPdf } from "@/lib/printMovementOrder";
import {
  defaultMovementOrderDraft,
  movementOrderCompany,
  type MovementOrderDraft,
  type MovementOrderPerson,
} from "@/lib/movementOrder";
import { friendlyPublicError } from "@/lib/publicErrors";

export default function MovementOrderPreviewModal({
  companySlug,
  person,
  busy,
  onBusyChange,
  onClose,
}: {
  companySlug: string;
  person: MovementOrderPerson;
  busy: string;
  onBusyChange: (value: string) => void;
  onClose: () => void;
}) {
  const [mounted, setMounted] = useState(false);
  const [draft, setDraft] = useState<MovementOrderDraft>(() => defaultMovementOrderDraft(person));
  const rootRef = useRef<HTMLDivElement | null>(null);
  const company = movementOrderCompany(companySlug);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    setDraft(defaultMovementOrderDraft(person));
  }, [person]);

  if (!mounted) return null;

  return createPortal(
    <div className="fixed inset-0 z-[80] overflow-y-auto bg-black/60 p-3 sm:p-6">
      <div className="mx-auto mb-6 max-w-5xl rounded-2xl bg-white shadow-2xl">
        <div className="flex flex-col gap-3 border-b border-slate-200 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Movement order</h2>
            <p className="text-xs text-slate-500">
              Filled from the employee record. {person.employeeCode} · {person.name}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={Boolean(busy)}
              onClick={async () => {
                onBusyChange("Opening print...");
                try {
                  if (!rootRef.current) throw new Error("The movement order preview is not ready.");
                  await printMovementOrderPdf(rootRef.current);
                } catch (err: any) {
                  alert(friendlyPublicError(err.message || "The movement order could not be printed."));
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
                  if (!rootRef.current) throw new Error("The movement order preview is not ready.");
                  await downloadMovementOrderPdf(rootRef.current, person);
                } catch (err: any) {
                  alert(friendlyPublicError(err.message || "The movement order PDF could not be made."));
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
        <div ref={rootRef} className="bg-slate-100 p-4 sm:p-6">
          {busy ? <div className="mb-3 text-center text-sm font-semibold text-slate-600">{busy}</div> : null}
          <MovementOrderForm company={company} person={person} draft={draft} onDraftChange={setDraft} />
        </div>
      </div>
    </div>,
    document.body,
  );
}
