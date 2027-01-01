export type DsrTask = {
  taskName: string;
  duration: string;
  details: string;
};

/** Validation error for DSR input — safe to show directly to the user. */
export class DsrInputError extends Error {}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function text(value: unknown, max: number) {
  return String(value ?? "")
    .trim()
    .slice(0, max);
}

export function isIsoDate(value: unknown): value is string {
  if (typeof value !== "string" || !ISO_DATE.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function dateOnly(iso: string) {
  return new Date(`${iso}T00:00:00.000Z`);
}

export function digitsOnly(value: unknown) {
  return String(value ?? "").replace(/\D/g, "");
}

export function emptyDsrTask(): DsrTask {
  return { taskName: "", duration: "", details: "" };
}

export function sanitizeDsrTasks(raw: unknown): DsrTask[] {
  const list = Array.isArray(raw) ? raw : [];
  const tasks = list
    .map((item) => {
      const row = item && typeof item === "object" ? (item as Record<string, unknown>) : {};
      return {
        taskName: text(row.taskName, 200),
        duration: text(row.duration, 80),
        details: text(row.details, 2000),
      };
    })
    .filter((task) => task.taskName || task.duration || task.details);

  if (!tasks.length) throw new DsrInputError("Add at least one task.");
  for (const task of tasks) {
    if (!task.taskName) throw new DsrInputError("Write the task name.");
    if (!task.duration) throw new DsrInputError("Write the time taken to complete the task.");
    if (!task.details) throw new DsrInputError("Write the description.");
  }
  if (tasks.length > 20) throw new DsrInputError("A Daily Service Record can have up to 20 tasks.");
  return tasks;
}
