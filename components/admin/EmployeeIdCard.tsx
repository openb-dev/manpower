"use client";

import React, { useEffect, useState } from "react";
import { NK_LOGO_SRC, isNkCompany } from "@/lib/nkLogo";
import { idCardQrPayload, type IdCardCompany, type IdCardPerson } from "@/lib/idCard";

const CARD_W = 280;
const CARD_H = 500;

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div className="grid grid-cols-[88px_10px_1fr] items-start text-[12px] leading-[1.3] text-[#1e2a78] font-bold">
      <span>{label}</span>
      <span>:</span>
      <span className="font-extrabold break-words">{value}</span>
    </div>
  );
}

export default function EmployeeIdCard({
  company,
  person,
}: {
  company: IdCardCompany;
  person: IdCardPerson;
}) {
  const [qr, setQr] = useState("");

  useEffect(() => {
    let cancelled = false;
    import("qrcode")
      .then((mod) =>
        mod.toDataURL(idCardQrPayload(company, person), {
          margin: 2,
          width: 280,
          errorCorrectionLevel: "H",
          color: { dark: "#111111", light: "#ffffff" },
        }),
      )
      .then((url) => {
        if (!cancelled) setQr(url);
      })
      .catch(() => {
        if (!cancelled) setQr("");
      });
    return () => {
      cancelled = true;
    };
  }, [company, person]);

  return (
    <div className="id-card-pair flex flex-wrap justify-center gap-4" data-employee-code={person.employeeCode}>
      <article
        className="id-card relative flex flex-col overflow-hidden bg-white shadow-md"
        style={{ width: CARD_W, height: CARD_H, borderRadius: 10 }}
      >
        <div className="relative shrink-0 bg-[#0b6cb5] px-3 pb-5 pt-2.5">
          <div className="flex items-start gap-2">
            {isNkCompany(company.slug) ? (
              // Square box keeps the shield in proportion when html2canvas exports the card.
              <img src={NK_LOGO_SRC} alt="" className="-mx-[3px] h-[50px] w-[50px] max-w-none shrink-0" />
            ) : (
              <div className="flex h-[50px] w-[44px] items-center justify-center rounded bg-white/15 text-[10px] font-black text-white">
                {company.shortName.slice(0, 3).toUpperCase()}
              </div>
            )}
            <div className="min-w-0 pt-0.5 text-white">
              <div className="text-[17px] font-black leading-none tracking-wide text-[#e11d2e] drop-shadow-[0_1px_0_#fff]">
                {company.name}
              </div>
              {company.addressLines.map((line) => (
                <div key={line} className="mt-0.5 text-[8px] font-semibold leading-tight text-white">
                  {line}
                </div>
              ))}
            </div>
          </div>
          <div className="absolute inset-x-[-12px] bottom-[-14px] h-[28px] rounded-[50%] bg-white" />
        </div>

        <div className="relative z-10 mt-1 flex justify-center">
          <div className="h-[96px] w-[82px] overflow-hidden rounded-xl border-[3px] border-[#1e3a8a] bg-slate-100">
            {person.photo ? (
              <img src={person.photo} alt={person.name} className="h-full w-full object-cover" />
            ) : (
              <div className="flex h-full items-center justify-center text-[10px] font-bold text-slate-400">PHOTO</div>
            )}
          </div>
        </div>

        <div className="mx-3 mt-2">
          <div
            className="bg-[#1d6fd1] py-1 text-center text-[12px] font-black tracking-wide text-white"
            style={{ clipPath: "polygon(0 0, 100% 0, 96% 100%, 0 100%)" }}
          >
            EMPLOYEE IDENTITY CARD
          </div>
        </div>

        <div className="flex-1 space-y-[3px] px-4 pt-2">
          <Field label="Name" value={person.name} />
          <Field label="Father Name" value={person.fatherName} />
          <Field label="Designation" value={person.designation} />
          <Field label="EMP. ID." value={person.employeeCode} />
          <Field label="D.O.B" value={person.dob} />
          <Field label="Valid upto" value={person.validUpto} />
          <Field label="Mobile" value={person.mobile} />
          <Field label="UNIT" value={person.unit} />
        </div>

        <div className="relative mt-auto flex h-[70px] shrink-0 items-center justify-between bg-gradient-to-r from-[#0b6cb5] via-[#1558a8] to-[#1e3a8a] px-3">
          <div className="flex h-[50px] w-[50px] items-center justify-center rounded-full border-[3px] border-[#d4a017] bg-[#f6e27a] text-center shadow">
            <div>
              <div className="text-[6px] font-black leading-none text-[#7a4b00]">CERTIFIED</div>
              <div className="text-[10px] font-black leading-none text-[#1e3a8a]">ISO 9001</div>
              <div className="text-[6px] font-black leading-none text-[#7a4b00]">CERTIFIED</div>
            </div>
          </div>
          <div className="text-center text-white">
            <svg viewBox="0 0 80 28" className="mx-auto h-5 w-14" aria-hidden>
              <path
                d="M6 20 C18 4, 22 24, 34 12 C42 4, 46 22, 58 10 C64 6, 70 16, 76 12"
                fill="none"
                stroke="#ffffff"
                strokeWidth="1.6"
              />
            </svg>
            <div className="text-[9px] font-bold leading-none">Issuing Authority</div>
          </div>
        </div>
      </article>

      <article
        className="id-card relative flex flex-col overflow-hidden bg-white shadow-md"
        style={{ width: CARD_W, height: CARD_H, borderRadius: 10 }}
      >
        <div className="relative shrink-0 bg-[#0b6cb5] px-3 pb-4 pt-3">
          <div className="flex justify-center">
            <div className="rounded-full bg-[#3b1d78] px-5 py-1.5 text-[13px] font-black tracking-wide text-white">
              TERMS & CONDITIONS
            </div>
          </div>
          <div className="absolute inset-x-[-12px] bottom-[-14px] h-[28px] rounded-[50%] bg-white" />
        </div>

        <ul className="mt-5 space-y-1.5 px-5 text-[11px] font-semibold leading-snug text-[#1e2a78]">
          <li>• Refrain yourself from tampering the ID Card.</li>
          <li>• Please carry the ID Card when on duty.</li>
          <li>• The Identity Card is not transferable under any circumstances.</li>
          <li>• Loss / Damage of the Card must be reported to the authority instantly.</li>
        </ul>

        <div className="mx-5 mt-3 rounded-xl border-2 border-[#38bdf8] px-3 py-2 text-[12px] font-bold text-[#1e2a78]">
          <div>Emergency No. : {person.mobile !== "—" ? person.mobile : company.emergencyPhone || "—"}</div>
          <div className="break-all">Email : {company.email || "—"}</div>
        </div>

        <div className="mt-3 flex justify-center">
          {qr ? (
            <img src={qr} alt={`QR ${person.employeeCode}`} className="h-[118px] w-[118px] bg-white" />
          ) : (
            <div className="flex h-[118px] w-[118px] items-center justify-center border border-slate-200 text-[10px] text-slate-400">
              QR
            </div>
          )}
        </div>

        <div className="mt-2 mb-2 shrink-0 px-4 pb-1 text-center">
          <div className="text-[11px] font-black italic text-[#1e2a78]">IF FOUND PLEASE RETURN TO</div>
          <div className="mt-0.5 text-[20px] font-black leading-tight tracking-wide text-[#e11d2e]">{company.name}</div>
          {company.returnLine ? (
            <div className="mt-0.5 text-[11px] font-bold leading-tight text-slate-800">{company.returnLine}</div>
          ) : null}
        </div>

        <div className="relative mt-auto h-[36px] shrink-0 bg-gradient-to-r from-[#0b6cb5] via-[#1d4ed8] to-[#1e3a8a]">
          <div className="absolute inset-x-[-10px] top-[-10px] h-[18px] rounded-[50%] bg-white" />
        </div>
      </article>
    </div>
  );
}
