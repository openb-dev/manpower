export const QUALIFICATION_OPTIONS = [
  "Class 8 or below",
  "Madhyamik (Class 10)",
  "Higher Secondary (Class 12)",
  "ITI / Diploma",
  "Graduation",
  "Post Graduation",
  "Other",
] as const;

export const INDIAN_STATES = [
  "Andhra Pradesh",
  "Arunachal Pradesh",
  "Assam",
  "Bihar",
  "Chhattisgarh",
  "Delhi",
  "Goa",
  "Gujarat",
  "Haryana",
  "Himachal Pradesh",
  "Jammu and Kashmir",
  "Jharkhand",
  "Karnataka",
  "Kerala",
  "Madhya Pradesh",
  "Maharashtra",
  "Manipur",
  "Meghalaya",
  "Mizoram",
  "Nagaland",
  "Odisha",
  "Puducherry",
  "Punjab",
  "Rajasthan",
  "Sikkim",
  "Tamil Nadu",
  "Telangana",
  "Tripura",
  "Uttar Pradesh",
  "Uttarakhand",
  "West Bengal",
] as const;

export const DEFAULT_STATE = "West Bengal";
export const DEFAULT_COUNTRY = "India";

export function formatDateDmy(value: unknown, empty = "—") {
  if (value == null || value === "") return empty;
  const raw = String(value).trim();
  if (/^\d{1,2}[/-]\d{1,2}[/-]\d{4}$/.test(raw)) {
    const [d, m, y] = raw.split(/[/-]/);
    return `${d.padStart(2, "0")}-${m.padStart(2, "0")}-${y}`;
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw) || /^\d{4}-\d{2}-\d{2}T/.test(raw)) {
    const [y, m, d] = raw.slice(0, 10).split("-");
    return `${d}-${m}-${y}`;
  }
  const d = value instanceof Date ? value : new Date(raw);
  if (Number.isNaN(d.getTime())) return empty;
  return `${String(d.getDate()).padStart(2, "0")}-${String(d.getMonth() + 1).padStart(2, "0")}-${d.getFullYear()}`;
}

/** Auto-inserts dashes while typing: dd-mm-yyyy */
export function maskDmyInput(raw: string) {
  const digits = String(raw || "").replace(/\D/g, "").slice(0, 8);
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return `${digits.slice(0, 2)}-${digits.slice(2)}`;
  return `${digits.slice(0, 2)}-${digits.slice(2, 4)}-${digits.slice(4)}`;
}

export function dmyToIso(value: unknown): string | null {
  const raw = String(value ?? "").trim();
  if (!raw) return null;
  // ISO yyyy-mm-dd (not a typed DMY with dashes of length 10 like 01-02-2026)
  if (/^\d{4}-\d{2}-\d{2}/.test(raw)) return raw.slice(0, 10);
  const match = raw.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (match) {
    return `${match[3]}-${match[2].padStart(2, "0")}-${match[1].padStart(2, "0")}`;
  }
  return null;
}

