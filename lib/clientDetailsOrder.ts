/** Pure sort / dedupe for Clients Details (UI + Excel). */

export type ClientDetailLike = {
  id?: string;
  departmentName?: string | null;
  officerName?: string | null;
  designation?: string | null;
  contactOfficial?: string | null;
  contactPersonal?: string | null;
  whatsappNumber?: string | null;
  emailOfficial?: string | null;
  emailPersonal?: string | null;
  websiteLink?: string | null;
  officeAddress?: string | null;
  location?: string | null;
  remarks?: string | null;
  sortOrder?: number | null;
  createdAt?: unknown;
  updatedAt?: unknown;
  [key: string]: unknown;
};

function normText(value: unknown) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
}

function digits(value: unknown) {
  return String(value || "").replace(/\D/g, "").slice(-10);
}

function mobilesOf(row: ClientDetailLike) {
  return new Set(
    [row.contactPersonal, row.contactOfficial, row.whatsappNumber]
      .map(digits)
      .filter((m) => m.length >= 8),
  );
}

/** Primary client label for A–Z: department, else officer. */
export function clientDisplayName(row: ClientDetailLike) {
  return String(row.departmentName || row.officerName || "").trim();
}

function filledScore(row: ClientDetailLike) {
  const keys = [
    "departmentName",
    "officerName",
    "designation",
    "contactOfficial",
    "contactPersonal",
    "whatsappNumber",
    "emailOfficial",
    "emailPersonal",
    "websiteLink",
    "officeAddress",
    "location",
    "remarks",
  ] as const;
  return keys.reduce((n, k) => n + (String(row[k] || "").trim() ? 1 : 0), 0);
}

function pickRicher<T extends ClientDetailLike>(a: T, b: T) {
  const scoreA = filledScore(a);
  const scoreB = filledScore(b);
  if (scoreB > scoreA) return { keep: b, drop: a };
  if (scoreA > scoreB) return { keep: a, drop: b };
  const timeA = new Date(String(a.updatedAt || a.createdAt || 0)).getTime();
  const timeB = new Date(String(b.updatedAt || b.createdAt || 0)).getTime();
  return timeB >= timeA ? { keep: b, drop: a } : { keep: a, drop: b };
}

function mergeInto<T extends ClientDetailLike>(keep: T, drop: T): T {
  const fields = [
    "departmentName",
    "officerName",
    "designation",
    "contactOfficial",
    "contactPersonal",
    "whatsappNumber",
    "emailOfficial",
    "emailPersonal",
    "websiteLink",
    "officeAddress",
    "location",
    "remarks",
  ] as const;
  const merged = { ...keep };
  for (const key of fields) {
    if (!String(merged[key] || "").trim() && String(drop[key] || "").trim()) {
      (merged as any)[key] = drop[key];
    }
  }
  return merged;
}

function sameClientName(a: ClientDetailLike, b: ClientDetailLike) {
  const officerA = normText(a.officerName);
  const officerB = normText(b.officerName);
  if (officerA && officerB && officerA === officerB) return true;
  const deptA = normText(a.departmentName);
  const deptB = normText(b.departmentName);
  if (!officerA && !officerB && deptA && deptB && deptA === deptB) return true;
  const nameA = officerA || deptA;
  const nameB = officerB || deptB;
  return Boolean(nameA && nameB && nameA === nameB);
}

function clientSiteKey(row: ClientDetailLike) {
  return `${normText(row.departmentName)}|${normText(row.location)}`;
}

function groupBy<T>(rows: T[], keyOf: (row: T, index: number) => string): T[][] {
  const groups = new Map<string, T[]>();
  rows.forEach((row, i) => {
    const key = keyOf(row, i);
    const group = groups.get(key);
    if (group) group.push(row);
    else groups.set(key, [row]);
  });
  return Array.from(groups.values());
}

export const CLIENT_LOCATION_FIELDS = ["location", "officeAddress", "websiteLink"] as const;
export const CLIENT_OFFICER_FIELDS = [
  "officerName",
  "designation",
  "contactOfficial",
  "contactPersonal",
  "whatsappNumber",
  "emailOfficial",
  "emailPersonal",
  "remarks",
] as const;

export type ClientLocation = Record<(typeof CLIENT_LOCATION_FIELDS)[number], string>;
export type ClientOfficer = Record<(typeof CLIENT_OFFICER_FIELDS)[number], string>;
export type ClientDepartment = {
  departmentName: string;
  ids: string[];
  locations: ClientLocation[];
  officers: (ClientOfficer & { rowIds: string[] })[];
};

const filled = (row: ClientDetailLike, keys: readonly string[]) => keys.some((key) => String(row[key] || "").trim());
export const hasClientLocation = (row: ClientDetailLike) => filled(row, CLIENT_LOCATION_FIELDS);
export const hasClientOfficer = (row: ClientDetailLike) => filled(row, CLIENT_OFFICER_FIELDS);

