import { designationOf } from "@/lib/movementOrder";
import { amountInIndianWords } from "@/lib/billing/wageBill";

/** Everything entered for a slip, as typed. An empty basic, HRA or deduction means "work it out". */
const EMPTY_DRAFT = {
  employeeName: "",
  designation: "",
  joiningDate: "",
  category: "",
  uan: "",
  esicNo: "",
  bank: "",
  accountNo: "",
  jobLocation: "",
  perDay: "",
  days: "",
  basic: "",
  hraPercent: "",
  hra: "",
  bonus: "",
  washing: "",
  conveyance: "",
  medical: "",
  epfPercent: "",
  epf: "",
  esicPercent: "",
  esic: "",
  ptax: "",
};

export type PayslipDraft = typeof EMPTY_DRAFT;

export function sanitizePayslipDraft(raw: unknown, base: PayslipDraft = EMPTY_DRAFT): PayslipDraft {
  const saved = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const draft = { ...base };
  for (const key of Object.keys(EMPTY_DRAFT) as (keyof PayslipDraft)[]) {
    if (saved[key] !== undefined) draft[key] = String(saved[key] ?? "").slice(0, 300);
  }
  return draft;
}

export function isMonthKey(value: string) {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(value);
}

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export function payslipMonthLabel(monthKey: string) {
  const [year, month] = monthKey.split("-").map(Number);
  return `${MONTHS[month - 1]} ${year}`;
}

/** 01-May-26, as on the company's slip. */
function joiningDateText(value: unknown) {
  const match = String(value || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return "";
  return `${match[3]}-${MONTHS[Number(match[2]) - 1].slice(0, 3)}-${match[1].slice(2)}`;
}

const CATEGORY: Record<string, string> = { SKILLED: "Skilled", SEMI_SKILLED: "Semi-skilled", UNSKILLED: "Unskilled" };

const round2 = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;
const amount = (value: string) => {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? round2(number) : 0;
};

export function defaultPayslipDraft(person: any, attendanceDays: number | null): PayslipDraft {
  const form = person?.formData || {};
  const daily = person?.wageBasis === "DAILY";
  const rate = Number(person?.basicRate || 0);
  // Daily-wage staff store the day rate; monthly staff store the salary for `divisorDays` days.
  const divisor = daily ? 26 : Number(person?.divisorDays) || 26;
  const perDay = daily ? rate : rate / divisor;
  return {
    ...EMPTY_DRAFT,
    employeeName: String(person?.fullName || "").toUpperCase(),
    designation: designationOf(person).toUpperCase(),
    joiningDate: joiningDateText(person?.joiningDate),
    category: CATEGORY[person?.skill] || "",
    uan: String(person?.uan || ""),
    esicNo: String(person?.esicNo || ""),
    bank: String(form.bankName || "").toUpperCase(),
    accountNo: String(person?.bankAccountNo || form.accountNo || ""),
    jobLocation: String(person?.site?.name || ""),
    perDay: rate ? round2(perDay).toFixed(2) : "",
    days: String(attendanceDays ?? divisor),
    epfPercent: "12",
    esicPercent: "0.75",
  };
}

/** West Bengal professional tax slab on the month's earnings. */
function professionalTax(earnings: number) {
  if (earnings > 40000) return 200;
  if (earnings > 25000) return 150;
  if (earnings > 15000) return 130;
  if (earnings > 10000) return 110;
  return 0;
}

export function payslipFigures(draft: PayslipDraft) {
  const days = amount(draft.days);
  const typedBasic = draft.basic.trim() !== "";
  const autoBasic = Math.round(amount(draft.perDay) * days);
  const basic = typedBasic ? amount(draft.basic) : autoBasic;
  const perDay = typedBasic ? (days ? round2(basic / days) : 0) : amount(draft.perDay);

  const autoHra = Math.round((basic * amount(draft.hraPercent)) / 100);
  const hra = draft.hra.trim() ? amount(draft.hra) : autoHra;
  const bonus = amount(draft.bonus);
  const washing = amount(draft.washing);
  const conveyance = amount(draft.conveyance);
  const medical = amount(draft.medical);
  const totalEarnings = round2(basic + bonus + washing + hra + conveyance + medical);

  const auto = {
    // EPF is on basic pay up to the Rs 15,000 wage ceiling.
    epf: Math.round((Math.min(basic, 15000) * amount(draft.epfPercent)) / 100),
    // ESIC is rounded up to the next rupee; bonus is not part of ESIC wages.
    esic: Math.ceil(round2((totalEarnings - bonus) * amount(draft.esicPercent)) / 100),
    ptax: professionalTax(totalEarnings),
  };
  const epf = draft.epf.trim() ? amount(draft.epf) : auto.epf;
  const esic = draft.esic.trim() ? amount(draft.esic) : auto.esic;
  const ptax = draft.ptax.trim() ? amount(draft.ptax) : auto.ptax;
  const totalDeductions = round2(epf + esic + ptax);

  const net = round2(totalEarnings - totalDeductions);
  const words = amountInIndianWords(Math.abs(net)).replace(/\b[a-z]/g, (letter) => letter.toUpperCase());

  return {
    perDay,
    autoBasic,
    basic,
    autoHra,
    hra,
    bonus,
    washing,
    conveyance,
    medical,
    totalEarnings,
    auto,
    epf,
    esic,
    ptax,
    totalDeductions,
    net,
    words: net < 0 ? `Minus ${words}` : words,
  };
}

export function payslipFileName(person: any, monthKey: string) {
  const clean = (value: unknown) => String(value || "").replace(/[^\w.-]+/g, "_");
  return `${clean(person?.employeeCode) || "employee"}_${clean(person?.fullName) || "payslip"}_Payslip_${monthKey}.pdf`;
}
