import { prisma } from "@/lib/db";
import {
  CLIENT_LOCATION_FIELDS,
  CLIENT_OFFICER_FIELDS,
  dedupeClientDetails,
  hasClientLocation,
  hasClientOfficer,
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

const text = (value: unknown) => String(value || "").trim();

function pickText<K extends string>(source: unknown, keys: readonly K[]) {
  const input = (source || {}) as Record<string, unknown>;
  return Object.fromEntries(keys.map((key) => [key, text(input[key])])) as Record<K, string>;
}

/** Saves one department: its site locations and its officers, which are independent of each other. */
export async function saveClientDepartment(
  companyId: string,
  input: { ids?: string[]; departmentName?: string; locations?: unknown[]; officers?: unknown[] },
) {
  const departmentName = text(input.departmentName);
  const locations = (Array.isArray(input.locations) ? input.locations : [])
    .map((entry) => pickText(entry, CLIENT_LOCATION_FIELDS))
    .filter(hasClientLocation);
  const officers = (Array.isArray(input.officers) ? input.officers : [])
    .map((entry) => pickText(entry, CLIENT_OFFICER_FIELDS))
    .filter(hasClientOfficer)
    .map((officer) => ({
      ...officer,
      whatsappNumber: officer.whatsappNumber.replace(/\D/g, "").slice(-10),
      emailOfficial: officer.emailOfficial.toLowerCase(),
      emailPersonal: officer.emailPersonal.toLowerCase(),
    }));
  if (!locations.length && !officers.length) throw new Error("Please add at least one location or officer.");

  const noLocation = pickText({}, CLIENT_LOCATION_FIELDS);
  const noOfficer = pickText({}, CLIENT_OFFICER_FIELDS);
  let rows;
  if (departmentName) {
    rows = [
      ...officers.map((officer) => ({ departmentName, ...noLocation, ...officer })),
      ...locations.map((location) => ({ departmentName, ...noOfficer, ...location })),
    ];
  } else {
    // Without a department the officer and location stay in one row, or they would come apart.
    if (locations.length > 1 || officers.length > 1 || !officers[0]?.officerName) {
      throw new Error("Please enter the Department Name.");
    }
    rows = [{ departmentName, ...noLocation, ...locations[0], ...noOfficer, ...officers[0] }];
  }

  const ids = Array.from(new Set((input.ids || []).map(String)));
  const existing = await prisma.clientDetail.findMany({ where: { companyId, deletedAt: null } });
  const known = new Set(existing.map((row) => row.id));
  if (ids.some((id) => !known.has(id))) {
    throw new Error("This entry has changed. Please close it and open it again.");
  }

  const others: ClientDetailLike[] = existing.filter((row) => !ids.includes(row.id));
  for (const row of rows) {
    if (others.some((other) => isDuplicatePair(other, row))) {
      const name = row.officerName || row.location || row.departmentName;
      throw new Error(`${name} is already listed under this department.`);
    }
    others.push(row);
  }

  // Reuse this department's rows, add any extra ones and remove those left over.
  await prisma.$transaction([
    ...rows.map((data, i) =>
      ids[i]
        ? prisma.clientDetail.update({ where: { id: ids[i] }, data })
        : prisma.clientDetail.create({ data: { companyId, ...data, sortOrder: existing.length + i + 1 } }),
    ),
    prisma.clientDetail.updateMany({
      where: { companyId, id: { in: ids.slice(rows.length) } },
      data: { deletedAt: new Date() },
    }),
  ]);
  return { success: true };
}

/** Removes an officer. A row that also records a location keeps the location. */
export async function removeClientOfficer(companyId: string, ids: string[]) {
  const rows = await prisma.clientDetail.findMany({
    where: { companyId, id: { in: (Array.isArray(ids) ? ids : []).map(String) }, deletedAt: null },
  });
  if (!rows.length) throw new Error("Officer not found.");
  const noOfficer = pickText({}, CLIENT_OFFICER_FIELDS);
  await prisma.$transaction(
    rows.map((row) =>
      prisma.clientDetail.update({
        where: { id: row.id },
        data: hasClientLocation(row) ? noOfficer : { deletedAt: new Date() },
      }),
    ),
  );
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
