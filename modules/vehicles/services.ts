import { prisma } from "@/lib/db";
import { dateOnly, isIsoDate } from "@/lib/dsr";
import {
  FUEL_TYPES,
  OWNERSHIP_TYPES,
  SERVICE_TYPES,
  VEHICLE_PAYMENT_MODES,
  VEHICLE_TYPES,
  VehicleInputError,
  cleanRegNo,
  type VehicleEntryKind,
  type VehicleTab,
} from "@/lib/vehicles";

type Input = Record<string, unknown>;
type Filter = { vehicleId?: string; from?: string; to?: string };

/* ---------- reading what the user typed ---------- */

function str(input: Input, key: string, max = 300) {
  return String(input[key] ?? "").trim().slice(0, max);
}

function mustStr(input: Input, key: string, label: string) {
  const value = str(input, key);
  if (!value) throw new VehicleInputError(`Please fill ${label}.`);
  return value;
}

function pick(input: Input, key: string, label: string, options: string[], required = false) {
  const value = str(input, key);
  if (!value) {
    if (required) throw new VehicleInputError(`Please choose ${label}.`);
    return "";
  }
  if (!options.includes(value)) throw new VehicleInputError(`Please choose ${label} from the list.`);
  return value;
}

function date(input: Input, key: string, label: string) {
  const value = str(input, key);
  if (!value) return null;
  if (!isIsoDate(value)) throw new VehicleInputError(`${label} is not a valid date.`);
  return dateOnly(value);
}

function mustDate(input: Input, key: string, label: string) {
  const value = date(input, key, label);
  if (!value) throw new VehicleInputError(`Please choose ${label}.`);
  return value;
}

function num(input: Input, key: string, label: string, max: number) {
  const raw = str(input, key).replace(/,/g, "");
  if (!raw) return null;
  const value = Number(raw);
  if (!Number.isFinite(value) || value < 0) throw new VehicleInputError(`${label} must be a number, 0 or more.`);
  if (value > max) throw new VehicleInputError(`${label} is too large. Please check it.`);
  return value;
}

const MAX_KM = 99_999_999;
const MAX_MONEY = 99_999_999;

function mustNum(input: Input, key: string, label: string, max: number) {
  const value = num(input, key, label, max);
  if (value === null) throw new VehicleInputError(`Please fill ${label}.`);
  return value;
}

function positive(value: number, label: string) {
  if (value <= 0) throw new VehicleInputError(`${label} must be more than 0.`);
  return value;
}

/* ---------- output ---------- */

const day = (value: Date | null) => (value ? value.toISOString().slice(0, 10) : "");
const n = (value: unknown) => (value === null || value === undefined ? null : Number(value));

function dateRange(filter: Filter) {
  const from = filter.from && isIsoDate(filter.from) ? dateOnly(filter.from) : undefined;
  const to = filter.to && isIsoDate(filter.to) ? dateOnly(filter.to) : undefined;
  return from || to ? { gte: from, lte: to } : undefined;
}

function entryScope(companyId: string, filter: Filter) {
  return { companyId, deletedAt: null, ...(filter.vehicleId ? { vehicleId: filter.vehicleId } : {}) };
}

const withVehicle = { vehicle: { select: { regNo: true } } } as const;

async function listLogs(companyId: string, filter: Filter) {
  const rows = await prisma.vehicleLog.findMany({
    where: { ...entryScope(companyId, filter), logDate: dateRange(filter) },
    include: withVehicle,
    orderBy: [{ logDate: "asc" }, { startKm: "asc" }, { createdAt: "asc" }],
  });
  return rows.map((row) => ({
    id: row.id,
    vehicleId: row.vehicleId,
    regNo: row.vehicle.regNo,
    logDate: day(row.logDate),
    driverName: row.driverName,
    fromPlace: row.fromPlace,
    toPlace: row.toPlace,
    purpose: row.purpose,
    startKm: Number(row.startKm),
    endKm: Number(row.endKm),
    distance: Math.round((Number(row.endKm) - Number(row.startKm)) * 10) / 10,
    remarks: row.remarks,
  }));
}

