"use client";

import React, { useEffect, useRef, useState } from "react";
import { useParams } from "next/navigation";
import { Pencil, Plus, Trash2 } from "lucide-react";
import VehicleEntryForm from "@/components/vehicles/VehicleEntryForm";
import { formatDateDmy } from "@/lib/applicantFormFields";
import { VEHICLE_TABS, moneyText, numberText, type VehicleEntryKind, type VehicleTab } from "@/lib/vehicles";
import { loadVehicles, removeVehicle, saveVehicle } from "./actions";

type Row = Record<string, any>;
type Column = { label: string; cell: (row: Row, index: number) => React.ReactNode; right?: boolean };
type Filter = { vehicleId: string; from: string; to: string };

const ADD_LABEL: Record<VehicleEntryKind, string> = {
  VEHICLE: "Add vehicle",
  LOG: "Add log entry",
  FUEL: "Add fuel entry",
  SERVICE: "Add service entry",
};

const CELL = "border border-slate-300 p-2";
const CONTROL = "px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white min-h-10";

function localToday() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

function validity(value: string) {
  if (!value) return "—";
  const expired = value < localToday();
  return (
    <span className={`whitespace-nowrap ${expired ? "font-bold text-red-700" : ""}`}>
      {formatDateDmy(value)}
      {expired ? " (expired)" : ""}
    </span>
  );
}

const sumOf = (rows: Row[], key: string) => rows.reduce((total, row) => total + Number(row[key] || 0), 0);
const dateCell = (key: string) => (row: Row) => <span className="whitespace-nowrap">{formatDateDmy(row[key])}</span>;
const textCell = (key: string) => (row: Row) => row[key] || "—";

