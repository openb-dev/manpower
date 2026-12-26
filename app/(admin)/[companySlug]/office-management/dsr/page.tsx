"use client";

import React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import OfficeAdminHeader from "@/components/admin/OfficeAdminHeader";
import EmployeeDsrForm from "@/components/dsr/EmployeeDsrForm";

export default function DsrPage() {
  const params = useParams();
  const companySlug = params?.companySlug as string;

  return (
    <div className="space-y-6">
      <OfficeAdminHeader companySlug={companySlug} activeTab="dsr" />
      <div>
        <h1 className="text-2xl font-bold text-slate-900">DSR</h1>
        <p className="text-sm text-slate-500">
          Each employee fills this form from{" "}
          <Link href={`/dsr/${companySlug}`} className="font-semibold text-blue-700 hover:underline">
            /dsr/{companySlug}
          </Link>
          .
        </p>
      </div>
      <EmployeeDsrForm companySlug={companySlug} />
    </div>
  );
}
