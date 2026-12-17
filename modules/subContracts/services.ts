import { prisma } from "@/lib/db";

function mapRow(row: any) {
  return {
    id: row.id,
    companyId: row.companyId,
    name: row.name || "",
    contactName: row.contactName || "",
    mobile: row.mobile || "",
    email: row.email || "",
    gstin: row.gstin || "",
    address: row.address || "",
    remarks: row.remarks || "",
    active: row.active !== false,
    sortOrder: row.sortOrder || 0,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export async function listSubContracts(companyId: string, opts?: { activeOnly?: boolean }) {
  const rows = await prisma.subContract.findMany({
    where: {
      companyId,
      deletedAt: null,
      ...(opts?.activeOnly ? { active: true } : {}),
    },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
  });
  return rows.map(mapRow);
}

export async function saveSubContract(
  companyId: string,
  input: {
    id?: string;
    name?: string;
    contactName?: string;
    mobile?: string;
    email?: string;
    gstin?: string;
    address?: string;
    remarks?: string;
    active?: boolean;
    sortOrder?: number;
  },
) {
  const data = {
    name: String(input.name || "").trim(),
    contactName: String(input.contactName || "").trim(),
    mobile: String(input.mobile || "").replace(/\D/g, "").slice(-10),
    email: String(input.email || "").trim().toLowerCase(),
    gstin: String(input.gstin || "").trim().toUpperCase(),
    address: String(input.address || "").trim(),
    remarks: String(input.remarks || "").trim(),
    active: input.active !== false,
    sortOrder: Number(input.sortOrder || 0),
  };

  if (!data.name) {
    throw new Error("Please enter the party name.");
  }
  if (!data.mobile || data.mobile.length !== 10) {
    throw new Error("Please enter a valid 10-digit contact number.");
  }

  if (input.id) {
    const existing = await prisma.subContract.findFirst({
      where: { id: input.id, companyId, deletedAt: null },
    });
    if (!existing) throw new Error("Sub-contract not found.");
    const row = await prisma.subContract.update({
      where: { id: input.id },
      data,
    });
    return mapRow(row);
  }

  const count = await prisma.subContract.count({
    where: { companyId, deletedAt: null },
  });
  const row = await prisma.subContract.create({
    data: {
      companyId,
      ...data,
      sortOrder: data.sortOrder || count + 1,
    },
  });
  return mapRow(row);
}

export async function deleteSubContract(companyId: string, id: string) {
  const existing = await prisma.subContract.findFirst({
    where: { id, companyId, deletedAt: null },
  });
  if (!existing) throw new Error("Sub-contract not found.");
  await prisma.subContract.update({
    where: { id },
    data: { deletedAt: new Date(), active: false },
  });
  return { success: true };
}
