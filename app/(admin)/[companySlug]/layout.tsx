import React, { cache } from "react";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { redirect } from "next/navigation";
import { Role } from "@prisma/client";
import Sidebar from "@/components/admin/Sidebar";
import BackButton from "@/components/admin/BackButton";
import AdminShell from "@/components/admin/AdminShell";

const getCompanyBySlug = cache(async (slug: string) => {
  return prisma.company.findUnique({
    where: { slug },
    select: {
      id: true,
      slug: true,
      shortName: true,
      legalName: true,
      sequence: { select: { prefix: true } },
    },
  });
});

export default async function AdminLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ companySlug: string }>;
}) {
  const session = await auth();
  if (!session?.user) {
    redirect("/login");
  }

  const { companySlug } = await params;
  const company = await getCompanyBySlug(companySlug);

  if (!company) {
    redirect("/login");
  }

  const user = session.user as any;

  // Company admin has full in-company powers; only Super Admin may open another company.
  if (user.role !== Role.SUPER_ADMIN && user.companyId !== company.id) {
    const own = user.companySlug
      ? { slug: user.companySlug }
      : await prisma.company.findUnique({ where: { id: user.companyId }, select: { slug: true } });
    redirect(own?.slug ? `/${own.slug}/dashboard` : "/login");
  }

  return (
    <AdminShell>
      {/* Single fixed shell: only <main> scrolls — no nested page/table scrollbars */}
      <div className="fixed inset-0 z-0 flex flex-col md:flex-row bg-[#f8fafc] text-slate-800 print:static print:block print:h-auto print:min-h-0 print:overflow-visible">
        <Sidebar
          company={{
            id: company.id,
            shortName: company.shortName,
            legalName: company.legalName,
            slug: company.slug,
            prefix: company.sequence?.prefix || company.slug.toUpperCase(),
          }}
          user={{
            name: user.name,
            email: user.email,
            role: user.role,
          }}
        />

        <main className="relative z-20 flex-1 min-w-0 min-h-0 overflow-y-auto p-3 sm:p-6 md:p-8 print:overflow-visible print:p-0">
          <BackButton companySlug={company.slug} />
          {children}
        </main>
      </div>
    </AdminShell>
  );
}
