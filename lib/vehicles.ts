export type VehicleTab = "HISTORY" | "LOG" | "FUEL" | "SERVICE" | "TOTAL";
export type VehicleEntryKind = "VEHICLE" | "LOG" | "FUEL" | "SERVICE";

export const VEHICLE_TABS: { id: VehicleTab; label: string }[] = [
  { id: "HISTORY", label: "Vehicles History" },
  { id: "LOG", label: "Log Book" },
  { id: "FUEL", label: "Fuel Expenses" },
  { id: "SERVICE", label: "Services" },
  { id: "TOTAL", label: "Total Expenses" },
];

export const VEHICLE_TYPES = ["Car", "Motorcycle / Scooter", "Van", "Pickup", "Truck", "Bus", "Ambulance", "Other"];
export const FUEL_TYPES = ["Petrol", "Diesel", "CNG", "Electric", "Other"];
export const OWNERSHIP_TYPES = ["Own", "Hired"];
export const SERVICE_TYPES = [
  "General service",
  "Repair",
  "Oil change",
  "Tyre",
  "Battery",
  "Washing",
  "Insurance",
  "Pollution (PUC)",
  "Fitness / Permit / Tax",
  "Other",
];
export const VEHICLE_PAYMENT_MODES = ["Cash", "UPI", "Online", "Card", "Credit"];

/** A mistake in what the user typed — safe to show on screen. */
export { OfficeInputError as VehicleInputError } from "@/lib/officeInput";

export function cleanRegNo(value: unknown) {
  return String(value || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
}

export function moneyText(value: unknown) {
  return `₹${Number(value || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function numberText(value: unknown, digits = 1) {
  if (value === null || value === undefined || value === "") return "—";
  return Number(value).toLocaleString("en-IN", { maximumFractionDigits: digits });
}
