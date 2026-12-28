import { DEFAULT_SIGNATORY, designationOf } from "@/lib/movementOrder";

export type ExperienceCertificateDraft = {
  refNo: string;
  date: string;
  title: string;
  name: string;
  relation: string;
  parentName: string;
  address: string;
  fromDate: string;
  toDate: string;
  designation: string;
  site: string;
  pronoun: string;
  possessive: string;
  signatory: string;
};

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

function text(value: unknown) {
  return String(value ?? "").trim();
}

function ordinal(day: number) {
  const rest = day % 100;
  if (rest >= 11 && rest <= 13) return `${day}th`;
  if (day % 10 === 1) return `${day}st`;
  if (day % 10 === 2) return `${day}nd`;
  if (day % 10 === 3) return `${day}rd`;
  return `${day}th`;
}

/** 01st October 2025, as on the sample certificate. */
export function certificateDate(value: unknown) {
  const raw = text(value);
  if (!raw) return "";
  const iso = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
  const date = iso ? new Date(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3])) : new Date(raw);
  if (Number.isNaN(date.getTime())) return "";
  const day = date.getDate();
  return `${String(day).padStart(2, "0")}${ordinal(day).replace(/^\d+/, "")} ${MONTHS[date.getMonth()]} ${date.getFullYear()}`;
}

function todayDmy(from = new Date()) {
  return `${String(from.getDate()).padStart(2, "0")}-${String(from.getMonth() + 1).padStart(2, "0")}-${from.getFullYear()}`;
}

function courtesy(gender: unknown) {
  const value = text(gender).toLowerCase();
  if (value.startsWith("f") || value === "woman" || value === "lady") {
    return { title: "Ms.", relation: "D/o", pronoun: "her", possessive: "her" };
  }
  return { title: "Mr.", relation: "S/o", pronoun: "him", possessive: "his" };
}

function addressOf(person: any) {
  const form = person?.formData || person?.applicant?.formData || {};
  const line = text(
    person?.permanentAddress ||
      person?.applicant?.permanentAddress ||
      form.permanentAddress ||
      person?.presentAddress ||
      person?.applicant?.presentAddress ||
      form.presentAddress,
  );
  const district = text(form.permanentDistrict || form.presentDistrict);
  const state = text(form.permanentState || form.presentState);
  const pin = text(form.permanentPin || form.presentPin || form.pin);
  const extra = [district, state, pin].filter((part) => part && !line.toLowerCase().includes(part.toLowerCase()));
  return [line, ...extra].filter(Boolean).join(", ");
}

export function defaultExperienceCertificateDraft(person: any): ExperienceCertificateDraft {
  const words = courtesy(person?.gender || person?.applicant?.gender || person?.formData?.gender);
  const parent = text(person?.fatherOrHusband || person?.applicant?.fatherOrHusband || person?.formData?.fatherOrHusband);
  return {
    refNo: "",
    date: todayDmy(),
    title: words.title,
    name: text(person?.fullName || person?.name),
    relation: words.relation,
    parentName: parent ? (/^(mr|mrs|ms)\.?\s/i.test(parent) ? parent : `Mr. ${parent}`) : "",
    address: addressOf(person),
    fromDate: certificateDate(person?.joiningDate),
    toDate: certificateDate(person?.deletedAt || person?.leftOn || new Date()),
    designation: designationOf(person),
    site: text(person?.site?.name),
    pronoun: words.pronoun,
    possessive: words.possessive,
    signatory: DEFAULT_SIGNATORY,
  };
}

export function sanitizeExperienceCertificateDraft(raw: unknown, base: ExperienceCertificateDraft): ExperienceCertificateDraft {
  const saved = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const draft = { ...base };
  for (const key of Object.keys(base) as (keyof ExperienceCertificateDraft)[]) {
    if (saved[key] !== undefined) draft[key] = text(saved[key]).slice(0, 400);
  }
  // "Proprietor" was the old default and is now part of the stamp.
  if (draft.signatory === "Proprietor") draft.signatory = DEFAULT_SIGNATORY;
  return draft;
}

export function experienceCertificateFileName(person: { employeeCode?: string; fullName?: string; name?: string }) {
  const code = text(person.employeeCode).replace(/[^\w.-]+/g, "_") || "employee";
  const name = text(person.fullName || person.name).replace(/[^\w.-]+/g, "_") || "certificate";
  return `${code}_${name}_Experience_Certificate.pdf`;
}
