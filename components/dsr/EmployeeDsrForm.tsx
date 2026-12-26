"use client";

import React, { useState } from "react";
import { openEmployeeDsr, saveEmployeeDsr } from "@/app/dsr/actions";
import { friendlyPublicError } from "@/lib/publicErrors";
import { emptyDsrTask, type DsrTask } from "@/lib/dsr";

function todayIso() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

export default function EmployeeDsrForm({ companySlug }: { companySlug: string }) {
  const [employeeCode, setEmployeeCode] = useState("");
  const [mobile, setMobile] = useState("");
  const [reportDate, setReportDate] = useState(todayIso);
  const [fullName, setFullName] = useState("");
  const [tasks, setTasks] = useState<DsrTask[]>([emptyDsrTask()]);
  const [opened, setOpened] = useState(false);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");

  async function openForm(event: React.FormEvent) {
    event.preventDefault();
    setBusy("open");
    setError("");
    setSaved("");
    try {
      const data = await openEmployeeDsr(companySlug, employeeCode, mobile, reportDate);
      setEmployeeCode(data.employeeCode);
      setFullName(data.fullName);
      setTasks(data.tasks.length ? data.tasks : [emptyDsrTask()]);
      setOpened(true);
    } catch (err: any) {
      setOpened(false);
      setError(friendlyPublicError(err.message || "The daily report could not be opened."));
    } finally {
      setBusy("");
    }
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setBusy("save");
    setError("");
    setSaved("");
    try {
      await saveEmployeeDsr(companySlug, employeeCode, mobile, reportDate, tasks);
      setSaved("Saved.");
    } catch (err: any) {
      setError(friendlyPublicError(err.message || "The daily report could not be saved."));
    } finally {
      setBusy("");
    }
  }

  function updateTask(index: number, patch: Partial<DsrTask>) {
    setTasks((current) => current.map((task, i) => (i === index ? { ...task, ...patch } : task)));
  }

  return (
    <div className="max-w-2xl space-y-4">
      <form onSubmit={openForm} className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label className="text-xs font-semibold text-slate-600">
            Employee ID
            <input
              value={employeeCode}
              onChange={(e) => {
                setEmployeeCode(e.target.value);
                setOpened(false);
              }}
              className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              placeholder="NK-0002"
            />
          </label>
          <label className="text-xs font-semibold text-slate-600">
            Mobile
            <input
              value={mobile}
              onChange={(e) => {
                setMobile(e.target.value);
                setOpened(false);
              }}
              className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              placeholder="Mobile number"
            />
          </label>
          <label className="text-xs font-semibold text-slate-600">
            Date
            <input
              type="date"
              value={reportDate}
              onChange={(e) => {
                setReportDate(e.target.value);
                setOpened(false);
              }}
              className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </label>
        </div>
        <button
          type="submit"
          disabled={busy === "open"}
          className="px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-sm font-semibold rounded-lg"
        >
          {busy === "open" ? "Opening..." : "Open form"}
        </button>
      </form>

      {error ? <p className="text-sm text-red-700">{error}</p> : null}

      {opened ? (
        <form onSubmit={save} className="bg-white border border-slate-200 rounded-xl p-4 space-y-4">
          <div>
            <div className="text-xs font-bold text-blue-700">{employeeCode}</div>
            <h2 className="text-lg font-bold text-slate-900">{fullName}</h2>
          </div>

          {tasks.map((task, index) => (
            <div key={index} className="border border-slate-200 rounded-lg p-3 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="text-sm font-bold text-slate-800">Task {index + 1}</div>
                {tasks.length > 1 ? (
                  <button
                    type="button"
                    onClick={() => setTasks((current) => current.filter((_, i) => i !== index))}
                    className="text-xs font-semibold text-rose-700"
                  >
                    Remove
                  </button>
                ) : null}
              </div>
              <label className="block text-xs font-semibold text-slate-600">
                Task name
                <input
                  value={task.taskName}
                  onChange={(e) => updateTask(index, { taskName: e.target.value })}
                  className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </label>
              <label className="block text-xs font-semibold text-slate-600">
                Task duration
                <input
                  value={task.duration}
                  onChange={(e) => updateTask(index, { duration: e.target.value })}
                  className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  placeholder="e.g. 2 hours"
                />
              </label>
              <label className="block text-xs font-semibold text-slate-600">
                Task details
                <textarea
                  value={task.details}
                  onChange={(e) => updateTask(index, { details: e.target.value })}
                  rows={3}
                  className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </label>
            </div>
          ))}

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setTasks((current) => [...current, emptyDsrTask()])}
              className="px-3 py-2 border border-slate-300 rounded-lg text-sm font-semibold text-slate-700"
            >
              Add task
            </button>
            <button
              type="submit"
              disabled={busy === "save"}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-sm font-semibold rounded-lg"
            >
              {busy === "save" ? "Saving..." : "Save DSR"}
            </button>
            {saved ? <span className="text-xs font-semibold text-emerald-700">{saved}</span> : null}
          </div>
        </form>
      ) : null}
    </div>
  );
}
