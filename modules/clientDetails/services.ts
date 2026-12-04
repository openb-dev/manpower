import { prisma } from "@/lib/db";
import {
  dedupeClientDetails,
  prepareClientDetailsRows,
  type ClientDetailLike,
} from "@/lib/clientDetailsOrder";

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

function duplicateKey(row: ClientDetailLike) {
  const officer = String(row.officerName || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
  const dept = String(row.departmentName || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
  const name = officer || dept;
  const mobile = [row.contactPersonal, row.contactOfficial, row.whatsappNumber]
    .map((v) => String(v || "").replace(/\D/g, "").slice(-10))
    .find((m) => m.length >= 8);
  if (!name) return "";
  if (mobile) return `n:${name}|m:${mobile}`;
  return `n:${name}|d:${dept}|m:`;
}

async function normalizeClientDetails(companyId: string, rows: any[]) {
  const { unique, dropped } = dedupeClientDetails(rows);
  const ordered = prepareClientDetailsRows(unique);

  const ops: Promise<unknown>[] = [];
  const dropIds = dropped.map((r) => r.id).filter(Boolean) as string[];
  if (dropIds.length) {
    ops.push(
      prisma.clientDetail.updateMany({
        where: { companyId, id: { in: dropIds }, deletedAt: null },
        data: { deletedAt: new Date() },
      }),
    );
  }

  for (const row of ordered) {
    const keep = rows.find((r) => r.id === row.id);
    if (!keep) continue;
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
    ].some((k) => String((row as any)[k] || "") !== String(keep[k] || ""));
    if (fieldsChanged) {
      ops.push(
        prisma.clientDetail.update({
          where: { id: row.id },
          data: {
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
          },
        }),
      );
    }
  }

  ordered.forEach((row, i) => {
    const nextOrder = i + 1;
    if (Number(row.sortOrder || 0) !== nextOrder) {
      ops.push(prisma.clientDetail.update({ where: { id: row.id }, data: { sortOrder: nextOrder } }));
      row.sortOrder = nextOrder;
    }
  });

  if (ops.length) await Promise.all(ops);
  return ordered.map(mapRow);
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
