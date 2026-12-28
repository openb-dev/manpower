"use client";

import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import ExperienceCertificateSheet from "@/components/admin/ExperienceCertificateSheet";
import { downloadSheetPdf, printSheetPdf } from "@/lib/printMovementOrder";
import { movementOrderCompany } from "@/lib/movementOrder";
import {
  defaultExperienceCertificateDraft,
  experienceCertificateFileName,
  sanitizeExperienceCertificateDraft,
  type ExperienceCertificateDraft,
} from "@/lib/experienceCertificate";
import { friendlyPublicError } from "@/lib/publicErrors";
import { loadCompanyStamp, loadExperienceCertificate, saveExperienceCertificate } from "@/app/(admin)/[companySlug]/actions";

export default function ExperienceCertificateModal({
  companySlug,
  employeeId,
  onClose,
}: {
  companySlug: string;
  employeeId: string;
  onClose: () => void;
}) {
  const [mounted, setMounted] = useState(false);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState("");
  const [savedNote, setSavedNote] = useState("");
  const [error, setError] = useState("");
  const [person, setPerson] = useState<any>(null);
  const [draft, setDraft] = useState<ExperienceCertificateDraft | null>(null);
  const [stamp, setStamp] = useState<string | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const fitRef = useRef<HTMLDivElement | null>(null);
  const [zoom, setZoom] = useState(1);
  const company = movementOrderCompany(companySlug);

  useEffect(() => {
    setMounted(true);
  }, []);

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
    setError("");
    Promise.all([loadExperienceCertificate(companySlug, employeeId), loadCompanyStamp(companySlug)])
      .then(([data, stampImage]) => {
        if (cancelled) return;
        setStamp(stampImage);
        const fresh = defaultExperienceCertificateDraft(data.person);
        setPerson(data.person);
        setDraft(data.draft ? sanitizeExperienceCertificateDraft(data.draft, fresh) : fresh);
      })
      .catch((err: any) => {
        if (!cancelled) setError(friendlyPublicError(err.message || "The experience certificate could not be loaded."));
      })
      .finally(() => {
        if (!cancelled) setReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, [companySlug, employeeId]);

  if (!mounted) return null;

  const fileName = experienceCertificateFileName(person || {});

  return createPortal(
    <div className="fixed inset-0 z-[80] overflow-y-auto bg-black/60 p-3 sm:p-6">
      <div className="mx-auto mb-6 max-w-5xl rounded-2xl bg-white shadow-2xl">
        <div className="flex flex-col gap-3 border-b border-slate-200 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Experience certificate</h2>
            <p className="text-xs text-slate-500">
              {person ? `${person.employeeCode} · ${person.fullName}` : "Experience letter for this employee."}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {savedNote ? <span className="text-xs font-semibold text-emerald-700">{savedNote}</span> : null}
            <button
              type="button"
              disabled={!draft || Boolean(busy)}
              onClick={async () => {
                if (!draft) return;
                setBusy("Saving...");
                setSavedNote("");
                try {
                  await saveExperienceCertificate(companySlug, employeeId, draft);
                  setSavedNote("Saved");
                } catch (err: any) {
                  alert(friendlyPublicError(err.message || "The experience certificate could not be saved."));
                } finally {
                  setBusy("");
                }
              }}
              className="px-3 py-1.5 bg-slate-900 text-white text-xs font-bold rounded-lg disabled:opacity-50"
            >
              Save
            </button>
            <button
              type="button"
              disabled={!draft || Boolean(busy)}
              onClick={async () => {
                setBusy("Opening print...");
                try {
                  if (!rootRef.current) throw new Error("The certificate is not ready.");
                  await printSheetPdf(rootRef.current, ".experience-certificate-sheet", "Experience_Certificate.pdf");
                } catch (err: any) {
                  alert(friendlyPublicError(err.message || "The certificate could not be printed."));
                } finally {
                  setBusy("");
                }
              }}
              className="px-3 py-1.5 bg-blue-600 text-white text-xs font-bold rounded-lg disabled:opacity-50"
            >
              Print
            </button>
            <button
              type="button"
              disabled={!draft || Boolean(busy)}
              onClick={async () => {
                setBusy("Making PDF...");
                try {
                  if (!rootRef.current) throw new Error("The certificate is not ready.");
                  await downloadSheetPdf(rootRef.current, ".experience-certificate-sheet", fileName);
                } catch (err: any) {
                  alert(friendlyPublicError(err.message || "The certificate PDF could not be made."));
                } finally {
                  setBusy("");
                }
              }}
              className="px-3 py-1.5 bg-emerald-600 text-white text-xs font-bold rounded-lg disabled:opacity-50"
            >
              Download PDF
            </button>
            <button type="button" onClick={onClose} className="px-3 py-1.5 text-xs font-bold rounded-lg border border-slate-300 bg-white">
              Close
            </button>
          </div>
        </div>
        <div ref={rootRef} className="bg-slate-100 p-4 sm:p-6">
          {busy ? <div className="mb-3 text-center text-sm font-semibold text-slate-600">{busy}</div> : null}
          {error ? <div className="mb-3 text-center text-sm font-semibold text-red-700">{error}</div> : null}
          {draft ? (
            <div className="mb-4 grid grid-cols-1 gap-2 rounded-xl border border-slate-200 bg-white p-3 sm:grid-cols-2">
              {(
                [
                  ["title", "Mr. / Ms."],
                  ["name", "Name"],
                  ["relation", "S/o, D/o or W/o"],
                  ["parentName", "Father or husband"],
                  ["fromDate", "From"],
                  ["toDate", "To"],
                  ["designation", "Designation"],
                  ["site", "Deployed at"],
                  ["signatory", "Signatory"],
                ] as const
              ).map(([key, label]) => (
                <label key={key} className="text-xs font-semibold text-slate-600">
                  {label}
                  <input
                    value={draft[key]}
                    onChange={(e) => {
                      const value = e.target.value;
                      if (key === "title") {
                        const female = /^ms|^mrs/i.test(value.trim());
                        setDraft({
                          ...draft,
                          title: value,
                          relation: female ? "D/o" : "S/o",
                          pronoun: female ? "her" : "him",
                          possessive: female ? "her" : "his",
                        });
                        return;
                      }
                      setDraft({ ...draft, [key]: value });
                    }}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-sm font-medium text-slate-900"
                  />
                </label>
              ))}
              <label className="text-xs font-semibold text-slate-600 sm:col-span-2">
                Address
                <input
                  value={draft.address}
                  onChange={(e) => setDraft({ ...draft, address: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-sm font-medium text-slate-900"
                />
              </label>
            </div>
          ) : null}
          <div ref={fitRef} className="overflow-x-auto">
            {!ready || !draft ? (
              <div className="py-10 text-center text-sm font-semibold text-slate-600">Loading certificate...</div>
            ) : (
              <div style={{ zoom }}>
                <ExperienceCertificateSheet company={company} draft={draft} stamp={stamp} onChange={setDraft} />
              </div>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