/** Lists each entry once. Entries with the same name but a differing value stay separate, so nothing is hidden. */
function mergeEntries<K extends string>(rows: ClientDetailLike[], keys: readonly K[]) {
  const entries: { values: Record<K, string>; rowIds: string[] }[] = [];
  for (const row of rows) {
    const values = Object.fromEntries(keys.map((key) => [key, String(row[key] || "").trim()])) as Record<K, string>;
    const match = entries.find(
      (entry) =>
        normText(entry.values[keys[0]]) === normText(values[keys[0]]) &&
        keys.every((key) => !entry.values[key] || !values[key] || normText(entry.values[key]) === normText(values[key])),
    );
    if (match) {
      for (const key of keys) match.values[key] ||= values[key];
      match.rowIds.push(String(row.id || ""));
    } else {
      entries.push({ values, rowIds: [String(row.id || "")] });
    }
  }
  return entries.sort((a, b) => a.values[keys[0]].localeCompare(b.values[keys[0]], "en", { sensitivity: "base", numeric: true }));
}

/**
 * One entry per department, holding its site locations and its officers as two independent lists.
 * Rows without a department stay on their own.
 */
export function buildClientDepartments(rows: ClientDetailLike[]): ClientDepartment[] {
  const departments = new Map<string, ClientDetailLike[]>();
  rows.forEach((row, i) => {
    const key = normText(row.departmentName) || `single-${row.id || i}`;
    departments.set(key, [...(departments.get(key) || []), row]);
  });
  return Array.from(departments.values()).map((group) => ({
    departmentName: String(group[0].departmentName || "").trim(),
    ids: group.map((row) => String(row.id || "")),
    locations: mergeEntries(group.filter(hasClientLocation), CLIENT_LOCATION_FIELDS).map((entry) => entry.values),
    officers: mergeEntries(group.filter(hasClientOfficer), CLIENT_OFFICER_FIELDS).map((entry) => ({
      ...entry.values,
      rowIds: entry.rowIds,
    })),
  }));
}

/** The same officer may appear under another department or site, so those are not duplicates. */
export function isDuplicatePair(a: ClientDetailLike, b: ClientDetailLike) {
  if (clientSiteKey(a) !== clientSiteKey(b)) return false;
  if (hasClientOfficer(a) !== hasClientOfficer(b)) return false;
  // Location entries are duplicates only when everything matches, so no address is lost.
  if (!hasClientOfficer(a)) {
    return normText(a.officeAddress) === normText(b.officeAddress) && normText(a.websiteLink) === normText(b.websiteLink);
  }
  if (!sameClientName(a, b)) return false;
  const mA = mobilesOf(a);
  const mB = mobilesOf(b);
  if (mA.size === 0 && mB.size === 0) return true;
  for (const m of mA) {
    if (mB.has(m)) return true;
  }
  return false;
}

export function sortClientDetailsAz<T extends ClientDetailLike>(rows: T[]): T[] {
  return rows.slice().sort((a, b) => {
    const deptCmp = String(a.departmentName || "").localeCompare(String(b.departmentName || ""), "en", {
      sensitivity: "base",
      numeric: true,
    });
    if (deptCmp) return deptCmp;
    const locationCmp = String(a.location || "").localeCompare(String(b.location || ""), "en", {
      sensitivity: "base",
      numeric: true,
    });
    if (locationCmp) return locationCmp;
    const officerCmp = String(a.officerName || "").localeCompare(String(b.officerName || ""), "en", {
      sensitivity: "base",
      numeric: true,
    });
    if (officerCmp) return officerCmp;
    return clientDisplayName(a).localeCompare(clientDisplayName(b), "en", { sensitivity: "base" });
  });
}

/**
 * Remove duplicates within one department + site: same name with an overlapping mobile, or same name with no mobiles.
 * Keeps the richer row and merges missing fields into it.
 */
export function dedupeClientDetails<T extends ClientDetailLike>(rows: T[]): {
  unique: T[];
  dropped: T[];
} {
  const unique: T[] = [];
  const dropped: T[] = [];

  for (const row of rows) {
    const idx = unique.findIndex((u) => isDuplicatePair(u, row));
    if (idx < 0) {
      unique.push(row);
      continue;
    }
    const { keep, drop } = pickRicher(unique[idx], row);
    unique[idx] = mergeInto(keep, drop);
    dropped.push(drop);
  }

  return { unique: sortClientDetailsAz(unique), dropped };
}

/** Display / Excel: dedupe + A–Z, continuous Sl. No. via index. */
export function prepareClientDetailsRows<T extends ClientDetailLike>(rows: T[]): T[] {
  return dedupeClientDetails(rows).unique;
}
