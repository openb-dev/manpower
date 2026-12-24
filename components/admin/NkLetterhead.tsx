"use client";

import React from "react";

export function NkLetterheadHeader({
  refNo,
  date,
  onRefNo,
  onDate,
}: {
  refNo: string;
  date: string;
  onRefNo: (value: string) => void;
  onDate: (value: string) => void;
}) {
  return (
    <div className="relative mb-2">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/nk-letterhead-header.jpg"
        alt="M/s. N.K. Enterprise"
        data-print-keep="true"
        className="block w-full"
      />
      <input
        value={refNo}
        onChange={(e) => onRefNo(e.target.value)}
        aria-label="Ref. No."
        className="absolute left-[13.2%] top-[91.2%] h-[8%] w-[14.6%] border-0 bg-white px-0.5 text-[11px] font-semibold leading-none text-slate-900 outline-none"
      />
      <input
        value={date}
        onChange={(e) => onDate(e.target.value)}
        aria-label="Date"
        className="absolute left-[77.4%] top-[91.2%] h-[8%] w-[16.8%] border-0 bg-white px-0.5 text-[11px] font-semibold leading-none text-slate-900 outline-none"
      />
    </div>
  );
}

export function NkLetterheadFooter() {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src="/nk-letterhead-footer.jpg"
      alt="N.K. Enterprise address"
      data-print-keep="true"
      className="mt-3 block w-full"
    />
  );
}
