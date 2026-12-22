import { applicantPhotoUrl } from "@/lib/applicantFormFields";
import { isNkCompany } from "@/lib/nkLogo";

export type IdCardCompany = {
  slug: string;
  name: string;
  shortName: string;
  addressLines: string[];
  returnLine: string;
  emergencyPhone: string;
  email: string;
};

export type IdCardPerson = {
  id: string;
  name: string;
  fatherName: string;
  designation: string;
  employeeCode: string;
  dob: string;
  validUpto: string;
  mobile: string;
  unit: string;
  photo: string;
};

function text(value: unknown) {
  return String(value ?? "").trim();
}

export function formatIdCardDate(value: unknown) {
  const raw = text(value);
  if (!raw) return "";
  if (/^\d{2}[./-]\d{2}[./-]\d{4}$/.test(raw)) return raw.replace(/[/-]/g, ".");
  if (/^\d{4}-\d{2}-\d{2}/.test(raw)) {
    const [y, m, d] = raw.slice(0, 10).split("-");
    return `${d}.${m}.${y}`;
  }
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return raw;
  return `${String(date.getDate()).padStart(2, "0")}.${String(date.getMonth() + 1).padStart(2, "0")}.${date.getFullYear()}`;
}

export function defaultValidUpto(from = new Date()) {
  const date = new Date(from);
  date.setFullYear(date.getFullYear() + 1);
  return `${String(date.getDate()).padStart(2, "0")}.${String(date.getMonth() + 1).padStart(2, "0")}.${date.getFullYear()}`;
}

export function idCardCompany(slug?: string | null, extras?: { legalName?: string; shortName?: string }): IdCardCompany {
  if (isNkCompany(slug)) {
    return {
      slug: "nk",
      name: "N K ENTERPRISE",
      shortName: "N.K. Enterprise",
      addressLines: [
        "Nabaneer Apartment, F-3/2, 3rd Floor, New Town,",
        "Mohishgote, P.O.- Krishnapur, Kolkata - 700 102",
      ],
      returnLine: "Kolkata, West Bengal - 700102",
      emergencyPhone: "9804057947",
      email: "nkenterprise063@gmail.com",
    };
  }
  const name = text(extras?.shortName || extras?.legalName || slug || "Company").toUpperCase();
  return {
    slug: text(slug),
    name,
    shortName: text(extras?.shortName || extras?.legalName || slug || "Company"),
    addressLines: [],
    returnLine: "",
    emergencyPhone: "",
    email: "",
  };
}

function designationOf(person: any) {
  const job = text(person?.jobRole?.name);
  const category = text(person?.roleCategory?.name);
  if (category && !/^(others|civilian|general .+)$/i.test(category)) return category;
  return job || category || "—";
}

export function toIdCardPerson(person: any, validUpto?: string): IdCardPerson {
  const form = person?.formData || {};
  return {
    id: text(person?.id),
    name: text(person?.fullName || form.name) || "—",
    fatherName: text(person?.fatherOrHusband || form.fatherOrHusband || form.fatherName) || "—",
    designation: designationOf(person),
    employeeCode: text(person?.employeeCode || form.officeApplicantId) || "—",
    dob: formatIdCardDate(person?.dateOfBirth || form.dateOfBirth) || "—",
    validUpto: formatIdCardDate(validUpto) || defaultValidUpto(),
    mobile: text(person?.mobile || form.mobile) || "—",
    unit: text(person?.site?.name || person?.shortlistSiteName || form.shortlistSiteName) || "—",
    photo: applicantPhotoUrl(person),
  };
}

export function idCardVerifyPath(companySlug: string, employeeCode: string, validUpto?: string) {
  const path = `/id/${encodeURIComponent(companySlug)}/${encodeURIComponent(employeeCode)}`;
  const valid = formatIdCardDate(validUpto);
  return valid ? `${path}?valid=${encodeURIComponent(valid)}` : path;
}

export function idCardQrPayload(company: IdCardCompany, person: IdCardPerson) {
  return [
    company.name,
    `EMP ID: ${person.employeeCode}`,
    `NAME: ${person.name}`,
    `FATHER: ${person.fatherName}`,
    `DESIGNATION: ${person.designation}`,
    `DOB: ${person.dob}`,
    `MOBILE: ${person.mobile}`,
    `UNIT: ${person.unit}`,
    `VALID UPTO: ${person.validUpto}`,
  ].join("\n");
}

export function idCardFileName(person: IdCardPerson) {
  const code = person.employeeCode.replace(/[^\w.-]+/g, "_") || "employee";
  const name = person.name.replace(/[^\w.-]+/g, "_") || "id-card";
  return `${code}_${name}_ID_Card.pdf`;
}