async function listFuels(companyId: string, filter: Filter) {
  const rows = await prisma.vehicleFuel.findMany({
    where: { ...entryScope(companyId, filter), fuelDate: dateRange(filter) },
    include: withVehicle,
    orderBy: [{ fuelDate: "asc" }, { createdAt: "asc" }],
  });
  return rows.map((row) => ({
    id: row.id,
    vehicleId: row.vehicleId,
    regNo: row.vehicle.regNo,
    fuelDate: day(row.fuelDate),
    litres: Number(row.litres),
    rate: Number(row.rate),
    amount: Number(row.amount),
    odometerKm: n(row.odometerKm),
    pumpName: row.pumpName,
    billNo: row.billNo,
    paymentMode: row.paymentMode,
    remarks: row.remarks,
  }));
}

async function listServices(companyId: string, filter: Filter) {
  const rows = await prisma.vehicleService.findMany({
    where: { ...entryScope(companyId, filter), serviceDate: dateRange(filter) },
    include: withVehicle,
    orderBy: [{ serviceDate: "asc" }, { createdAt: "asc" }],
  });
  return rows.map((row) => ({
    id: row.id,
    vehicleId: row.vehicleId,
    regNo: row.vehicle.regNo,
    serviceDate: day(row.serviceDate),
    serviceType: row.serviceType,
    workshop: row.workshop,
    details: row.details,
    amount: Number(row.amount),
    odometerKm: n(row.odometerKm),
    billNo: row.billNo,
    paymentMode: row.paymentMode,
    nextDueDate: day(row.nextDueDate),
    nextDueKm: n(row.nextDueKm),
  }));
}

async function listVehicles(companyId: string) {
  const where = { companyId, deletedAt: null };
  const [vehicles, logKm, fuelKm, serviceKm] = await Promise.all([
    prisma.vehicle.findMany({ where, orderBy: { regNo: "asc" } }),
    prisma.vehicleLog.groupBy({ by: ["vehicleId"], where, _max: { endKm: true } }),
    prisma.vehicleFuel.groupBy({ by: ["vehicleId"], where, _max: { odometerKm: true } }),
    prisma.vehicleService.groupBy({ by: ["vehicleId"], where, _max: { odometerKm: true } }),
  ]);
  const lastKm = new Map<string, number>();
  const see = (id: string, km: unknown) => {
    if (km !== null && km !== undefined) lastKm.set(id, Math.max(lastKm.get(id) ?? 0, Number(km)));
  };
  logKm.forEach((row) => see(row.vehicleId, row._max.endKm));
  fuelKm.forEach((row) => see(row.vehicleId, row._max.odometerKm));
  serviceKm.forEach((row) => see(row.vehicleId, row._max.odometerKm));

  return vehicles.map((row) => ({
    id: row.id,
    regNo: row.regNo,
    vehicleType: row.vehicleType,
    makeModel: row.makeModel,
    fuelType: row.fuelType,
    ownership: row.ownership,
    driverName: row.driverName,
    driverMobile: row.driverMobile,
    purchaseDate: day(row.purchaseDate),
    insuranceUpto: day(row.insuranceUpto),
    pollutionUpto: day(row.pollutionUpto),
    fitnessUpto: day(row.fitnessUpto),
    remarks: row.remarks,
    active: row.active,
    lastKm: lastKm.get(row.id) ?? null,
  }));
}

/** Everything that happened to one vehicle, newest first. */
async function vehicleTimeline(companyId: string, filter: Filter) {
  const [logs, fuels, services] = await Promise.all([
    listLogs(companyId, filter),
    listFuels(companyId, filter),
    listServices(companyId, filter),
  ]);
  return [
    ...logs.map((row) => ({
      id: row.id,
      date: row.logDate,
      type: "Trip",
      details: [`${row.fromPlace} to ${row.toPlace} (${row.distance} km)`, row.purpose, row.driverName]
        .filter(Boolean)
        .join(" · "),
      km: row.endKm as number | null,
      amount: null as number | null,
    })),
    ...fuels.map((row) => ({
      id: row.id,
      date: row.fuelDate,
      type: "Fuel",
      details: [`${row.litres} litre @ ₹${row.rate}`, row.pumpName].filter(Boolean).join(" · "),
      km: row.odometerKm,
      amount: row.amount as number | null,
    })),
    ...services.map((row) => ({
      id: row.id,
      date: row.serviceDate,
      type: "Service",
      details: [row.serviceType, row.details, row.workshop].filter(Boolean).join(" · "),
      km: row.odometerKm,
      amount: row.amount as number | null,
    })),
  ].sort((a, b) => b.date.localeCompare(a.date) || (b.km ?? 0) - (a.km ?? 0));
}

