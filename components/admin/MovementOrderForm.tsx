"use client";

import React from "react";
import CompanySignOff from "@/components/admin/CompanySignOff";
import { isNkCompany } from "@/lib/nkLogo";
import type { MovementOrderCompany, MovementOrderDraft, MovementOrderPerson } from "@/lib/movementOrder";

function LineInput({
  value,
  onChange,
  className = "",
}: {
  value: string;
  onChange: (value: string) => void;
  className?: string;
}) {
  return (
    <input
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={`border-0 border-b border-dotted border-slate-700 bg-transparent px-1 text-[13px] text-slate-900 outline-none ${className}`}
    />
  );
}

function Filled({ value }: { value: string }) {
  return <span className="inline-block min-w-[8rem] border-b border-dotted border-slate-700 px-1 font-semibold">{value || "\u00a0"}</span>;
}

export default function MovementOrderForm({
  company,
  person,
  draft,
  stamp,
  onDraftChange,
}: {
  company: MovementOrderCompany;
  person: MovementOrderPerson;
  draft: MovementOrderDraft;
  stamp: string | null;
  onDraftChange: (draft: MovementOrderDraft) => void;
}) {
  function patch(partial: Partial<MovementOrderDraft>) {
    onDraftChange({ ...draft, ...partial });
  }

  const nomineeLine = person.nomineeRelation
    ? `${person.nominee} (${person.nomineeRelation})`
    : person.nominee;
  const letterhead = isNkCompany(company.slug);

  return (
    <div className="movement-order-sheet mx-auto w-[794px] bg-white p-4 text-slate-900 shadow-sm">
      {letterhead ? (
        <div className="relative mb-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/nk-letterhead-header.jpg"
            alt="M/s. N.K. Enterprise"
            data-print-keep="true"
            className="block w-full"
          />
          <input
            value={draft.refNo}
            onChange={(e) => patch({ refNo: e.target.value })}
            aria-label="Ref. No."
            className="absolute left-[13.2%] top-[91.2%] h-[8%] w-[14.6%] border-0 bg-white px-0.5 text-[11px] font-semibold leading-none text-slate-900 outline-none"
          />
          <input
            value={draft.date}
            onChange={(e) => patch({ date: e.target.value })}
            aria-label="Date"
            className="absolute left-[77.4%] top-[91.2%] h-[8%] w-[16.8%] border-0 bg-white px-0.5 text-[11px] font-semibold leading-none text-slate-900 outline-none"
          />
        </div>
      ) : null}
      <div className="border-[3px] border-slate-800 p-1">
        <div className="border border-slate-800 px-5 py-4">
          {letterhead ? null : (
            <>
              <h1 className="text-center text-[28px] font-black tracking-tight">{company.name}</h1>
              {company.address ? <p className="mt-1 text-center text-[11px] leading-snug">{company.address}</p> : null}
              <p className="text-center text-[11px] leading-snug">
                {company.website ? <>Website : {company.website}, </> : null}
                {company.email ? <>Email : {company.email} </> : null}
                {company.phones ? <>Mobile : {company.phones}</> : null}
              </p>
            </>
          )}

          <div className={`${letterhead ? "" : "mt-3"} flex justify-center`}>
            <div className="border border-slate-800 px-4 py-0.5 text-sm font-black tracking-wide">MOVEMENT ORDER</div>
          </div>

          <div className="mt-4 grid grid-cols-[1fr_220px] gap-4">
            <div className="space-y-2 text-[13px]">
              <div className="flex items-end gap-2">
                <span className="font-semibold">To</span>
                <LineInput value={draft.toLine1} onChange={(toLine1) => patch({ toLine1 })} className="flex-1" />
              </div>
              <LineInput value={draft.toLine2} onChange={(toLine2) => patch({ toLine2 })} className="w-full" />
              <LineInput value={draft.toLine3} onChange={(toLine3) => patch({ toLine3 })} className="w-full" />
              <LineInput value={draft.toLine4} onChange={(toLine4) => patch({ toLine4 })} className="w-full" />
            </div>
            <div className="space-y-2">
              {letterhead ? null : (
                <div className="flex items-end gap-2 text-[13px]">
                  <span className="font-semibold">Date</span>
                  <LineInput value={draft.date} onChange={(date) => patch({ date })} className="flex-1" />
                </div>
              )}
              <div className="ml-auto flex h-[118px] w-[108px] items-center justify-center overflow-hidden border border-slate-800 bg-slate-50">
                {person.photo ? (
                  <img src={person.photo} alt={person.name} className="h-full w-full object-cover" />
                ) : (
                  <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Photo</span>
                )}
              </div>
            </div>
          </div>

          <p className="mt-5 text-[13px]">Dear Sir,</p>
          <p className="mt-2 text-[13px] leading-7">
            The following Security / Supervisor / Gunman / Guards / Others is / are{" "}
            <select
              value={draft.action}
              onChange={(e) =>
                patch({
                  action: e.target.value as MovementOrderDraft["action"],
                  direction: e.target.value === "withdrawn" ? "from" : "at",
                })
              }
              className="border-0 border-b border-dotted border-slate-700 bg-transparent font-semibold outline-none"
            >
              <option value="posted">posted</option>
              <option value="withdrawn">withdrawn</option>
            </select>{" "}
            <select
              value={draft.direction}
              onChange={(e) => patch({ direction: e.target.value as MovementOrderDraft["direction"] })}
              className="border-0 border-b border-dotted border-slate-700 bg-transparent font-semibold outline-none"
            >
              <option value="at">at</option>
              <option value="from">from</option>
            </select>{" "}
            Your Site at
            <LineInput value={draft.site} onChange={(site) => patch({ site })} className="mx-1 w-[220px]" />
            with effect from
            <LineInput value={draft.effectFrom} onChange={(effectFrom) => patch({ effectFrom })} className="mx-1 w-[120px]" />
          </p>
          <p className="mt-2 text-[13px] leading-7">
            <Filled value={`${person.name} (${person.designation})`} /> name of Security / Supervisor / Gunman / Guards / Others.
          </p>

          <p className="mt-6 text-[13px] font-semibold">In Place of</p>
          <div className="mt-2 grid grid-cols-2 gap-6">
            <LineInput value={draft.inPlaceOf1} onChange={(inPlaceOf1) => patch({ inPlaceOf1 })} className="w-full" />
            <LineInput value={draft.inPlaceOf2} onChange={(inPlaceOf2) => patch({ inPlaceOf2 })} className="w-full" />
          </div>

          <p className="mt-6 text-[13px] font-bold underline">Details of Security/Others on the Personal as given below:</p>
          <div className="mt-3 space-y-3 text-[13px] leading-7">
            <p>
              Name of Security <Filled value={person.name} /> Contact No. <Filled value={person.contactNo} />
            </p>
            <p>
              Date of Birth <Filled value={person.dateOfBirth} /> Father&apos;s Name <Filled value={person.fatherName} /> Age{" "}
              <Filled value={person.age} />
            </p>
            <p>
              Vill/City <Filled value={person.villCity} /> P.S. <Filled value={person.ps} /> P.O. <Filled value={person.po} />
            </p>
            <p>
              Dist <Filled value={person.district} /> Pin Code No. <Filled value={person.pin} />
            </p>
            <p>
              Name of Nominee with relationship <Filled value={nomineeLine} />
              {/* The printed hint is only for when no relationship is filled in, either separately or inside the name. */}
              {nomineeLine.includes("(") ? null : " (WIFE/MOTHER)"}
            </p>
            <p className="flex items-end gap-2">
              <span>Date of Birth (NOMINEE)</span>
              <LineInput value={draft.nomineeDob} onChange={(nomineeDob) => patch({ nomineeDob })} className="w-[180px]" />
            </p>
          </div>

          <div className="mt-5 flex items-end justify-between text-[13px]">
            <div>
              <p>Thanking you,</p>
              <p>Yoursfaithfully,</p>
              <div className="mt-4">
                <CompanySignOff company={company} stamp={stamp} />
              </div>
            </div>
            <p className="pb-1">(Signature Attested)</p>
          </div>
        </div>
      </div>
      {letterhead ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src="/nk-letterhead-footer.jpg"
          alt="N.K. Enterprise address"
          data-print-keep="true"
          className="mt-2 block w-full"
        />
      ) : null}
    </div>
  );
}
