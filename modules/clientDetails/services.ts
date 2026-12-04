import { prisma } from "@/lib/db";

function mapRow(row: any) {
  return {
    id: row.id,
    companyId: row.companyId,
    departmentName: row.departmentName || "",
    officerName: row.officerName || "",
    designation: row.designation || "",
    contactOfficial: row.contactOfficial || "",
    contactPersonal: row.contactPersonal || "",
    whatsappNumber: row.whatsappNumber || "",
    emailOfficial: row.emailOfficial || "",
    emailPersonal: row.emailPersonal || "",
    websiteLink: row.websiteLink || "",
    officeAddress: row.officeAddress || "",
    location: row.location || "",
    remarks: row.remarks || "",
    sortOrder: row.sortOrder || 0,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function normText(value: unknown) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
}

function digits(value: unknown) {
  return String(value || "").replace(/\D/g, "").slice(-10);
}

/** Client display name for A–Z order: officer, else department. */
function clientSortName(row: { officerName?: string; departmentName?: string }) {
  return String(row.officerName || row.departmentName || "").trim();
}

function filledScore(row: Record<string, unknown>) {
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
  ];
  return keys.reduce((n, k) => n + (String(row[k] || "").trim() ? 1 : 0), 0);
}

function pickRicher(a: any, b: any) {
  const scoreA = filledScore(a);
  const scoreB = filledScore(b);
  if (scoreB > scoreA) return { keep: b, drop: a };
  if (scoreA > scoreB) return { keep: a, drop: b };
  const timeA = new Date(a.updatedAt || a.createdAt || 0).getTime();
  const timeB = new Date(b.updatedAt || b.createdAt || 0).getTime();
  return timeB >= timeA ? { keep: b, drop: a } : { keep: a, drop: b };
}

function mergeInto(keep: any, drop: any) {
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
      merged[key] = drop[key];
    }
  }
  return merged;
}

/** Same person: matching name + matching mobile (or both with no mobile and same department). */
function duplicateKey(row: {
  officerName?: string;
  departmentName?: string;
  contactOfficial?: string;
  contactPersonal?: string;
  whatsappNumber?: string;
}) {
  const name = normText(row.officerName) || normText(row.departmentName);
  const dept = normText(row.departmentName);
  const mobile =
    digits(row.contactPersonal) || digits(row.contactOfficial) || digits(row.whatsappNumber);
  if (!name) return "";
  if (mobile) return `n:${name}|m:${mobile}`;
  return `n:${name}|d:${dept}|m:`;
}

function sortClientRows<T extends { officerName?: string; departmentName?: string }>(rows: T[]) {
  return rows.slice().sort((a, b) => {
    const nameCmp = clientSortName(a).localeCompare(clientSortName(b), "en", {
      sensitivity: "base",
      numeric: true,
    });
    if (nameCmp !== 0) return nameCmp;
    const deptCmp = String(a.departmentName || "").localeCompare(String(b.departmentName || ""), "en", {
      sensitivity: "base",
    });
    if (deptCmp !== 0) return deptCmp;
    return String(a.officerName || "").localeCompare(String(b.officerName || ""), "en", {
      sensitivity: "base",
    });
  });
}

/**
 * Drop duplicate client rows (soft-delete), keep richer record, A–Z by client name,
 * continuous sortOrder 1..n for Sl. No. display.
 */