async function expenseTotals(companyId: string, filter: Filter, vehicles: { id: string; regNo: string; makeModel: string }[]) {
  const [logs, fuels, services] = await Promise.all([
    listLogs(companyId, filter),
    listFuels(companyId, filter),
    listServices(companyId, filter),
  ]);
  const sum = <T extends { vehicleId: string }>(rows: T[], id: string, value: (row: T) => number) =>
    Math.round(rows.reduce((total, row) => (row.vehicleId === id ? total + value(row) : total), 0) * 100) / 100;

  return vehicles
    .filter((vehicle) => !filter.vehicleId || vehicle.id === filter.vehicleId)
    .map((vehicle) => {
      const fuel = sum(fuels, vehicle.id, (row) => row.amount);
      const service = sum(services, vehicle.id, (row) => row.amount);
      return {
        id: vehicle.id,
        regNo: vehicle.regNo,
        makeModel: vehicle.makeModel,
        distance: sum(logs, vehicle.id, (row) => row.distance),
        litres: sum(fuels, vehicle.id, (row) => row.litres),
        fuel,
        service,
        total: Math.round((fuel + service) * 100) / 100,
      };
    });
}

export async function loadVehicleBook(companyId: string, tab: VehicleTab, filter: Filter) {
  const vehicles = await listVehicles(companyId);
  let rows: Record<string, any>[] = [];
  if (tab === "LOG") rows = await listLogs(companyId, filter);
  else if (tab === "FUEL") rows = await listFuels(companyId, filter);
  else if (tab === "SERVICE") rows = await listServices(companyId, filter);
  else if (tab === "TOTAL") rows = await expenseTotals(companyId, filter, vehicles);
  else if (filter.vehicleId) rows = await vehicleTimeline(companyId, filter);
  return { vehicles, rows };
}

/* ---------- saving ---------- */

async function mustVehicle(companyId: string, input: Input) {
  const id = str(input, "vehicleId");
  if (!id) throw new VehicleInputError("Please choose the vehicle.");
  const vehicle = await prisma.vehicle.findFirst({ where: { id, companyId, deletedAt: null }, select: { id: true } });
  if (!vehicle) throw new VehicleInputError("This vehicle was not found.");
  return vehicle.id;
}

function vehicleData(input: Input) {
  const regNo = cleanRegNo(input.regNo);
  if (regNo.length < 4 || regNo.length > 15) throw new VehicleInputError("Please write the full vehicle number.");
  const driverMobile = str(input, "driverMobile").replace(/\D/g, "");
  if (driverMobile && driverMobile.length !== 10) throw new VehicleInputError("Driver mobile must be 10 digits.");
  return {
    regNo,
    vehicleType: pick(input, "vehicleType", "the vehicle type", VEHICLE_TYPES, true),
    makeModel: str(input, "makeModel"),
    fuelType: pick(input, "fuelType", "the fuel type", FUEL_TYPES),
    ownership: pick(input, "ownership", "the ownership", OWNERSHIP_TYPES),
    driverName: str(input, "driverName"),
    driverMobile,
    purchaseDate: date(input, "purchaseDate", "Purchase date"),
    insuranceUpto: date(input, "insuranceUpto", "Insurance date"),
    pollutionUpto: date(input, "pollutionUpto", "Pollution date"),
    fitnessUpto: date(input, "fitnessUpto", "Fitness date"),
    remarks: str(input, "remarks", 1000),
    active: str(input, "active") !== "No",
  };
}

function logData(input: Input) {
  const startKm = mustNum(input, "startKm", "Start KM", MAX_KM);
  const endKm = mustNum(input, "endKm", "End KM", MAX_KM);
  if (endKm < startKm) throw new VehicleInputError("End KM cannot be less than Start KM.");
  return {
    logDate: mustDate(input, "logDate", "the date"),
    driverName: str(input, "driverName"),
    fromPlace: mustStr(input, "fromPlace", "From"),
    toPlace: mustStr(input, "toPlace", "To"),
    purpose: str(input, "purpose"),
    startKm,
    endKm,
    remarks: str(input, "remarks", 1000),
  };
}

function fuelData(input: Input) {
  return {
    fuelDate: mustDate(input, "fuelDate", "the date"),
    litres: positive(mustNum(input, "litres", "Litres", 99_999), "Litres"),
    rate: positive(mustNum(input, "rate", "Rate", 99_999), "Rate"),
    amount: positive(mustNum(input, "amount", "Amount", MAX_MONEY), "Amount"),
    odometerKm: num(input, "odometerKm", "Meter reading", MAX_KM),
    pumpName: str(input, "pumpName"),
    billNo: str(input, "billNo"),
    paymentMode: pick(input, "paymentMode", "the payment mode", VEHICLE_PAYMENT_MODES),
    remarks: str(input, "remarks", 1000),
  };
}

