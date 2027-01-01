"use client";

import React, { useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, Plus, Trash2, UserCheck } from "lucide-react";
import {
  loadCompanyDsrList,
  loadCurrentEmployeeDsr,
  saveCurrentEmployeeDsr,
} from "@/app/dsr/actions";
import {
  CONTROL,
  DownloadButtons,
  OfficeState,
  OfficeTable,
  PRIMARY,
} from "@/components/office/OfficeParts";
import { useOfficeData } from "@/components/office/useOfficeData";
import { formatDateDmy } from "@/lib/applicantFormFields";
import { emptyDsrTask, type DsrTask } from "@/lib/dsr";
import { employmentCategoryLabel } from "@/lib/employmentCategory";
import { officeRoleLabel } from "@/lib/officeRoles";
import type { OfficeColumn } from "@/lib/officeTable";

function todayIso() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

const ADMIN_COLUMNS: OfficeColumn[] = [
  { key: "reportDate", label: "Date", type: "date", width: 12 },
  { key: "employeeCode", label: "Employee ID", width: 13 },
  { key: "fullName", label: "Employee Name", width: 18 },
  { key: "mobile", label: "Mobile", width: 13 },
  { key: "taskName", label: "Task Name", width: 22 },
  { key: "duration", label: "Time Taken", width: 14 },
  { key: "details", label: "Description", width: 38 },
];

