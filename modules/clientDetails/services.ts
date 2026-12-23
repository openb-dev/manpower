import { prisma } from "@/lib/db";
import {
  dedupeClientDetails,
  isDuplicatePair,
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

type OfficerInput = {
  id?: string;
  officerName?: string;
  designation?: string;
  contactOfficial?: string;
  contactPersonal?: string;
  whatsappNumber?: string;
  emailOfficial?: string;
  emailPersonal?: string;
  remarks?: string;
};

/** Saves one department: all of its site locations and the officers at each. */
export async function saveClientDepartment(
  companyId: string,
  input: {
    ids?: string[];
    departmentName?: string;
    sites?: { location?: string; officeAddress?: string; websiteLink?: string; officers?: OfficerInput[] }[];
  },
) {
  const text = (value: unknown) => String(value || "").trim();
  const departmentName = text(input.departmentName);
  const sites = Array.isArray(input.sites) ? input.sites : [];
  if (!sites.length || sites.some((site) => !site.officers?.length)) {
    throw new Error("Please add at least one officer for each location.");
  }
  if (sites.length > 1 && sites.some((site) => !text(site.location))) {
    throw new Error("Please enter a name for each site location.");
  }

  const rows = sites.flatMap((site) =>
    (site.officers || []).map((officer) => ({
      id: text(officer.id),
      data: {
        departmentName,
        location: text(site.location),
        officeAddress: text(site.officeAddress),
        websiteLink: text(site.websiteLink),
        officerName: text(officer.officerName),
        designation: text(officer.designation),
        contactOfficial: text(officer.contactOfficial),
        contactPersonal: text(officer.contactPersonal),
        whatsappNumber: text(officer.whatsappNumber).replace(/\D/g, "").slice(-10),
        emailOfficial: text(officer.emailOfficial).toLowerCase(),
        emailPersonal: text(officer.emailPersonal).toLowerCase(),
        remarks: text(officer.remarks),
      },
    })),
  );

  if (!departmentName && (rows.length > 1 || !rows[0].data.officerName)) {
    throw new Error("Please enter the Department Name.");
  }
  // Older entries may have no officer name, so it is only required for newly added officers.
  if (rows.length > 1 && rows.some((row) => !row.id && !row.data.officerName)) {
    throw new Error("Please enter a name for each officer.");
  }

  const editing = new Set((input.ids || []).map(String));
  const existing = await prisma.clientDetail.findMany({ where: { companyId, deletedAt: null } });
  const known = new Set(existing.map((row) => row.id));
  if (Array.from(editing).some((id) => !known.has(id)) || rows.some((row) => row.id && !editing.has(row.id))) {
    throw new Error("This entry has changed. Please close it and open it again.");
  }

  const others: ClientDetailLike[] = existing.filter((row) => !editing.has(row.id));
  for (const row of rows) {
    if (others.some((other) => isDuplicatePair(other, row.data))) {
      throw new Error(
        `${row.data.officerName || row.data.departmentName} is already listed under this department and location.`,
      );
    }
    others.push(row.data);
  }

  const kept = new Set(rows.map((row) => row.id).filter(Boolean));
  const removed = Array.from(editing).filter((id) => !kept.has(id));
  await prisma.$transaction([
    ...rows.map((row, i) =>
      row.id
        ? prisma.clientDetail.update({ where: { id: row.id }, data: row.data })
        : prisma.clientDetail.create({ data: { companyId, ...row.data, sortOrder: existing.length + i + 1 } }),
    ),
    prisma.clientDetail.updateMany({
      where: { companyId, id: { in: removed } },
      data: { deletedAt: new Date() },
    }),
  ]);
  return { success: true };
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
