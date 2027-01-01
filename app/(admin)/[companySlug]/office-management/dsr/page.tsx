"use client";

import React from "react";
import { useParams } from "next/navigation";
import EmployeeDsrForm from "@/components/dsr/EmployeeDsrForm";

export default function DsrPage() {
  const params = useParams();
  const companySlug = params?.companySlug as string;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">DSR (Daily Service Record)</h1>
        <p className="text-sm text-slate-500">
          Your employee details are captured automatically from your login. Fill in your task name, time taken, and
          description below.
        </p>
      </div>
      <EmployeeDsrForm companySlug={companySlug} />
    </div>
  );
}