export default function EmployeeDsrForm({ companySlug }: { companySlug: string }) {
  const [reportDate, setReportDate] = useState(todayIso);
  const [tasks, setTasks] = useState<DsrTask[]>([emptyDsrTask()]);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [savedMsg, setSavedMsg] = useState("");
  const [refreshCount, setRefreshCount] = useState(0);

  const [listDate, setListDate] = useState("");
  const [listSearch, setListSearch] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");

  const { data, error, loading, reload } = useOfficeData(
    () => loadCurrentEmployeeDsr(companySlug, reportDate),
    `${companySlug}|${reportDate}`,
  );

  useEffect(() => {
    if (!data) return;
    setTasks(data.tasks.length ? data.tasks.map((task) => ({ ...task })) : [emptyDsrTask()]);
  }, [data]);

  function changeReportDate(nextDate: string) {
    setSaveError("");
    setSavedMsg("");
    setReportDate(nextDate);
  }

  function updateTask(index: number, patch: Partial<DsrTask>) {
    setSavedMsg("");
    setSaveError("");
    setTasks((current) => current.map((task, i) => (i === index ? { ...task, ...patch } : task)));
  }

  function addTask() {
    setSavedMsg("");
    setSaveError("");
    setTasks((current) => [...current, emptyDsrTask()]);
  }

  function removeTask(index: number) {
    setSavedMsg("");
    setSaveError("");
    setTasks((current) => (current.length > 1 ? current.filter((_, i) => i !== index) : [emptyDsrTask()]));
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    setSaveError("");
    setSavedMsg("");
    try {
      const result = await saveCurrentEmployeeDsr(companySlug, reportDate, tasks);
      if (result.error) {
        setSaveError(result.error);
        return;
      }
      setSavedMsg(
        `Saved ${result.data?.taskCount || 1} task${(result.data?.taskCount || 1) === 1 ? "" : "s"} for ${formatDateDmy(reportDate)}.`,
      );
      setRefreshCount((count) => count + 1);
      await reload();
    } catch {
      setSaveError("Could not connect. Please check your internet and try again.");
    } finally {
      setSaving(false);
    }
  }

  const employee = data?.employee || null;

  return (
    <div className="space-y-6">
      <OfficeState loading={loading} error={error} ready={Boolean(data)}>
        {data ? (
          <>
            <section className="max-w-3xl bg-white border border-slate-200 rounded-xl p-4 sm:p-5 shadow-sm space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-4 border-b border-slate-100">
                <div className="space-y-1">
                  <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-blue-700">
                    <UserCheck className="h-4 w-4" aria-hidden />
                    Employee details (auto-captured)
                  </div>
                  {employee ? (
                    <div className="space-y-0.5">
                      <h2 className="text-lg font-bold text-slate-900">
                        {employee.fullName}{" "}
                        <span className="text-sm font-mono font-bold text-blue-700">({employee.employeeCode})</span>
                      </h2>
                      <p className="text-xs text-slate-600 flex flex-wrap gap-x-4 gap-y-1">
                        {employee.designation ? <span>{employee.designation}</span> : null}
                        {employee.mobile ? <span>Mobile: {employee.mobile}</span> : null}
                        {employee.email || data.user.email ? <span>Email: {employee.email || data.user.email}</span> : null}
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-0.5">
                      <h2 className="text-base font-bold text-slate-900">{data.user.name || "Logged-in user"}</h2>
                      <p className="text-xs text-slate-600">
                        {data.user.email} · {officeRoleLabel(data.user.role)}
                      </p>
                    </div>
                  )}
                </div>

                <label className="text-xs font-bold text-slate-700 shrink-0">
                  Date
                  <input
                    type="date"
                    value={reportDate}
                    onChange={(e) => changeReportDate(e.target.value)}
                    className={`${CONTROL} block mt-1 font-normal`}
                  />
                </label>
              </div>

              {!employee ? (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 p-3.5 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-900"
                >
                  <AlertCircle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" aria-hidden />
                  <div>
                    <p className="font-bold">This login account is not linked to an employee record yet.</p>
                    <p className="mt-0.5 text-amber-800">
                      To submit a Daily Service Record with auto-captured employee details, ask the Super Admin to link
                      this user account to an Office Employee record (under Companies &rarr; Office Users), or match the
                      employee&apos;s email address.
                    </p>
                  </div>
                </div>
              ) : !employee.isOfficeEmployee ? (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 p-3.5 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-900"
                >
                  <AlertCircle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" aria-hidden />
                  <div>
                    <p className="font-bold">Daily Service Record (DSR) is only for Office Employees.</p>
                    <p className="mt-0.5 text-amber-800">
                      Your current employment category is{" "}
                      <strong>{employmentCategoryLabel(employee.employmentCategory)}</strong>. Please contact the
                      administrator if you work in the office and need your category updated to Office Employee.
                    </p>
                  </div>
                </div>
              ) : (
                <form onSubmit={save} className="space-y-4">
                  <div className="space-y-3">
                    {tasks.map((task, index) => (
                      <div key={index} className="border border-slate-200 bg-slate-50/50 rounded-xl p-4 space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-bold text-slate-800">Entry {index + 1}</span>
                          {tasks.length > 1 ? (
                            <button
                              type="button"
                              onClick={() => removeTask(index)}
                              className="inline-flex items-center gap-1 text-xs font-semibold text-rose-700 hover:underline"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden />
                              Remove
                            </button>
                          ) : null}
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <label className="block text-xs font-bold text-slate-700">
                            Task name *
                            <input
                              type="text"
                              required
                              maxLength={200}
                              value={task.taskName}
                              onChange={(e) => updateTask(index, { taskName: e.target.value })}
                              placeholder="Enter task name"
                              className={`${CONTROL} mt-1 w-full font-normal`}
                            />
                          </label>
                          <label className="block text-xs font-bold text-slate-700">
                            Time taken to complete the task *
                            <input
                              type="text"
                              required
                              maxLength={80}
                              value={task.duration}
                              onChange={(e) => updateTask(index, { duration: e.target.value })}
                              placeholder="e.g. 2 hours, 45 mins"
                              className={`${CONTROL} mt-1 w-full font-normal`}
                            />
                          </label>
                        </div>

                        <label className="block text-xs font-bold text-slate-700">
                          Description *
                          <textarea
                            required
                            maxLength={2000}
                            rows={3}
                            value={task.details}
                            onChange={(e) => updateTask(index, { details: e.target.value })}
                            placeholder="Write details of the work completed..."
                            className={`${CONTROL} mt-1 w-full font-normal`}
                          />
                        </label>
                      </div>
                    ))}
                  </div>

                  {saveError ? (
                    <p
                      role="alert"
                      className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2"
                    >
                      {saveError}
                    </p>
                  ) : null}

                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      onClick={addTask}
                      className={`${CONTROL} inline-flex items-center gap-1.5 font-bold text-slate-700 hover:bg-slate-50`}
                    >
                      <Plus className="h-4 w-4" aria-hidden />
                      Add another task
                    </button>
                    <button type="submit" disabled={saving} className={PRIMARY}>
                      {saving ? "Saving..." : "Save DSR"}
                    </button>
                    {savedMsg ? (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                        <CheckCircle2 className="h-4 w-4" aria-hidden />
                        {savedMsg}
                      </span>
                    ) : null}
                  </div>
                </form>
              )}
            </section>

            {employee && employee.isOfficeEmployee && data.recentReports.length > 0 ? (
              <section className="max-w-3xl space-y-3">
                <h2 className="text-base font-bold text-slate-900">My recent Daily Service Records</h2>
                <div className="space-y-2.5">
                  {data.recentReports.map((report) => (
                    <div
                      key={report.id}
                      className="bg-white border border-slate-200 rounded-xl p-4 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-bold text-slate-900">{formatDateDmy(report.reportDate)}</span>
                        <button
                          type="button"
                          onClick={() => changeReportDate(report.reportDate)}
                          className="text-xs font-semibold text-blue-700 hover:underline"
                        >
                          {report.reportDate === reportDate ? "Opened above" : "Edit"}
                        </button>
                      </div>
                      <ul className="divide-y divide-slate-100 text-xs text-slate-700">
                        {report.tasks.map((task, idx) => (
                          <li key={idx} className="py-1.5 space-y-0.5">
                            <div className="flex flex-wrap items-baseline justify-between gap-2">
                              <span className="font-semibold text-slate-900">{task.taskName}</span>
                              <span className="text-slate-500 whitespace-nowrap">{task.duration}</span>
                            </div>
                            <p className="text-slate-600 whitespace-pre-wrap">{task.details}</p>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              </section>
            ) : null}

            {data.canViewAll ? (
              <AdminDsrRecords
                companySlug={companySlug}
                listDate={listDate}
                onListDateChange={setListDate}
                listSearch={listSearch}
                onListSearchChange={setListSearch}
                appliedSearch={appliedSearch}
                onApplySearch={setAppliedSearch}
                refreshKey={String(refreshCount)}
              />
            ) : null}
          </>
        ) : null}
      </OfficeState>
    </div>
  );
}

function AdminDsrRecords({
  companySlug,
  listDate,
  onListDateChange,
  listSearch,
  onListSearchChange,
  appliedSearch,
  onApplySearch,
  refreshKey,
}: {
  companySlug: string;
  listDate: string;
  onListDateChange: (value: string) => void;
  listSearch: string;
  onListSearchChange: (value: string) => void;
  appliedSearch: string;
  onApplySearch: (value: string) => void;
  refreshKey: string;
}) {
  const { data, error, loading } = useOfficeData(
    () => loadCompanyDsrList(companySlug, { reportDate: listDate, search: appliedSearch }),
    `${companySlug}|${listDate}|${appliedSearch}|${refreshKey}`,
  );
  const rows = data?.rows || [];

  return (
    <section className="space-y-3 pt-2">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Submitted Daily Service Records</h2>
          <p className="text-xs text-slate-500">All DSR entries submitted by Office Employees.</p>
        </div>
        <DownloadButtons
          table={{
            title: listDate ? `Daily Service Record - ${formatDateDmy(listDate)}` : "Daily Service Record",
            companyName: data?.companyName || "",
            fileName: listDate ? `DSR ${listDate}` : "DSR Records",
            columns: ADMIN_COLUMNS,
            rows,
          }}
        />
      </div>

      <div className="flex flex-wrap items-end gap-3">
        <label className="text-xs font-bold text-slate-700">
          Filter by date
          <input
            type="date"
            value={listDate}
            onChange={(e) => onListDateChange(e.target.value)}
            className={`${CONTROL} block mt-1 font-normal`}
          />
        </label>
        {listDate ? (
          <button
            type="button"
            onClick={() => onListDateChange("")}
            className={`${CONTROL} text-xs font-bold text-slate-700 hover:bg-slate-50`}
          >
            All dates
          </button>
        ) : null}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onApplySearch(listSearch.trim());
          }}
          className="flex items-end gap-2"
        >
          <label className="text-xs font-bold text-slate-700">
            Search
            <input
              type="search"
              value={listSearch}
              onChange={(e) => onListSearchChange(e.target.value)}
              placeholder="Employee name, ID, task..."
              className={`${CONTROL} block mt-1 font-normal w-56 sm:w-64`}
            />
          </label>
          <button type="submit" className={PRIMARY}>
            Search
          </button>
        </form>
      </div>

      <OfficeState loading={loading} error={error} ready={Boolean(data)}>
        <OfficeTable
          columns={ADMIN_COLUMNS}
          rows={rows}
          empty="No Daily Service Records found."
        />
      </OfficeState>
    </section>
  );
}
