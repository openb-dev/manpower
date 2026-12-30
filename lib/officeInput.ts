import { dateOnly, isIsoDate } from "@/lib/dsr";

/** A mistake in what the user typed — safe to show on screen. */
export class OfficeInputError extends Error {}

export type Input = Record<string, unknown>;

export const MAX_MONEY = 99_999_999;

export function str(input: Input, key: string, max = 300) {
  return String(input[key] ?? "").trim().slice(0, max);
}

export function mustStr(input: Input, key: string, label: string) {
  const value = str(input, key);
  if (!value) throw new OfficeInputError(`Please fill ${label}.`);
  return value;
}

export function pick(input: Input, key: string, label: string, options: readonly string[], required = false) {
  const value = str(input, key);
  if (!value) {
    if (required) throw new OfficeInputError(`Please choose ${label}.`);
    return "";
  }
  if (!options.includes(value)) throw new OfficeInputError(`Please choose ${label} from the list.`);
  return value;
}

export function date(input: Input, key: string, label: string) {
  const value = str(input, key);
  if (!value) return null;
  if (!isIsoDate(value)) throw new OfficeInputError(`${label} is not a valid date.`);
  return dateOnly(value);
}

export function mustDate(input: Input, key: string, label: string) {
  const value = date(input, key, label);
  if (!value) throw new OfficeInputError(`Please choose ${label}.`);
  return value;
}

export function num(input: Input, key: string, label: string, max: number) {
  const raw = str(input, key).replace(/,/g, "");
  if (!raw) return null;
  const value = Number(raw);
  if (!Number.isFinite(value) || value < 0) throw new OfficeInputError(`${label} must be a number, 0 or more.`);
  if (value > max) throw new OfficeInputError(`${label} is too large. Please check it.`);
  return value;
}

export function mustNum(input: Input, key: string, label: string, max: number) {
  const value = num(input, key, label, max);
  if (value === null) throw new OfficeInputError(`Please fill ${label}.`);
  return value;
}

export function positive(value: number, label: string) {
  if (value <= 0) throw new OfficeInputError(`${label} must be more than 0.`);
  return value;
}

/** Database value to what the screen uses. */
export const day = (value: Date | null) => (value ? value.toISOString().slice(0, 10) : "");
export const n = (value: unknown) => (value === null || value === undefined ? null : Number(value));
export const round2 = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;
