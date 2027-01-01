import { prisma } from "@/lib/db";
import { isManpowerRole, isOfficeEmployeeRole, isSecurityGuardRole, isWorkerRole } from "@/lib/gem";

const GUARD_CATEGORIES = [
  { code: "CIVILIAN", name: "Civilian" },
  { code: "BSF_EX", name: "Ex-serviceman" },
  { code: "LADY", name: "Lady Guard" },
  { code: "GUNMAN", name: "Gunman" },
  { code: "OTHERS", name: "Others" },
] as const;

function sortGuardCategories<T extends { code?: string; name?: string }>(categories: T[]) {
  const order = new Map(GUARD_CATEGORIES.map((item, index) => [item.code, index]));
  return [...categories].sort((a, b) => {
    const left = order.get(String(a.code || "").toUpperCase()) ?? 99;
    const right = order.get(String(b.code || "").toUpperCase()) ?? 99;
    if (left !== right) return left - right;
    return String(a.name || "").localeCompare(String(b.name || ""));
  });
}

async function ensureRoleWithOthers(
  companyId: string,
  code: string,
  name: string,
) {
  const role = await prisma.jobRole.upsert({
    where: { companyId_code: { companyId, code } },
    update: { name, active: true },
    create: { companyId, name, code, active: true },
  });

  await prisma.roleCategory.upsert({
    where: { jobRoleId_code: { jobRoleId: role.id, code: "OTHERS" } },
    update: { name: "Others", active: true },
    create: {
      companyId,
      jobRoleId: role.id,
      name: "Others",
      code: "OTHERS",
      active: true,
    },
  });

  return role;
}

export async function ensureApplyRoles(companyId: string) {
  const guard = await prisma.jobRole.upsert({
    where: { companyId_code: { companyId, code: "SEC-GUARD" } },
    update: { name: "Security Guard", active: true },
    create: { companyId, name: "Security Guard", code: "SEC-GUARD", active: true },
  });

  for (const cat of GUARD_CATEGORIES) {
    await prisma.roleCategory.upsert({
      where: { jobRoleId_code: { jobRoleId: guard.id, code: cat.code } },
      update: { name: cat.name, active: true },
      create: {
        companyId,
        jobRoleId: guard.id,
        name: cat.name,
        code: cat.code,
        active: true,
      },
    });
  }

  await ensureRoleWithOthers(companyId, "MANPOWER", "Manpower");
  await ensureRoleWithOthers(companyId, "WORKER", "Worker");
  await ensureRoleWithOthers(companyId, "OFFICE_EMPLOYEE", "Office Employee");

  await prisma.jobRole.updateMany({
    where: { companyId, code: { in: ["SWEEPER", "HOUSEKEEPER"] } },
    data: { active: false },
  });
}

export function applyRolesForForm<
  T extends { code?: string; name?: string; categories?: Array<{ code?: string; name?: string }> },
>(roles: T[]) {
  const visible = roles.filter(
    (role) =>
      isSecurityGuardRole(role) ||
      isManpowerRole(role) ||
      isWorkerRole(role) ||
      isOfficeEmployeeRole(role),
  );
  const rank = (role: T) => {
    if (isSecurityGuardRole(role)) return 0;
    if (isManpowerRole(role)) return 1;
    if (isWorkerRole(role)) return 2;
    if (isOfficeEmployeeRole(role)) return 3;
    return 9;
  };
  return visible
    .sort((a, b) => rank(a) - rank(b))
    .map((role) =>
      isSecurityGuardRole(role) ? { ...role, categories: sortGuardCategories(role.categories || []) } : role,
    );
}
