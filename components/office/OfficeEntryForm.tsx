"use client";

import React, { useState } from "react";
import type { OfficeField } from "@/lib/officeExpenses";
import { PRIMARY } from "@/components/office/OfficeParts";

const INPUT = "w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white min-h-10 mt-1 font-normal";

type Values = Record<string, string>;

export default function OfficeEntryForm({
  title,
  note,
  fields,
  initial,
  derive,
  hidden,
  onSave,
  onCancel,
}: {
  title: string;
  note?: string;
  fields: OfficeField[];
  initial: Record<string, unknown>;
  /** Fills other boxes after one is changed, e.g. quantity x rate. */
  derive?: (values: Values, changed: string) => Values;
  hidden?: (key: string, values: Values) => boolean;
  /** Returns an error message, or "" when saved. */
  onSave: (values: Values) => Promise<string>;
  onCancel: () => void;
}) {
  const [values, setValues] = useState<Values>(() =>
    Object.fromEntries(fields.map(({ key }) => [key, initial[key] == null ? "" : String(initial[key])])),
  );
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  function change(key: string, value: string) {
    setValues((prev) => {
      const next = { ...prev, [key]: value };
      return derive ? derive(next, key) : next;
    });
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      const message = await onSave(values);
      if (message) setError(message);
    } catch {
      setError("Could not connect. Please check your internet and try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} className="bg-white border border-slate-300 rounded-xl p-4 shadow-sm space-y-4">
      <div>
        <h2 className="text-base font-bold text-slate-900">{title}</h2>
        {note ? <p className="text-sm text-slate-600">{note}</p> : null}
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {fields
          .filter((field) => !hidden?.(field.key, values))
          .map((field) => {
            const shared = { name: field.key, required: field.required, value: values[field.key], className: INPUT };
            return (
              <label
                key={field.key}
                className={`block text-xs font-bold text-slate-700 ${field.type === "textarea" ? "sm:col-span-2" : ""}`}
              >
                {field.label}
                {field.required ? " *" : ""}
                {field.type === "select" ? (
                  <select {...shared} onChange={(e) => change(field.key, e.target.value)}>
                    <option value="">Select</option>
                    {field.options?.map((option) => (
                      <option key={option} value={option}>
                        {option}
                      </option>
                    ))}
                  </select>
                ) : field.type === "textarea" ? (
                  <textarea {...shared} rows={2} onChange={(e) => change(field.key, e.target.value)} />
                ) : (
                  <input
                    {...shared}
                    type={field.type || "text"}
                    min={field.type === "number" ? 0 : undefined}
                    step={field.type === "number" ? "any" : undefined}
                    placeholder={field.placeholder}
                    onChange={(e) => change(field.key, e.target.value)}
                  />
                )}
              </label>
            );
          })}
      </div>
      {error ? (
        <p role="alert" className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
          {error}
        </p>
      ) : null}
      <div className="flex gap-2">
        <button type="submit" disabled={saving} className={PRIMARY}>
          {saving ? "Saving..." : "Save"}
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="px-4 py-2 min-h-10 border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-sm font-bold rounded-lg"
        >
          Cancel
        </button>
      </div>
    </form>
  );
}
