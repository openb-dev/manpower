import { applicantPhotoUrl, formatDateDmy } from "@/lib/applicantFormFields";
import { isNkCompany } from "@/lib/nkLogo";

export const DEFAULT_SIGNATORY = "Authorised Signatory";

export type MovementOrderCompany = {
  slug: string;
  name: string;
  address: string;
  website: string;
  email: string;
  phones: string;
};

export type MovementOrderPerson = {
  id: string;
  employeeCode: string;
  name: string;
  contactNo: string;
  dateOfBirth: string;
  fatherName: string;
  age: string;
  villCity: string;
  ps: string;
  po: string;
  district: string;
  pin: string;
  nominee: string;
  nomineeRelation: string;
  nomineeDob: string;
  designation: string;
  site: string;
  photo: string;
};

export type MovementOrderDraft = {
  toLine1: string;
  toLine2: string;
  toLine3: string;
  toLine4: string;
  refNo: string;
  date: string;
  action: "posted" | "withdrawn";
  direction: "at" | "from";
  site: string;
  effectFrom: string;
  inPlaceOf1: string;
  inPlaceOf2: string;
  nomineeDob: string;
};

function text(value: unknown) {
  return String(value ?? "").trim();
}

function todayDmy(from = new Date()) {
  return `${String(from.getDate()).padStart(2, "0")}-${String(from.getMonth() + 1).padStart(2, "0")}-${from.getFullYear()}`;
}

export function movementOrderCompany(slug?: string | null, extras?: { legalName?: string; shortName?: string }): MovementOrderCompany {
  if (isNkCompany(slug)) {
    return {
      slug: "nk",
      name: "M/s. N.K. Enterprise",
      address:
        "Nabanir Apartment, F-3/2, 3rd Floor, Mohishgote, Dhalipara, P.O.- Krishnapur, P.S.-New Town, Kolkata-700102",
      website: "www.nkenterprisekolkata.com",
      email: "nkenterprise063@gmail.com",
      phones: "9804057947 / 7980350454",
    };
  }
  return {
    slug: text(slug),
    name: text(extras?.legalName || extras?.shortName || slug || "Company"),
    address: "",
    website: "",
    email: "",
    phones: "",
  };
}

function ageFromDob(value: unknown) {
  const raw = text(value);
  if (!raw) return "";
  let date: Date | null = null;
  if (/^\d{4}-\d{2}-\d{2}/.test(raw)) date = new Date(raw.slice(0, 10));
  else if (/^\d{1,2}[./-]\d{1,2}[./-]\d{4}$/.test(raw)) {
    const [d, m, y] = raw.split(/[./-]/);
    date = new Date(Number(y), Number(m) - 1, Number(d));
  } else {
    const parsed = new Date(raw);
    if (!Number.isNaN(parsed.getTime())) date = parsed;
  }
  if (!date || Number.isNaN(date.getTime())) return "";
  const now = new Date();
  let age = now.getFullYear() - date.getFullYear();
  const monthDiff = now.getMonth() - date.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && now.getDate() < date.getDate())) age -= 1;
  return age >= 0 ? String(age) : "";
}

export function designationOf(person: any) {
  const job = text(person?.jobRole?.name);
  const category = text(person?.roleCategory?.name);
  if (category && !/^(others|civilian|general .+)$/i.test(category)) return category;
  return job || category || "Security";
}

export function toMovementOrderPerson(person: any): MovementOrderPerson {
  const form = person?.formData || {};
  const dob = person?.dateOfBirth || form.dateOfBirth;
  const nominee = text(form.nominee);
  const relation = text(form.nomineeRelation);
  return {
    id: text(person?.id),
    employeeCode: text(person?.employeeCode) || "—",
    name: text(person?.fullName || form.name) || "—",
    contactNo: text(person?.mobile || form.mobile) || "—",
    dateOfBirth: formatDateDmy(dob, "") || "—",
    fatherName: text(person?.fatherOrHusband || form.fatherOrHusband || form.fatherName) || "—",
    age: text(form.age) || ageFromDob(dob) || "—",
    villCity:
      text(form.permanentAddress || form.villageAddress || person?.permanentAddress || person?.presentAddress) || "—",
    ps: text(form.permanentPS || form.villagePS) || "—",
    po: text(form.permanentPO || form.villagePO) || "—",
    district: text(form.permanentDistrict || form.villageDistrict) || "—",
    pin: text(form.permanentPin || form.villagePin || form.presentPin) || "—",
    nominee: nominee || "—",
    nomineeRelation: relation,
    nomineeDob: formatDateDmy(form.nomineeDob || form.nomineeDateOfBirth, ""),
    designation: designationOf(person),
    site: text(person?.site?.name) || "",
    photo: applicantPhotoUrl(person),
  };
}

const DRAFT_TEXT_MAX = 200;

function clipDraftText(value: unknown, fallback = "") {
  const raw = String(value ?? fallback).trim();
  return raw.slice(0, DRAFT_TEXT_MAX);
}

export function normalizeMovementOrderDraft(raw: unknown, person: MovementOrderPerson): MovementOrderDraft {
  const base = defaultMovementOrderDraft(person);
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return base;
  const saved = raw as Record<string, unknown>;
  return {
    toLine1: clipDraftText(saved.toLine1, base.toLine1),
    toLine2: clipDraftText(saved.toLine2, base.toLine2),
    toLine3: clipDraftText(saved.toLine3, base.toLine3),
    toLine4: clipDraftText(saved.toLine4, base.toLine4),
    refNo: clipDraftText(saved.refNo, base.refNo),
    date: clipDraftText(saved.date, base.date),
    action: saved.action === "withdrawn" ? "withdrawn" : "posted",
    direction: saved.direction === "from" ? "from" : "at",
    site: clipDraftText(saved.site, base.site),
    effectFrom: clipDraftText(saved.effectFrom, base.effectFrom),
    inPlaceOf1: clipDraftText(saved.inPlaceOf1, base.inPlaceOf1),
    inPlaceOf2: clipDraftText(saved.inPlaceOf2, base.inPlaceOf2),
    nomineeDob: clipDraftText(saved.nomineeDob, base.nomineeDob),
  };
}

export function defaultMovementOrderDraft(person: MovementOrderPerson): MovementOrderDraft {
  const today = todayDmy();
  return {
    toLine1: "",
    toLine2: "",
    toLine3: "",
    toLine4: "",
    refNo: "",
    date: today,
    action: "posted",
    direction: "at",
    site: person.site,
    effectFrom: today,
    inPlaceOf1: "",
    inPlaceOf2: "",
    nomineeDob: person.nomineeDob,
  };
}

export function movementOrderFileName(person: MovementOrderPerson) {
  const code = person.employeeCode.replace(/[^\w.-]+/g, "_") || "employee";
  const name = person.name.replace(/[^\w.-]+/g, "_") || "movement-order";
  return `${code}_${name}_Movement_Order.pdf`;
}
