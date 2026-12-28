"use client";

import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import MovementOrderForm from "@/components/admin/MovementOrderForm";
import { downloadMovementOrderPdf, printMovementOrderPdf } from "@/lib/printMovementOrder";
import {
  defaultMovementOrderDraft,
  movementOrderCompany,
  normalizeMovementOrderDraft,
  type MovementOrderDraft,
  type MovementOrderPerson,
} from "@/lib/movementOrder";
import { friendlyPublicError } from "@/lib/publicErrors";
import { loadCompanyStamp, loadSavedMovementOrder, saveMovementOrder } from "@/app/(admin)/[companySlug]/actions";

/** Boxes above the sheet, in the order they appear on it. The rest comes from the employee record. */
const FIELDS = [
  ["refNo", "Ref. No."],
  ["date", "Date"],
  ["toLine1", "To (line 1)"],
  ["toLine2", "To (line 2)"],
  ["toLine3", "To (line 3)"],
  ["toLine4", "To (line 4)"],
  ["action", "Posted or withdrawn"],
  ["site", "Site"],
  ["effectFrom", "With effect from"],
  ["nomineeDob", "Nominee's date of birth"],
  ["inPlaceOf1", "In place of (1)"],
  ["inPlaceOf2", "In place of (2)"],
] as const;

const LABEL_CLASS = "text-xs font-semibold text-slate-600";
const INPUT_CLASS = "mt-1 w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm font-medium text-slate-900";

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
  const [ready, setReady] = useState(false);
  const [savedNote, setSavedNote] = useState("");
  const [draft, setDraft] = useState<MovementOrderDraft>(() => defaultMovementOrderDraft(person));
  const [stamp, setStamp] = useState<string | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const fitRef = useRef<HTMLDivElement | null>(null);
  const [zoom, setZoom] = useState(1);
  const company = movementOrderCompany(companySlug);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Shrink the A4 sheet to fit small screens. Below 0.6 it scrolls sideways so it stays readable.
  useEffect(() => {
    const box = fitRef.current;
    if (!box) return;
    const observer = new ResizeObserver(() => setZoom(Math.max(0.6, Math.min(1, box.clientWidth / 794))));
    observer.observe(box);
    return () => observer.disconnect();
  }, [mounted]);

  useEffect(() => {
    let cancelled = false;
    setReady(false);
    setSavedNote("");
    setDraft(defaultMovementOrderDraft(person));
    Promise.all([loadSavedMovementOrder(companySlug, person.id), loadCompanyStamp(companySlug)])
      .then(([saved, stampImage]) => {
        if (cancelled) return;
        setStamp(stampImage);
        if (saved) setDraft(normalizeMovementOrderDraft(saved, person));
      })
      .catch((err: any) => {
        if (!cancelled) alert(friendlyPublicError(err.message || "The saved movement order could not be loaded."));
      })
      .finally(() => {
        if (!cancelled) setReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, [companySlug, person]);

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
            {savedNote ? <span className="text-xs font-semibold text-emerald-700">{savedNote}</span> : null}
            <button
              type="button"
              disabled={Boolean(busy) || !ready}
              onClick={async () => {
                onBusyChange("Saving...");
                setSavedNote("");
                try {
                  await saveMovementOrder(companySlug, person.id, draft);
                  setSavedNote("Saved");
                } catch (err: any) {
                  alert(friendlyPublicError(err.message || "The movement order could not be saved."));
                } finally {
                  onBusyChange("");
                }
              }}
              className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-lg disabled:opacity-50"
            >
              Save
            </button>
            <button
              type="button"
              disabled={Boolean(busy) || !ready}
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
              disabled={Boolean(busy) || !ready}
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
          {ready ? (
            <div className="mb-4 grid grid-cols-1 gap-2 rounded-xl border border-slate-200 bg-white p-3 sm:grid-cols-2">
              {FIELDS.map(([key, label]) => (
                <label key={key} className={LABEL_CLASS}>
                  {label}
                  {key === "action" ? (
                    <select
                      value={draft.action}
                      onChange={(e) => {
                        const action = e.target.value as MovementOrderDraft["action"];
                        setDraft({ ...draft, action, direction: action === "withdrawn" ? "from" : "at" });
                      }}
                      className={INPUT_CLASS}
                    >
                      <option value="posted">Posted at</option>
                      <option value="withdrawn">Withdrawn from</option>
                    </select>
                  ) : (
                    <input
                      value={draft[key]}
                      onChange={(e) => setDraft({ ...draft, [key]: e.target.value })}
                      className={INPUT_CLASS}
                    />
                  )}
                </label>
              ))}
            </div>
          ) : null}
          <div ref={fitRef} className="overflow-x-auto">
            {!ready ? (
              <div className="py-10 text-center text-sm font-semibold text-slate-600">Loading movement order...</div>
            ) : (
              <div style={{ zoom }}>
                <MovementOrderForm company={company} person={person} draft={draft} stamp={stamp} onDraftChange={setDraft} />
              </div>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