function serviceData(input: Input) {
  return {
    serviceDate: mustDate(input, "serviceDate", "the date"),
    serviceType: pick(input, "serviceType", "the service type", SERVICE_TYPES, true),
    workshop: str(input, "workshop"),
    details: str(input, "details", 1000),
    amount: mustNum(input, "amount", "Amount", MAX_MONEY),
    odometerKm: num(input, "odometerKm", "Meter reading", MAX_KM),
    billNo: str(input, "billNo"),
    paymentMode: pick(input, "paymentMode", "the payment mode", VEHICLE_PAYMENT_MODES),
    nextDueDate: date(input, "nextDueDate", "Next due date"),
    nextDueKm: num(input, "nextDueKm", "Next due KM", MAX_KM),
  };
}

const NOT_FOUND = "This entry was not found. Please refresh the page.";

export async function saveVehicleEntry(
  companyId: string,
  userId: string | null,
  kind: VehicleEntryKind,
  id: string | null,
  input: Input,
) {
  const where = { id: id || "", companyId, deletedAt: null };
  let savedId = id;
  let changed = 1;

  if (kind === "VEHICLE") {
    const data = vehicleData(input);
    const same = await prisma.vehicle.findFirst({
      where: { companyId, regNo: data.regNo, deletedAt: null, ...(id ? { NOT: { id } } : {}) },
      select: { id: true },
    });
    if (same) throw new VehicleInputError(`${data.regNo} is already in the list.`);
    if (id) changed = (await prisma.vehicle.updateMany({ where, data })).count;
    else savedId = (await prisma.vehicle.create({ data: { ...data, companyId } })).id;
  } else {
    const vehicleId = await mustVehicle(companyId, input);
    if (kind === "LOG") {
      const data = { ...logData(input), vehicleId };
      if (id) changed = (await prisma.vehicleLog.updateMany({ where, data })).count;
      else savedId = (await prisma.vehicleLog.create({ data: { ...data, companyId } })).id;
    } else if (kind === "FUEL") {
      const data = { ...fuelData(input), vehicleId };
      if (id) changed = (await prisma.vehicleFuel.updateMany({ where, data })).count;
      else savedId = (await prisma.vehicleFuel.create({ data: { ...data, companyId } })).id;
    } else {
      const data = { ...serviceData(input), vehicleId };
      if (id) changed = (await prisma.vehicleService.updateMany({ where, data })).count;
      else savedId = (await prisma.vehicleService.create({ data: { ...data, companyId } })).id;
    }
  }
  if (!changed) throw new VehicleInputError(NOT_FOUND);
  await audit(companyId, userId, kind, savedId as string, id ? "EDIT" : "CREATE");
}

export async function deleteVehicleEntry(companyId: string, userId: string | null, kind: VehicleEntryKind, id: string) {
  const where = { id, companyId, deletedAt: null };
  const data = { deletedAt: new Date() };
  let changed = 0;

  if (kind === "VEHICLE") {
    const used = { companyId, vehicleId: id, deletedAt: null };
    const counts = await Promise.all([
      prisma.vehicleLog.count({ where: used }),
      prisma.vehicleFuel.count({ where: used }),
      prisma.vehicleService.count({ where: used }),
    ]);
    if (counts.some(Boolean)) {
      throw new VehicleInputError("This vehicle has entries, so it cannot be deleted. Edit it and set In use to No.");
    }
    changed = (await prisma.vehicle.updateMany({ where, data })).count;
  } else if (kind === "LOG") changed = (await prisma.vehicleLog.updateMany({ where, data })).count;
  else if (kind === "FUEL") changed = (await prisma.vehicleFuel.updateMany({ where, data })).count;
  else changed = (await prisma.vehicleService.updateMany({ where, data })).count;

  if (!changed) throw new VehicleInputError(NOT_FOUND);
  await audit(companyId, userId, kind, id, "DELETE");
}

async function audit(companyId: string, userId: string | null, kind: VehicleEntryKind, entityId: string, action: string) {
  await prisma.auditLog.create({
    data: { companyId, userId, entityType: kind === "VEHICLE" ? "VEHICLE" : `VEHICLE_${kind}`, entityId, action },
  });
}