export function parseDateValue(value: unknown): Date | null {
  const iso = dmyToIso(value);
  if (!iso) return null;
  const d = new Date(`${iso}T00:00:00`);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Ascending chronological compare; missing dates sort last. */
export function compareDatesAsc(a: unknown, b: unknown) {
  const da = parseDateValue(a);
  const db = parseDateValue(b);
  if (!da && !db) return 0;
  if (!da) return 1;
  if (!db) return -1;
  return da.getTime() - db.getTime();
}

export const FILE_DATA_KEYS = [
  "photo",
  "aadhaarFile",
  "panFile",
  "passbookFile",
  "educationFile",
  "otherQualFile",
  "policeFile",
] as const;

export function joinAddressParts(parts: unknown[]) {
  return parts.map((part) => String(part || "").trim()).filter(Boolean).join(", ");
}

export function placeLine(fd: Record<string, any> | null | undefined, prefix: string) {
  const get = (key: string) => String(fd?.[`${prefix}${key}`] || "").trim();
  return joinAddressParts([
    get("District") ? `Dist. ${get("District")}` : "",
    get("State"),
    get("Pin") ? `PIN ${get("Pin")}` : "",
    get("Country"),
  ]);
}

export function indianAddressLine(parts: {
  locality?: string;
  careOf?: string;
  houseNo?: string;
  houseOwner?: string;
  po?: string;
  viaPO?: string;
  ps?: string;
  district?: string;
  state?: string;
  pin?: string;
  country?: string;
}) {
  return joinAddressParts([
    parts.locality,
    parts.careOf ? `C/o ${parts.careOf}` : "",
    parts.houseNo ? `No. ${parts.houseNo}` : "",
    parts.houseOwner ? `H/W ${parts.houseOwner}` : "",
    parts.po ? `P.O. ${parts.po}` : "",
    parts.viaPO ? `Via ${parts.viaPO}` : "",
    parts.ps ? `P.S. ${parts.ps}` : "",
    parts.district ? `Dist. ${parts.district}` : "",
    parts.state,
    parts.pin ? `PIN ${parts.pin}` : "",
    parts.country,
  ]);
}

export function formDataWithoutFiles(form: Record<string, any>) {
  const next = { ...form };
  for (const key of FILE_DATA_KEYS) next[key] = "";
  delete next.filledByAdmin;
  return next;
}

export type FilledByAdmin = {
  userId: string;
  name: string;
  email: string;
  phone: string;
  filledAt: string;
};

export function filledByAdminInfo(person: any): FilledByAdmin | null {
  const raw = person?.formData?.filledByAdmin || person?.filledByAdmin;
  if (!raw || typeof raw !== "object") return null;
  const userId = String(raw.userId || raw.id || "").trim();
  const email = String(raw.email || "").trim();
  const name = String(raw.name || "").trim();
  const phone = String(raw.phone || "").replace(/\D/g, "").slice(-10);
  if (!userId && !email && !name) return null;
  return {
    userId,
    name: name || "Admin",
    email,
    phone,
    filledAt: String(raw.filledAt || ""),
  };
}

export function filledByAdminLine(person: any, fallbackName = "") {
  const info = filledByAdminInfo(person);
  const name = String(info?.name || fallbackName || "").trim();
  return name ? `Form filled up by admin — ${name}` : "Form filled up by admin";
}

export function wantsBankUpload(form: Record<string, any> | null | undefined) {
  return String(form?.uploadBankDetails || "").toUpperCase() === "YES";
}

export function hasPassbookAttachment(person: any) {
  const fd = person?.formData || {};
  if (String(fd.uploadBankDetails || "").toUpperCase() === "NO") return false;
  if (fd.passbookFileName || (typeof fd.passbookFile === "string" && fd.passbookFile.startsWith("data:"))) {
    return true;
  }
  const lists = [person?.documents, person?.applicantDocuments];
  for (const list of lists) {
    if (!Array.isArray(list)) continue;
    if (
      list.some((doc: any) => {
        const type = String(doc?.docType || "").toUpperCase();
        return type === "PASSBOOK" && (doc?.fileName || doc?.fileData);
      })
    ) {
      return true;
    }
  }
  return false;
}

export function applicantPhotoUrl(person: any) {
  const fd = person?.formData || {};
  if (typeof fd.photo === "string" && fd.photo.startsWith("data:image")) return fd.photo;
  const lists = [person?.documents, person?.applicantDocuments];
  for (const list of lists) {
    if (!Array.isArray(list)) continue;
    const photo = list.find((doc: any) => {
      const type = String(doc?.docType || "").toUpperCase();
      const src = doc?.fileData || doc?.fileKey;
      return type === "PHOTO" && typeof src === "string" && src.startsWith("data:image");
    });
    if (photo?.fileData || photo?.fileKey) return photo.fileData || photo.fileKey;
  }
  return "";
}

export type AttachedDocument = {
  docType: string;
  fileName: string;
  src: string;
  downloadName?: string;
};

const DOC_LABELS: Record<string, string> = {
  PHOTO: "Passport photo",
  AADHAAR: "Aadhaar",
  PAN: "PAN card",
  PASSBOOK: "Bank passbook / cheque",
  EDUCATION: "Education certificate",
  OTHER_QUALIFICATION: "Other qualification",
  POLICE_VERIFICATION: "Police verification",
};

export function documentTypeLabel(docType: string) {
  const key = String(docType || "").toUpperCase();
  return DOC_LABELS[key] || key.replace(/_/g, " ").toLowerCase();
}

function usableFileSrc(value: unknown) {
  return typeof value === "string" &&
    (value.startsWith("data:") || value.startsWith("blob:") || value.startsWith("http://") || value.startsWith("https://"))
    ? value
    : "";
}

export function collectAttachedDocuments(person: any): AttachedDocument[] {
  const seen = new Set<string>();
  const out: AttachedDocument[] = [];
  const fd = person?.formData || {};
  const skipPassbook = String(fd.uploadBankDetails || "").toUpperCase() === "NO";

  function add(docType?: string, fileName?: string, src?: unknown) {
    const type = String(docType || "DOCUMENT").toUpperCase();
    if (skipPassbook && type === "PASSBOOK") return;
    const href = usableFileSrc(src);
    if (!href) return;
    const name = String(fileName || documentTypeLabel(type) || "document");
    const key = `${type}|${name}|${href.slice(0, 80)}`;
    if (seen.has(key)) return;
    seen.add(key);
    out.push({ docType: type, fileName: name, src: href });
  }

  const lists = [person?.documents, person?.applicantDocuments];
  for (const list of lists) {
    if (!Array.isArray(list)) continue;
    for (const doc of list) {
      add(doc?.docType, doc?.fileName, doc?.fileData || doc?.fileKey || doc?.src);
    }
  }
  add("PHOTO", fd.photoName || "Passport photo", fd.photo);
  add("AADHAAR", fd.aadhaarFileName || "Aadhaar document", fd.aadhaarFile);
  add("PAN", fd.panFileName || "PAN document", fd.panFile);
  add("PASSBOOK", fd.passbookFileName || "Bank passbook", fd.passbookFile);
  add("EDUCATION", fd.educationFileName || "Education certificate", fd.educationFile);
  add("OTHER_QUALIFICATION", fd.otherQualFileName || "Other qualification certificate", fd.otherQualFile);
  add("POLICE_VERIFICATION", fd.policeFileName || "Police verification document", fd.policeFile);
  return out;
}

export function attachmentBlobUrl(src: string) {
  if (!src) return "";
  if (src.startsWith("blob:") || src.startsWith("http://") || src.startsWith("https://")) return src;
  if (!src.startsWith("data:")) return src;
  const comma = src.indexOf(",");
  if (comma < 0) return src;
  const header = src.slice(0, comma);
  const body = src.slice(comma + 1);
  const mime = header.match(/data:([^;]+)/)?.[1] || "application/octet-stream";
  const binary = atob(body);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return URL.createObjectURL(new Blob([bytes], { type: mime }));
}

export function applicationDisplayId(person: any) {
  const code = String(person?.applicationNo || person?.formData?.applicationNo || "").trim();
  if (!code) return "";
  if (/^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(code) || /^[0-9a-f]{20,}$/i.test(code)) return "";
  return code;
}

export function applicationSerialNo(person: any) {
  const match = applicationDisplayId(person).match(/-(\d+)$/);
  return match ? Number(match[1]) : 0;
}

export function safeDownloadPart(value: unknown, fallback = "file") {
  const safe = String(value || "")
    .normalize("NFKD")
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
  return safe || fallback;
}

export function personFilePrefix(person: any) {
  const id =
    applicationDisplayId(person) ||
    String(person?.employeeCode || person?.formData?.employeeCode || "").trim();
  const name = safeDownloadPart(person?.fullName || person?.formData?.name, "candidate");
  return [id, name].filter(Boolean).join("_");
}

function fileExtensionFromSrc(src: string, fileName?: string) {
  const mime = src.match(/^data:([^;,]+)/i)?.[1]?.toLowerCase() || "";
  if (mime.includes("pdf")) return "pdf";
  if (mime.includes("jpeg") || mime.includes("jpg")) return "jpg";
  if (mime.includes("png")) return "png";
  if (mime.includes("webp")) return "webp";
  if (mime.includes("gif")) return "gif";
  if (src.startsWith("data:image/")) return "jpg";
  const named = String(fileName || "").match(/\.([a-z0-9]{2,5})$/i)?.[1]?.toLowerCase();
  if (named && !["bin", "dat", "tmp"].includes(named)) return named === "jpeg" ? "jpg" : named;
  return "pdf";
}

export function attachedDownloadFileName(
  person: any,
  doc: { docType?: string; fileName?: string; src: string },
  duplicateIndex = 0,
) {
  const prefix = personFilePrefix(person);
  const type = safeDownloadPart(documentTypeLabel(String(doc.docType || "DOCUMENT")), "document");
  const extra = duplicateIndex > 0 ? `-${duplicateIndex + 1}` : "";
  return `${prefix}_${type}${extra}.${fileExtensionFromSrc(doc.src, doc.fileName)}`;
}

export function documentsForDownload(person: any) {
  const used = new Map<string, number>();
  return collectAttachedDocuments(person).map((doc) => {
    const base = attachedDownloadFileName(person, doc);
    const n = used.get(base) || 0;
    used.set(base, n + 1);
    return {
      ...doc,
      downloadName: n === 0 ? base : attachedDownloadFileName(person, doc, n),
    };
  });
}

function sanitizeDownloadName(fileName: string) {
  const cleaned = String(fileName || "document")
    .replace(/[<>:"/\\|?*\u0000-\u001f]+/g, "-")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned || "document";
}

export function downloadAttachedFile(src: string, fileName: string) {
  const href = attachmentBlobUrl(src);
  const link = document.createElement("a");
  link.href = href;
  link.download = sanitizeDownloadName(fileName);
  link.rel = "noopener";
  document.body.appendChild(link);
  link.click();
  link.remove();
  if (href.startsWith("blob:")) {
    window.setTimeout(() => URL.revokeObjectURL(href), 4000);
  }
}

export function openAttachedFile(src: string) {
  const href = attachmentBlobUrl(src);
  window.open(href, "_blank", "noopener,noreferrer");
}
