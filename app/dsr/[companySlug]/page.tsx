import EmployeeDsrForm from "@/components/dsr/EmployeeDsrForm";

export default async function EmployeeDsrPage({
  params,
}: {
  params: Promise<{ companySlug: string }>;
}) {
  const { companySlug } = await params;
  return (
    <main className="min-h-screen bg-slate-50 px-4 py-8">
      <div className="max-w-2xl mx-auto space-y-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Daily status report</h1>
          <p className="text-sm text-slate-500">Fill your employee ID and mobile, then write today’s tasks.</p>
        </div>
        <EmployeeDsrForm companySlug={companySlug} />
      </div>
    </main>
  );
}
