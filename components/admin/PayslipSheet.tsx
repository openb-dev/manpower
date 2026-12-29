"use client";

import React from "react";
import { NK_LOGO_SRC, isNkCompany } from "@/lib/nkLogo";
import type { MovementOrderCompany } from "@/lib/movementOrder";
import { payslipFigures, payslipMonthLabel, type PayslipDraft } from "@/lib/payslip";

const CELL = "border border-[#000] px-1.5 py-0.5 align-middle";
const BAND = `${CELL} bg-[#b4c6e7]/80 text-center font-bold`;

/** The printed slip. Values are entered in PayslipForm. */
export default function PayslipSheet({
  company,
  monthKey,
  draft,
}: {
  company: MovementOrderCompany;
  monthKey: string;
  draft: PayslipDraft;
}) {
  const figures = payslipFigures(draft);
  const nk = isNkCompany(company.slug);
  const money = (value: number) => (value ? value.toFixed(2) : "0");

  const info = [
    ["Employee's Name :", draft.employeeName, "Designation :", draft.designation],
    ["Date of Joining :", draft.joiningDate, "Category :", draft.category],
    ["UAN No.:", draft.uan, "ESIC No.:", draft.esicNo],
    ["Bank :", draft.bank, "Account No.:", draft.accountNo],
  ];
  const earnings: [string, number][] = [
    ["Basic Salary", figures.basic],
    ["Bonus", figures.bonus],
    ["Uniform & Washing Allowance", figures.washing],
    ["HRA", figures.hra],
    ["Conveyance Allowance", figures.conveyance],
    ["Medical Allowance", figures.medical],
  ];
  const deductions: [string, number][] = [
    [`EPF ${draft.epfPercent || 0}%`, figures.epf],
    [`ESIC ${draft.esicPercent || 0}%`, figures.esic],
    ["P.Tax :-", figures.ptax],
  ];

  return (
    <div
      className="payslip-sheet relative mx-auto w-[794px] bg-[#fff] p-9 text-[14px] leading-snug text-[#000] shadow-lg"
      style={{ fontFamily: '"Bookman Old Style", "Century Schoolbook", Georgia, serif' }}
    >
      <div className="relative border-2 border-[#000]">
        {nk ? (
          <div className="pointer-events-none absolute left-[150px] top-[230px] h-[420px] w-[420px] opacity-[0.07]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={NK_LOGO_SRC} alt="" className="h-full w-full" />
          </div>
        ) : null}

        <div className="relative px-4 pb-2 pt-3 text-center">
          {nk ? (
            <div className="mx-auto mb-2 mt-1 h-[84px] w-[84px]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={NK_LOGO_SRC} alt="N.K. Enterprise logo" className="h-full w-full" />
            </div>
          ) : null}
          <div className="text-[22px] font-bold underline" style={{ fontFamily: "Arial, Helvetica, sans-serif" }}>
            {nk ? "M/s N. K. Enterprise" : company.name}
          </div>
          {company.address ? (
            <div className="mx-auto mt-1 max-w-[620px] text-[13px] font-bold">Office Add.: {company.address}</div>
          ) : null}
        </div>

        <table className="relative w-full table-fixed border-collapse">
          <colgroup>
            {[52, 110, 131, 96, 52, 75, 118, 86].map((width, i) => (
              <col key={i} style={{ width }} />
            ))}
          </colgroup>
          <tbody>
            <tr>
              <td colSpan={8} className={`${BAND} text-[16px] underline`}>
                Pay Slip for the Month of {payslipMonthLabel(monthKey)}
              </td>
            </tr>
            {info.map(([leftLabel, leftValue, rightLabel, rightValue]) => (
              <tr key={leftLabel}>
                <td colSpan={2} className={CELL}>{leftLabel}</td>
                <td colSpan={2} className={`${CELL} break-words font-bold`}>{leftValue}</td>
                <td colSpan={2} className={CELL}>{rightLabel}</td>
                <td colSpan={2} className={`${CELL} break-words font-bold`}>{rightValue}</td>
              </tr>
            ))}
            <tr className="h-[100px]">
              <td colSpan={2} className={CELL}>Job Location :</td>
              <td colSpan={2} className={`${CELL} whitespace-pre-wrap break-words text-center`}>{draft.jobLocation}</td>
              <td colSpan={2} className={CELL}>Per Day Wages-</td>
              <td className={`${CELL} text-right font-bold`}>{figures.perDay.toFixed(2)}</td>
              <td className={`${CELL} text-center font-bold`}>{draft.days}</td>
            </tr>
            <tr>
              <td colSpan={4} className={BAND}>Earnings</td>
              <td colSpan={4} className={BAND}>Deductions</td>
            </tr>
            <tr className="text-[12px] font-bold">
              <td className={`${CELL} text-center`}>Sr No.</td>
              <td colSpan={2} className={`${CELL} text-center`}>Salary Head</td>
              <td className={`${CELL} text-center`}>Amount</td>
              <td className={`${CELL} text-center`}>Sr No.</td>
              <td colSpan={2} className={`${CELL} text-center`}>Salary Head</td>
              <td className={`${CELL} text-center`}>Amount</td>
            </tr>
            {earnings.map(([label, value], i) => {
              const deduction = deductions[i];
              return (
                <tr key={label}>
                  <td className={`${CELL} text-center text-[11px]`}>{i + 1}</td>
                  <td colSpan={2} className={CELL}>{label}</td>
                  <td className={`${CELL} text-right`}>{money(value)}</td>
                  <td className={`${CELL} text-center`}>{deduction ? i + 1 : ""}</td>
                  <td colSpan={2} className={CELL}>{deduction?.[0]}</td>
                  <td className={`${CELL} text-right`}>{deduction ? money(deduction[1]) : ""}</td>
                </tr>
              );
            })}
            <tr className="font-bold">
              <td colSpan={3} className={`${CELL} text-right`}>Total Earnings :-</td>
              <td className={`${CELL} text-right`}>{figures.totalEarnings.toFixed(2)}</td>
              <td colSpan={3} className={`${CELL} text-right`}>Total deductions :-</td>
              <td className={`${CELL} text-right`}>{figures.totalDeductions.toFixed(2)}</td>
            </tr>
            <tr className="font-bold">
              <td colSpan={7} className={`${CELL} text-right`}>Gross Amount :-</td>
              <td className={`${CELL} text-right`}>{figures.net.toFixed(2)}</td>
            </tr>
            <tr>
              <td colSpan={2} className={`${CELL} text-center`}>Amount (in words)</td>
              <td colSpan={6} className={`${CELL} text-right font-bold`}>{figures.words}</td>
            </tr>
          </tbody>
        </table>

        <div className="relative h-[115px] border-t border-[#000] px-7 text-[13px]">
          <div className="absolute right-16 top-4">Authorized Signatory</div>
          <div className="absolute bottom-1 left-7 w-[210px] border-t border-[#000] pt-1 text-center font-bold">
            Employee Signature
          </div>
          <div className="absolute bottom-1 right-10 w-[210px] border-t border-[#000] pt-1 text-center font-bold">
            For {nk ? "M/s. N.K. Enterprise" : company.name}
          </div>
        </div>
      </div>
    </div>
  );
}