export default function VehiclesPage() {
  const params = useParams();
  const companySlug = params?.companySlug as string;
  const [tab, setTab] = useState<VehicleTab>("HISTORY");
  const [filter, setFilter] = useState<Filter>({ vehicleId: "", from: "", to: "" });
  const [vehicles, setVehicles] = useState<any[]>([]);
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [form, setForm] = useState<{ kind: VehicleEntryKind; row: Row | null } | null>(null);
  const latestLoad = useRef(0);

  async function loadData(nextTab = tab, nextFilter = filter) {
    const loadId = ++latestLoad.current;
    setLoading(true);
    let data: Awaited<ReturnType<typeof loadVehicles>>;
    try {
      data = await loadVehicles(companySlug, nextTab, nextFilter);
    } catch {
      data = { vehicles: [], rows: [], error: "Could not connect. Please check your internet and try again." };
    }
    if (loadId !== latestLoad.current) return;
    setVehicles(data.vehicles);
    setRows(data.rows);
    setError(data.error);
    setLoading(false);
  }

  useEffect(() => {
    if (companySlug) void loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [companySlug]);

  function openTab(nextTab: VehicleTab) {
    setTab(nextTab);
    setForm(null);
    setRows([]);
    void loadData(nextTab);
  }

  function changeFilter(patch: Partial<Filter>) {
    const next = { ...filter, ...patch };
    setFilter(next);
    void loadData(tab, next);
  }

  async function save(values: Record<string, string>) {
    if (!form) return "";
    const result = await saveVehicle(companySlug, form.kind, form.row?.id || null, values);
    if (result.error) return result.error;
    setForm(null);
    await loadData();
    return "";
  }

  async function remove(kind: VehicleEntryKind, row: Row) {
    if (!confirm(kind === "VEHICLE" ? `Delete vehicle ${row.regNo}?` : "Delete this entry?")) return;
    try {
      const result = await removeVehicle(companySlug, kind, row.id);
      if (result.error) return alert(result.error);
    } catch {
      return alert("Could not connect. Please check your internet and try again.");
    }
    await loadData();
  }

  const entryKind: VehicleEntryKind | null = tab === "HISTORY" ? "VEHICLE" : tab === "TOTAL" ? null : tab;
  const picked = vehicles.find((vehicle) => vehicle.id === filter.vehicleId);

  // Running balance for the ledgers: rows arrive oldest first.
  let running = 0;
  const ledgerRows = rows.map((row) => ({ ...row, running: (running += Number(row.amount || 0)) }) as Row);

  const serial: Column = { label: "Sl.", cell: (_row, index) => index + 1 };
  const vehicleColumn: Column = {
    label: "Vehicle No.",
    cell: (row) => <span className="font-mono font-semibold whitespace-nowrap">{row.regNo}</span>,
  };

  function actionColumn(kind: VehicleEntryKind): Column {
    return {
      label: "Action",
      cell: (row) => (
        <span className="inline-flex gap-1">
          <button
            type="button"
            aria-label="Edit"
            title="Edit"
            onClick={() => {
              setForm({ kind, row });
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
            className="p-2 rounded text-blue-700 hover:bg-blue-50"
          >
            <Pencil className="h-4 w-4" aria-hidden />
          </button>
          <button
            type="button"
            aria-label="Delete"
            title="Delete"
            onClick={() => void remove(kind, row)}
            className="p-2 rounded text-rose-600 hover:bg-rose-50"
          >
            <Trash2 className="h-4 w-4" aria-hidden />
          </button>
        </span>
      ),
    };
  }

  const vehicleColumns: Column[] = [
    serial,
    {
      label: "Vehicle No.",
      cell: (row) => (
        <>
          <span className="font-mono font-semibold whitespace-nowrap">{row.regNo}</span>
          {row.active ? null : <span className="block text-[11px] font-bold text-slate-500">Not in use</span>}
        </>
      ),
    },
    { label: "Type", cell: textCell("vehicleType") },
    { label: "Make / Model", cell: textCell("makeModel") },
    { label: "Fuel", cell: textCell("fuelType") },
    { label: "Own / Hired", cell: textCell("ownership") },
    {
      label: "Driver",
      cell: (row) => (
        <>
          {row.driverName || "—"}
          {row.driverMobile ? <span className="block font-mono text-slate-500">{row.driverMobile}</span> : null}
        </>
      ),
    },
    { label: "Last KM", cell: (row) => numberText(row.lastKm), right: true },
    { label: "Insurance upto", cell: (row) => validity(row.insuranceUpto) },
    { label: "Pollution upto", cell: (row) => validity(row.pollutionUpto) },
    { label: "Fitness upto", cell: (row) => validity(row.fitnessUpto) },
    {
      label: "History",
      cell: (row) => (
        <button
          type="button"
          onClick={() => changeFilter({ vehicleId: row.id })}
          className="px-2.5 py-1.5 rounded-lg border border-blue-200 bg-blue-50 text-blue-700 font-bold hover:bg-blue-100"
        >
          View
        </button>
      ),
    },
    actionColumn("VEHICLE"),
  ];

  const timelineColumns: Column[] = [
    { label: "Date", cell: dateCell("date") },
    { label: "Entry", cell: textCell("type") },
    { label: "Details", cell: textCell("details") },
    { label: "KM", cell: (row) => numberText(row.km), right: true },
    { label: "Amount", cell: (row) => (row.amount == null ? "—" : moneyText(row.amount)), right: true },
  ];

  const logColumns: Column[] = [
    serial,
    { label: "Date", cell: dateCell("logDate") },
    vehicleColumn,
    { label: "Driver", cell: textCell("driverName") },
    { label: "From", cell: textCell("fromPlace") },
    { label: "To", cell: textCell("toPlace") },
    { label: "Purpose", cell: textCell("purpose") },
    { label: "Start KM", cell: (row) => numberText(row.startKm), right: true },
    { label: "End KM", cell: (row) => numberText(row.endKm), right: true },
    { label: "Distance (km)", cell: (row) => numberText(row.distance), right: true },
    { label: "Remarks", cell: textCell("remarks") },
    actionColumn("LOG"),
  ];

  const fuelColumns: Column[] = [
    serial,
    { label: "Date", cell: dateCell("fuelDate") },
    vehicleColumn,
    { label: "Petrol pump", cell: textCell("pumpName") },
    { label: "Bill No.", cell: textCell("billNo") },
    { label: "Meter (KM)", cell: (row) => numberText(row.odometerKm), right: true },
    { label: "Litres", cell: (row) => numberText(row.litres, 2), right: true },
    { label: "Rate", cell: (row) => moneyText(row.rate), right: true },
    { label: "Amount", cell: (row) => moneyText(row.amount), right: true },
    { label: "Running total", cell: (row) => moneyText(row.running), right: true },
    { label: "Paid by", cell: textCell("paymentMode") },
    { label: "Remarks", cell: textCell("remarks") },
    actionColumn("FUEL"),
  ];

  const serviceColumns: Column[] = [
    serial,
    { label: "Date", cell: dateCell("serviceDate") },
    vehicleColumn,
    { label: "Service type", cell: textCell("serviceType") },
    { label: "Work done", cell: textCell("details") },
    { label: "Workshop / Shop", cell: textCell("workshop") },
    { label: "Bill No.", cell: textCell("billNo") },
    { label: "Meter (KM)", cell: (row) => numberText(row.odometerKm), right: true },
    { label: "Amount", cell: (row) => moneyText(row.amount), right: true },
    { label: "Running total", cell: (row) => moneyText(row.running), right: true },
    { label: "Paid by", cell: textCell("paymentMode") },
    {
      label: "Next service",
      cell: (row) =>
        [row.nextDueDate ? formatDateDmy(row.nextDueDate) : "", row.nextDueKm == null ? "" : `${numberText(row.nextDueKm)} km`]
          .filter(Boolean)
          .join(" / ") || "—",
    },
    actionColumn("SERVICE"),
  ];

  const totalColumns: Column[] = [
    serial,
    vehicleColumn,
    { label: "Make / Model", cell: textCell("makeModel") },
    { label: "Distance (km)", cell: (row) => numberText(row.distance), right: true },
    { label: "Fuel (litres)", cell: (row) => numberText(row.litres, 2), right: true },
    { label: "Fuel expenses", cell: (row) => moneyText(row.fuel), right: true },
    { label: "Service expenses", cell: (row) => moneyText(row.service), right: true },
    { label: "Total expenses", cell: (row) => <b>{moneyText(row.total)}</b>, right: true },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Vehicles Details</h1>
          <p className="text-sm text-slate-500">Vehicle history, log book, fuel, services and total expenses.</p>
        </div>
        {entryKind && !form ? (
          <button
            type="button"
            disabled={entryKind !== "VEHICLE" && !vehicles.length}
            onClick={() => setForm({ kind: entryKind, row: null })}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 min-h-10 bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white text-sm font-bold rounded-lg"
          >
            <Plus className="h-4 w-4" aria-hidden />
            {ADD_LABEL[entryKind]}
          </button>
        ) : null}
      </div>

      <div role="tablist" aria-label="Vehicles Details" className="flex flex-wrap gap-1 border-b border-slate-300">
        {VEHICLE_TABS.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={id === tab}
            onClick={() => openTab(id)}
            className={`px-4 py-2 min-h-10 text-sm font-bold whitespace-nowrap border-b-2 -mb-px transition ${
              id === tab
                ? "border-blue-600 text-blue-700"
                : "border-transparent text-slate-600 hover:text-slate-900 hover:border-slate-300"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {form ? (
        <VehicleEntryForm
          key={`${form.kind}-${form.row?.id || "new"}`}
          kind={form.kind}
          row={form.row}
          vehicles={vehicles}
          vehicleId={filter.vehicleId}
          onSave={save}
          onCancel={() => setForm(null)}
        />
      ) : null}

      {tab !== "HISTORY" || picked ? (
        <div className="flex flex-wrap items-end gap-3">
          <label className="text-xs font-bold text-slate-700">
            Vehicle
            <select
              value={filter.vehicleId}
              onChange={(e) => changeFilter({ vehicleId: e.target.value })}
              className={`${CONTROL} block mt-1 font-normal`}
            >
              <option value="">All vehicles</option>
              {vehicles.map((vehicle) => (
                <option key={vehicle.id} value={vehicle.id}>
                  {[vehicle.regNo, vehicle.makeModel].filter(Boolean).join(" - ")}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs font-bold text-slate-700">
            From
            <input
              type="date"
              value={filter.from}
              onChange={(e) => changeFilter({ from: e.target.value })}
              className={`${CONTROL} block mt-1 font-normal`}
            />
          </label>
          <label className="text-xs font-bold text-slate-700">
            To
            <input
              type="date"
              value={filter.to}
              onChange={(e) => changeFilter({ to: e.target.value })}
              className={`${CONTROL} block mt-1 font-normal`}
            />
          </label>
          {filter.vehicleId || filter.from || filter.to ? (
            <button
              type="button"
              onClick={() => changeFilter({ vehicleId: "", from: "", to: "" })}
              className={`${CONTROL} font-bold text-slate-700 hover:bg-slate-50`}
            >
              {tab === "HISTORY" ? "Back to all vehicles" : "Clear"}
            </button>
          ) : null}
        </div>
      ) : null}

      {loading ? (
        <div className="p-10 text-center text-slate-500 bg-white border border-slate-200 rounded-xl">Loading...</div>
      ) : error ? (
        <div className="p-6 text-red-700 bg-red-50 border border-red-200 rounded-xl">{error}</div>
      ) : tab === "HISTORY" ? (
        <>
          <Table
            columns={vehicleColumns}
            rows={picked ? [picked] : vehicles}
            empty="No vehicles yet. Click Add vehicle to start."
          />
          {picked ? (
            <section className="space-y-2">
              <h2 className="text-base font-bold text-slate-900">History of {picked.regNo}</h2>
              {picked.remarks ? <p className="text-sm text-slate-600">Remarks: {picked.remarks}</p> : null}
              <Table
                columns={timelineColumns}
                rows={rows}
                empty="No trips, fuel or service entries found for this vehicle."
                total={{ Date: "Total", Amount: moneyText(sumOf(rows, "amount")) }}
              />
            </section>
          ) : null}
        </>
      ) : !vehicles.length ? (
        <div className="p-10 text-center text-slate-500 bg-white border border-slate-200 rounded-xl">
          Add a vehicle first from the Vehicles History tab.
        </div>
      ) : tab === "LOG" ? (
        <Table
          columns={logColumns}
          rows={rows}
          empty="No log book entries found."
          total={{ Date: "Total", "Distance (km)": numberText(sumOf(rows, "distance")) }}
        />
      ) : tab === "FUEL" ? (
        <Table
          columns={fuelColumns}
          rows={ledgerRows}
          empty="No fuel entries found."
          total={{ Date: "Total", Litres: numberText(sumOf(rows, "litres"), 2), Amount: moneyText(sumOf(rows, "amount")) }}
        />
      ) : tab === "SERVICE" ? (
        <Table
          columns={serviceColumns}
          rows={ledgerRows}
          empty="No service entries found."
          total={{ Date: "Total", Amount: moneyText(sumOf(rows, "amount")) }}
        />
      ) : (
        <Table
          columns={totalColumns}
          rows={rows}
          empty="No expenses found."
          total={{
            "Vehicle No.": "Total",
            "Distance (km)": numberText(sumOf(rows, "distance")),
            "Fuel (litres)": numberText(sumOf(rows, "litres"), 2),
            "Fuel expenses": moneyText(sumOf(rows, "fuel")),
            "Service expenses": moneyText(sumOf(rows, "service")),
            "Total expenses": moneyText(sumOf(rows, "total")),
          }}
        />
      )}
    </div>
  );
}

function Table({
  columns,
  rows,
  empty,
  total,
}: {
  columns: Column[];
  rows: Row[];
  empty: string;
  /** Total row values, by column label. */
  total?: Record<string, string>;
}) {
  return (
    <div className="overflow-x-auto border border-slate-300 bg-white rounded-xl shadow-sm">
      <table className="w-full text-left text-xs text-slate-800 border-collapse">
        <thead>
          <tr className="bg-slate-100">
            {columns.map((column) => (
              <th key={column.label} className={`${CELL} whitespace-nowrap ${column.right ? "text-right" : ""}`}>
                {column.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td colSpan={columns.length} className={`${CELL} py-8 text-center text-slate-500`}>
                {empty}
              </td>
            </tr>
          ) : (
            rows.map((row, index) => (
              <tr key={row.id} className="hover:bg-blue-50/40 align-top">
                {columns.map((column) => (
                  <td key={column.label} className={`${CELL} ${column.right ? "text-right whitespace-nowrap tabular-nums" : ""}`}>
                    {column.cell(row, index)}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
        {total && rows.length ? (
          <tfoot>
            <tr className="bg-slate-50 font-bold">
              {columns.map((column) => (
                <td key={column.label} className={`${CELL} ${column.right ? "text-right whitespace-nowrap tabular-nums" : ""}`}>
                  {total[column.label] || ""}
                </td>
              ))}
            </tr>
          </tfoot>
        ) : null}
      </table>
    </div>
  );
}
