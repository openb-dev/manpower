export const EMPLOYMENT_CATEGORIES = [
  { value: "PERMANENT", label: "Permanent" },
  { value: "CONTRACTUAL", label: "Contractual" },
  { value: "SUB_CONTRACTUAL", label: "Sub-contractual" },
  { value: "OFFICE_EMPLOYEE", label: "Office Employee" },
] as const;

export const CHOOSE_CATEGORY_MESSAGE =
  "Please select Permanent, Contractual, Sub-contractual or Office Employee.";

export type EmploymentCategoryValue = (typeof EMPLOYMENT_CATEGORIES)[number]["value"];

export const WAGE_BASES = [
  { value: "DAILY", label: "Daily wage employee" },
  { value: "MONTHLY", label: "Monthly salary employee" },
] as const;

export type WageBasisValue = (typeof WAGE_BASES)[number]["value"];

export function isEmploymentCategory(value: unknown): value is EmploymentCategoryValue {
  return EMPLOYMENT_CATEGORIES.some((category) => category.value === value);
}

export function isWageBasis(value: unknown): value is WageBasisValue {
  return value === "DAILY" || value === "MONTHLY";
}

export function employmentCategoryLabel(value?: string | null) {
  return EMPLOYMENT_CATEGORIES.find((category) => category.value === value)?.label || value || "—";
}

export function wageBasisLabel(value?: string | null) {
  if (value === "DAILY") return "Daily wage employee";
  if (value === "MONTHLY") return "Monthly salary employee";
  return value || "—";
}
