"use client";

import React, { useState } from "react";
import {
  FUEL_TYPES,
  OWNERSHIP_TYPES,
  SERVICE_TYPES,
  VEHICLE_PAYMENT_MODES,
  VEHICLE_TYPES,
  type VehicleEntryKind,
} from "@/lib/vehicles";

type Field = {
  key: string;
  label: string;
  type?: "text" | "date" | "number" | "select" | "textarea";
  required?: boolean;
  options?: string[];
  placeholder?: string;
};

const FIELDS: Record<VehicleEntryKind, Field[]> = {
  VEHICLE: [
    { key: "regNo", label: "Vehicle No.", required: true, placeholder: "WB02AB1234" },
    { key: "vehicleType", label: "Vehicle type", type: "select", options: VEHICLE_TYPES, required: true },
    { key: "makeModel", label: "Make / Model", placeholder: "Maruti Eeco" },
    { key: "fuelType", label: "Fuel type", type: "select", options: FUEL_TYPES },
    { key: "ownership", label: "Own / Hired", type: "select", options: OWNERSHIP_TYPES },
    { key: "driverName", label: "Driver name" },
    { key: "driverMobile", label: "Driver mobile" },
    { key: "purchaseDate", label: "Purchase date", type: "date" },
    { key: "insuranceUpto", label: "Insurance valid upto", type: "date" },
    { key: "pollutionUpto", label: "Pollution (PUC) valid upto", type: "date" },
    { key: "fitnessUpto", label: "Fitness valid upto", type: "date" },
    { key: "active", label: "In use", type: "select", options: ["Yes", "No"], required: true },
    { key: "remarks", label: "Remarks", type: "textarea" },
  ],
  LOG: [
    { key: "logDate", label: "Date", type: "date", required: true },
    { key: "driverName", label: "Driver name" },
    { key: "fromPlace", label: "From", required: true },
    { key: "toPlace", label: "To", required: true },
    { key: "startKm", label: "Start KM", type: "number", required: true },
    { key: "endKm", label: "End KM", type: "number", required: true },
    { key: "purpose", label: "Purpose" },
    { key: "remarks", label: "Remarks", type: "textarea" },
  ],
  FUEL: [
    { key: "fuelDate", label: "Date", type: "date", required: true },
    { key: "litres", label: "Litres", type: "number", required: true },
    { key: "rate", label: "Rate per litre (₹)", type: "number", required: true },
    { key: "amount", label: "Amount (₹)", type: "number", required: true },
    { key: "odometerKm", label: "Meter reading (KM)", type: "number" },
    { key: "pumpName", label: "Petrol pump" },
    { key: "billNo", label: "Bill No." },
    { key: "paymentMode", label: "Paid by", type: "select", options: VEHICLE_PAYMENT_MODES },
    { key: "remarks", label: "Remarks", type: "textarea" },
  ],
  SERVICE: [
    { key: "serviceDate", label: "Date", type: "date", required: true },
    { key: "serviceType", label: "Service type", type: "select", options: SERVICE_TYPES, required: true },
    { key: "amount", label: "Amount (₹)", type: "number", required: true },
    { key: "workshop", label: "Workshop / Shop" },
    { key: "odometerKm", label: "Meter reading (KM)", type: "number" },
    { key: "billNo", label: "Bill No." },
    { key: "paymentMode", label: "Paid by", type: "select", options: VEHICLE_PAYMENT_MODES },
    { key: "nextDueDate", label: "Next service date", type: "date" },
    { key: "nextDueKm", label: "Next service KM", type: "number" },
    { key: "details", label: "Work done", type: "textarea" },
  ],
};

const TITLES: Record<VehicleEntryKind, string> = {
  VEHICLE: "vehicle",
  LOG: "log book entry",
  FUEL: "fuel entry",
  SERVICE: "service entry",
};

const INPUT = "w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white min-h-10";

function todayIso() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

export type VehicleOption = {
  id: string;
  regNo: string;
  makeModel: string;
  driverName: string;
  active: boolean;
  lastKm: number | null;
};

export default function VehicleEntryForm({
  kind,
  row,
  vehicles,
  vehicleId = "",
  onSave,
  onCancel,
}: {
  kind: VehicleEntryKind;
  /** The entry being edited, or null for a new one. */
  row: Record<string, any> | null;
  vehicles: VehicleOption[];
  vehicleId?: string;
  onSave: (values: Record<string, string>) => Promise<string>;
  onCancel: () => void;
}) {
  const fields = FIELDS[kind];

  function fromVehicle(id: string) {
    const vehicle = vehicles.find((item) => item.id === id);
    return { driverName: vehicle?.driverName || "", startKm: vehicle?.lastKm == null ? "" : String(vehicle.lastKm) };
  }

  const [values, setValues] = useState<Record<string, string>>(() => {
    const start: Record<string, string> = { vehicleId: row?.vehicleId || vehicleId };
    for (const field of fields) start[field.key] = row?.[field.key] == null ? "" : String(row[field.key]);
    if (kind === "VEHICLE") start.active = row?.active === false ? "No" : "Yes";
    if (!row) {
      for (const key of ["logDate", "fuelDate", "serviceDate"]) if (key in start) start[key] = todayIso();
      if (kind === "LOG" && start.vehicleId) Object.assign(start, fromVehicle(start.vehicleId));
    }
    return start;
  });
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  function change(key: string, value: string) {
    setValues((prev) => {
      const next = { ...prev, [key]: value };
      if (kind === "FUEL" && (key === "litres" || key === "rate")) {
        const amount = Number(next.litres) * Number(next.rate);
        next.amount = amount > 0 ? amount.toFixed(2) : "";
      }
      if (kind === "LOG" && key === "vehicleId" && !row) Object.assign(next, fromVehicle(value));
      return next;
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

  const choices = vehicles.filter((item) => item.active || item.id === values.vehicleId);

  return (
    <form onSubmit={submit} className="bg-white border border-slate-300 rounded-xl p-4 shadow-sm space-y-4">
      <h2 className="text-base font-bold text-slate-900">
        {row ? "Edit" : "Add"} {TITLES[kind]}
      </h2>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {kind === "VEHICLE" ? null : (
          <label className="block text-xs font-bold text-slate-700">
            Vehicle *
            <select
              required
              value={values.vehicleId}
              onChange={(e) => change("vehicleId", e.target.value)}
              className={`${INPUT} mt-1 font-normal`}
            >
              <option value="">Select vehicle</option>
              {choices.map((item) => (
                <option key={item.id} value={item.id}>
                  {[item.regNo, item.makeModel].filter(Boolean).join(" - ")}
                </option>
              ))}
            </select>
          </label>
        )}
        {fields.map((field) => {
          const shared = {
            name: field.key,
            required: field.required,
            value: values[field.key],
            className: `${INPUT} mt-1 font-normal`,
          };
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
      {kind === "LOG" && Number(values.endKm) > Number(values.startKm) && values.startKm !== "" ? (
        <p className="text-sm text-slate-700">
          Distance: <b>{Math.round((Number(values.endKm) - Number(values.startKm)) * 10) / 10} km</b>
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
          {error}
        </p>
      ) : null}
      <div className="flex gap-2">
        <button
          type="submit"
          disabled={saving}
          className="px-4 py-2 min-h-10 bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white text-sm font-bold rounded-lg"
        >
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
