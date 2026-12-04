"use client";

import React from "react";
import type { LabourPaymentExportLine } from "@/lib/downloadLabourPaymentExcel";
import { labourPaymentFooterTotals } from "@/lib/labourPaymentMath";

function money(value: number) {
  return Number(value || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

/**
 * On-screen replica of the client Labour Payment PDF.
 */
export default function LabourPaymentSheetPreview({
  companyName,
  companyAddress,
  nameOfWork,
  department,
  location,
  lines,
}: {
  companyName: string;
  companyAddress?: string;
  nameOfWork?: string;
  department?: string;
  location?: string;
  lines: LabourPaymentExportLine[];
}) {
  const foot = labourPaymentFooterTotals(lines);
  const sumAmount = foot.totalPaymentAmount;
  const sumDone = foot.totalPaymentDone;
  const sumBalance = foot.balance;

  return (
    <div className="bg-white text-black border border-slate-800 p-3 sm:p-4 min-w-[1100px]">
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

      <table className="mt-3 w-full border-collapse text-[9px]">
        <thead>
          <tr>
            <th colSpan={3} className="border border-black p-1 text-center bg-emerald-50">
              Employee details
            </th>
            <th colSpan={2} className="border border-black p-1 text-center bg-emerald-50">
              Period
            </th>
            <th colSpan={4} className="border border-black p-1 text-center bg-emerald-50">
              Total Billing Details
            </th>
            <th colSpan={4} className="border border-black p-1 text-center bg-emerald-50">
              Payment Details
            </th>
            <th rowSpan={2} className="border border-black p-1 text-center align-middle bg-emerald-50 min-w-[90px] leading-tight">
              Paying Through
            </th>
            <th rowSpan={2} className="border border-black p-1 text-center align-middle bg-emerald-50 min-w-[80px] leading-tight">
              Mode of Payment
            </th>
            <th rowSpan={2} className="border border-black p-1 text-center align-middle bg-emerald-50 min-w-[80px]">
              Remarks
            </th>
          </tr>
          <tr>
            <th className="border border-black p-1">SL No.</th>
            <th className="border border-black p-1">Name of Person</th>
            <th className="border border-black p-1">Designation</th>
            <th className="border border-black p-1">From</th>
            <th className="border border-black p-1">To</th>
            <th className="border border-black p-1">Working Days</th>
            <th className="border border-black p-1">Rate Per Day</th>
            <th className="border border-black p-1">Amount</th>
            <th className="border border-black p-1">Total Payment Amount</th>
            <th className="border border-black p-1">Date of Payment</th>
            <th className="border border-black p-1">Actual Payment Done</th>
            <th className="border border-black p-1">Total Payment Done</th>
            <th className="border border-black p-1">Balance</th>
          </tr>
        </thead>
        <tbody>
          {lines.map((line, i) => (
            <tr key={`${line.personNo}-${line.paymentDate}-${i}`}>
              <td className="border border-black p-1 text-center">{line.personNo}</td>
              <td className="border border-black p-1 text-left">{line.fullName}</td>
              <td className="border border-black p-1 text-left">{line.designation}</td>
              <td className="border border-black p-1 text-center font-mono">{line.fromDate}</td>
              <td className="border border-black p-1 text-center font-mono">{line.toDate}</td>
              <td className="border border-black p-1 text-center font-mono">{line.workingDays}</td>
              <td className="border border-black p-1 text-right font-mono">{money(line.ratePerDay)}</td>
              <td className="border border-black p-1 text-right font-mono">{money(line.amount)}</td>
              <td className="border border-black p-1 text-right font-mono font-semibold">
                {money(line.totalPaymentAmount)}
              </td>
              <td className="border border-black p-1 text-center font-mono">{line.paymentDate}</td>
              <td className="border border-black p-1 text-right font-mono">{money(line.actualPayment)}</td>
              <td className="border border-black p-1 text-right font-mono font-semibold">
                {money(line.totalPaymentDone)}
              </td>
              <td
                className={`border border-black p-1 text-right font-mono font-semibold ${
                  line.balance < 0 ? "text-red-600" : ""
                }`}
              >
                {money(line.balance)}
              </td>
              <td className="border border-black p-1 text-left">{line.payingThrough || ""}</td>
              <td className="border border-black p-1 text-left">{line.paymentMode || ""}</td>
              <td className="border border-black p-1 text-left">{line.remarks || ""}</td>
            </tr>
          ))}
          <tr className="font-bold">
            <td className="border border-black p-1" colSpan={7} />
            <td className="border border-black p-1 text-center">Total =</td>
            <td className="border border-black p-1 text-right font-mono">{money(sumAmount)}</td>
            <td className="border border-black p-1" />
            <td className="border border-black p-1" />
            <td className="border border-black p-1 text-right font-mono">{money(sumDone)}</td>
            <td
              className={`border border-black p-1 text-right font-mono ${
                sumBalance < 0 ? "text-red-600" : ""
              }`}
            >
              {money(sumBalance)}
            </td>
            <td className="border border-black p-1" />
            <td className="border border-black p-1" />
            <td className="border border-black p-1" />
          </tr>
        </tbody>
      </table>
    </div>
  );
}
