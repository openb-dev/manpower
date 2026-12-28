"use client";

import React from "react";
import { isNkCompany } from "@/lib/nkLogo";
import type { MovementOrderCompany } from "@/lib/movementOrder";
import type { ExperienceCertificateDraft } from "@/lib/experienceCertificate";
import CompanySignOff from "@/components/admin/CompanySignOff";
import { NkLetterheadFooter, NkLetterheadHeader } from "@/components/admin/NkLetterhead";

export default function ExperienceCertificateSheet({
  company,
  draft,
  stamp,
  onChange,
}: {
  company: MovementOrderCompany;
  draft: ExperienceCertificateDraft;
  stamp: string | null;
  onChange: (draft: ExperienceCertificateDraft) => void;
}) {
  const nk = isNkCompany(company.slug);
  const organisation = nk ? "M/s. N.K. Enterprise, Kolkata" : company.name;
  const she = draft.possessive === "her";

  return (
    <div
      className="experience-certificate-sheet mx-auto flex min-h-[1000px] w-[794px] flex-col bg-white px-10 py-5 text-[15px] leading-7 text-slate-900 shadow-sm"
      style={{ fontFamily: '"Times New Roman", Times, serif' }}
    >
      {nk ? (
        <NkLetterheadHeader
          refNo={draft.refNo}
          date={draft.date}
          onRefNo={(refNo) => onChange({ ...draft, refNo })}
          onDate={(date) => onChange({ ...draft, date })}
        />
      ) : (
        <div className="mb-4 text-center">
          <h1 className="text-2xl font-bold">{company.name}</h1>
          <div className="mt-2 flex justify-between text-sm">
            <span>Ref. No. {draft.refNo || "____________________"}</span>
            <span>Date {draft.date}</span>
          </div>
        </div>
      )}

      <div className="flex-1">
        <h2 className="mt-8 text-center text-[18px] font-bold tracking-wide underline">TO WHOM IT MAY CONCERN</h2>

        <p className="mt-8 text-justify">
          This is to certify that {draft.title} <strong>{draft.name}</strong>, {draft.relation}{" "}
          <strong>{draft.parentName}</strong>, residing at {draft.address}, was employed with our organization,{" "}
          {organisation}, from <strong>{draft.fromDate}</strong> to <strong>{draft.toDate}</strong>, as a{" "}
          <strong>{draft.designation}</strong>
          {draft.site ? (
            <>
              , deployed at <strong>{draft.site}</strong>
            </>
          ) : null}
          .
        </p>

        <p className="mt-5 text-justify">
          During {draft.possessive} tenure with our organization, we found {draft.pronoun} to be punctual, sincere,
          dedicated, hardworking and efficient in the discharge of {draft.possessive} assigned duties. {she ? "She" : "He"}{" "}
          maintained good conduct and demonstrated a high degree of professionalism, responsibility and integrity throughout{" "}
          {draft.possessive} tenure.
        </p>
        <p className="mt-5 text-justify">
          {she ? "She" : "He"} performed {draft.possessive} assigned responsibilities satisfactorily and demonstrated sound
          technical knowledge, computer proficiency and efficiency in {draft.possessive} field of work.
        </p>
        <p className="mt-5 text-justify">
          We hereby recommend {draft.title} {draft.name} for suitable employment opportunities in any organization in India
          or abroad. We are confident that {she ? "she" : "he"} will continue to discharge {draft.possessive} duties with
          sincerity, dedication and efficiency.
        </p>
        <p className="mt-5 text-justify">
          We wish {draft.pronoun} every success in {draft.possessive} future professional endeavours.
        </p>

        <div className="mt-10">
          <CompanySignOff company={company} stamp={stamp} signatory={draft.signatory} />
        </div>
      </div>

      {nk ? <NkLetterheadFooter /> : null}
    </div>
  );
}