async function normalizeClientDetails(companyId: string, rows: any[]) {
  const byKey = new Map<string, any>();
  const dropIds: string[] = [];
  const mergeUpdates: { id: string; data: Record<string, string> }[] = [];

  for (const row of rows) {
    const key = duplicateKey(row);
    if (!key) {
      byKey.set(`id:${row.id}`, row);
      continue;
    }
    const existing = byKey.get(key);
    if (!existing) {
      byKey.set(key, row);
      continue;
    }
    const { keep, drop } = pickRicher(existing, row);
    const merged = mergeInto(keep, drop);
    byKey.set(key, merged);
    dropIds.push(drop.id);
    const fieldsChanged = [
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
    ].some((k) => String(merged[k] || "") !== String(keep[k] || ""));
    if (fieldsChanged) {
      mergeUpdates.push({
        id: keep.id,
        data: {
          departmentName: merged.departmentName || "",
          officerName: merged.officerName || "",
          designation: merged.designation || "",
          contactOfficial: merged.contactOfficial || "",
          contactPersonal: merged.contactPersonal || "",
          whatsappNumber: merged.whatsappNumber || "",
          emailOfficial: merged.emailOfficial || "",
          emailPersonal: merged.emailPersonal || "",
          websiteLink: merged.websiteLink || "",
          officeAddress: merged.officeAddress || "",
          location: merged.location || "",
          remarks: merged.remarks || "",
        },
      });
    }
  }

  const unique = sortClientRows([...byKey.values()]);

  const ops: Promise<unknown>[] = [];
  if (dropIds.length) {
    ops.push(
      prisma.clientDetail.updateMany({
        where: { companyId, id: { in: dropIds }, deletedAt: null },
        data: { deletedAt: new Date() },
      }),
    );
  }
  for (const u of mergeUpdates) {
    if (dropIds.includes(u.id)) continue;
    ops.push(prisma.clientDetail.update({ where: { id: u.id }, data: u.data }));
  }
  unique.forEach((row, i) => {
    const nextOrder = i + 1;
    if (Number(row.sortOrder || 0) !== nextOrder) {
      ops.push(prisma.clientDetail.update({ where: { id: row.id }, data: { sortOrder: nextOrder } }));
      row.sortOrder = nextOrder;
    }
  });
  if (ops.length) await Promise.all(ops);

  return unique.map(mapRow);
}

export async function listClientDetails(companyId: string) {
  const rows = await prisma.clientDetail.findMany({
    where: { companyId, deletedAt: null },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
  });
  return normalizeClientDetails(companyId, rows);
}

export async function saveClientDetail(
  companyId: string,
  input: {
    id?: string;
    departmentName?: string;
    officerName?: string;
    designation?: string;
    contactOfficial?: string;
    contactPersonal?: string;
    whatsappNumber?: string;
    emailOfficial?: string;
    emailPersonal?: string;
    websiteLink?: string;
    officeAddress?: string;
    location?: string;
    remarks?: string;
    sortOrder?: number;
  },
) {
  const data = {
    departmentName: String(input.departmentName || "").trim(),
    officerName: String(input.officerName || "").trim(),
    designation: String(input.designation || "").trim(),
    contactOfficial: String(input.contactOfficial || "").trim(),
    contactPersonal: String(input.contactPersonal || "").trim(),
    whatsappNumber: String(input.whatsappNumber || "").replace(/\D/g, "").slice(-10),
    emailOfficial: String(input.emailOfficial || "").trim().toLowerCase(),
    emailPersonal: String(input.emailPersonal || "").trim().toLowerCase(),
    websiteLink: String(input.websiteLink || "").trim(),
    officeAddress: String(input.officeAddress || "").trim(),
    location: String(input.location || "").trim(),
    remarks: String(input.remarks || "").trim(),
    sortOrder: Number(input.sortOrder || 0),
  };

  if (!data.departmentName && !data.officerName) {
    throw new Error("Please enter Department Name or Officer Name.");
  }

  const incomingKey = duplicateKey(data);
  if (incomingKey) {
    const others = await prisma.clientDetail.findMany({
      where: {
        companyId,
        deletedAt: null,
        ...(input.id ? { id: { not: input.id } } : {}),
      },
    });
    const clash = others.find((row) => duplicateKey(row) === incomingKey);
    if (clash) {
      throw new Error("A client with the same name and mobile number already exists.");
    }
  }

  if (input.id) {
    const existing = await prisma.clientDetail.findFirst({
      where: { id: input.id, companyId, deletedAt: null },
    });
    if (!existing) throw new Error("Client detail not found.");
    const row = await prisma.clientDetail.update({
      where: { id: input.id },
      data,
    });
    return mapRow(row);
  }

  const count = await prisma.clientDetail.count({
    where: { companyId, deletedAt: null },
  });
  const row = await prisma.clientDetail.create({
    data: {
      companyId,
      ...data,
      sortOrder: data.sortOrder || count + 1,
    },
  });
  return mapRow(row);
}

export async function deleteClientDetail(companyId: string, id: string) {
  const existing = await prisma.clientDetail.findFirst({
    where: { id, companyId, deletedAt: null },
  });
  if (!existing) throw new Error("Client detail not found.");
  await prisma.clientDetail.update({
    where: { id },
    data: { deletedAt: new Date() },
  });
  return { success: true };
}
