"use client";

import React from "react";
import type { LabourAttendanceExportRow } from "@/lib/downloadLabourAttendanceExcel";

/**
 * On-screen replica of the client Labour Attendance PDF:
 * wages + Job Description before Date; job text vertical under each day mark;
 * totals = Total Days | Present | Absent | Total Working.
 */
export default function LabourAttendanceSheetPreview({
  companyName,
  companyAddress,
  monthLabel,
  fromTo,
  nameOfWork,
  department,
  location,
  daysInMonth,
  rows,
}: {
  companyName: string;
  companyAddress?: string;
  monthLabel: string;
  fromTo: { from: string; to: string };
  nameOfWork?: string;
  department?: string;
  location?: string;
  daysInMonth: number;
  rows: LabourAttendanceExportRow[];
}) {
  const days = Array.from({ length: daysInMonth }, (_, i) => i + 1);

  let totalDaysSum = 0;
  let totalPresent = 0;
  let totalAbsent = 0;
  let totalWorking = 0;
  for (const row of rows) {
    totalDaysSum += Number(row.totalDays || daysInMonth);
    totalPresent += Number(row.totalPresent || 0);
    totalAbsent += Number(row.totalAbsent || 0);
    totalWorking += Number(row.totalWorkingDay || 0);
  }

  return (
    <div className="bg-white text-black border border-slate-800 p-3 sm:p-4 min-w-[980px]">
      <div className="text-center">
        <div className="text-base sm:text-lg font-bold tracking-wide">{companyName}</div>
        {companyAddress ? (
          <div className="text-[8px] sm:text-[9px] leading-snug mt-0.5 max-w-4xl mx-auto">{companyAddress}</div>
        ) : null}
      </div>

      <div className="mt-3 text-[10px] leading-relaxed">
        <div>Name Of Work: {nameOfWork || ""}</div>
        <div>Department Name : {department || ""}</div>
        <div>Location: {location || ""}</div>
      </div>

      <div className="mt-2 mb-2 text-center text-[11px] font-bold">
        Attendance sheet for the month of {monthLabel} (From {fromTo.from} To {fromTo.to})
      </div>

      <table className="w-full border-collapse text-[9px] table-fixed">
        <thead>
          <tr>
            <th rowSpan={2} className="border border-black p-0.5 w-[28px] align-middle">
              Sl No.
            </th>
            <th rowSpan={2} className="border border-black p-0.5 w-[70px] align-middle">
              Name
            </th>
            <th rowSpan={2} className="border border-black p-0.5 w-[58px] align-middle">
              Designation
            </th>
            <th rowSpan={2} className="border border-black p-0.5 w-[36px] align-middle">
              wages
            </th>
            <th rowSpan={2} className="border border-black p-0.5 w-[52px] align-middle">
              Job Description
            </th>
            <th colSpan={days.length} className="border border-black p-0.5 text-center font-bold">
              Date
            </th>
            <th rowSpan={2} className="border border-black p-0.5 w-[40px] align-middle leading-tight">
              Total
              <br />
              Days
            </th>
            <th rowSpan={2} className="border border-black p-0.5 w-[40px] align-middle">
              Present
            </th>
            <th rowSpan={2} className="border border-black p-0.5 w-[40px] align-middle">
              Absent
            </th>
            <th rowSpan={2} className="border border-black p-0.5 w-[44px] align-middle leading-tight">
              Total
              <br />
              Working
            </th>
          </tr>
          <tr>
            {days.map((day) => (
              <th key={day} className="border border-black p-0 font-mono text-[8px] h-5">
                {day}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={`${row.fullName}-${i}`}>
              <td className="border border-black p-0.5 text-center align-top">{i + 1}</td>
              <td className="border border-black p-0.5 align-top text-left">{row.fullName || ""}</td>
              <td className="border border-black p-0.5 align-top text-left">{row.designation || ""}</td>
              <td className="border border-black p-0.5 text-center align-top font-mono">
                {row.wagePerDay == null || row.wagePerDay === "" ? "" : String(row.wagePerDay)}
              </td>
              <td className="border border-black p-0.5 text-center align-top">
                {String(row.jobDescription || "").trim() || "-"}
              </td>
              {days.map((day) => {
                const mark = row.markCodes?.[String(day)] || "";
                const job = row.dayJobs?.[String(day)] || "";
                return (
                  <td key={day} className="border border-black p-0 align-top text-center h-[118px]">
                    <div
                      className={`h-4 leading-4 font-bold text-[9px] ${
                        mark === "A" ? "text-red-600" : "text-black"
                      }`}
                    >
                      {mark || ""}
                    </div>
                    <div className="h-[100px] flex items-end justify-center overflow-hidden px-px">
                      {job ? (
                        <span
                          className="inline-block text-[7px] leading-none text-black origin-bottom"
                          style={{
                            writingMode: "vertical-rl",
                            transform: "rotate(180deg)",
                            maxHeight: "98px",
                          }}
                          title={job}
                        >
                          {job}
                        </span>
                      ) : null}
                    </div>
                  </td>
                );
              })}
              <td className="border border-black p-0.5 text-center align-top font-mono">
                {row.totalDays || daysInMonth}
              </td>
              <td className="border border-black p-0.5 text-center align-top font-mono">
                {row.totalPresent || 0}
              </td>
              <td className="border border-black p-0.5 text-center align-top font-mono">
                {row.totalAbsent || 0}
              </td>
              <td className="border border-black p-0.5 text-center align-top font-mono">
                {row.totalWorkingDay || 0}
              </td>
            </tr>
          ))}
          <tr className="font-bold">
            <td className="border border-black p-1 text-right" colSpan={5}>
              Total=
            </td>
            {days.map((day) => (
              <td key={`t-${day}`} className="border border-black p-0" />
            ))}
            <td className="border border-black p-1 text-center font-mono">{totalDaysSum}</td>
            <td className="border border-black p-1 text-center font-mono">{totalPresent}</td>
            <td className="border border-black p-1 text-center font-mono">{totalAbsent}</td>
            <td className="border border-black p-1 text-center font-mono">{totalWorking}</td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}
