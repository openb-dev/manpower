import type { ReactNode } from "react";
import { formatDateDmy } from "@/lib/applicantFormFields";
import { isMonthKey, payslipMonthLabel } from "@/lib/payslip";

export type OfficeRow = Record<string, any>;

/** One definition for the screen, the Excel file and the PDF. */
export type OfficeColumn = {
  key: string;
  label: string;
  type?: "text" | "date" | "month" | "money" | "number";
  /** Relative width in the Excel file and PDF. */
  width?: number;
  /** Screen only: replaces the plain value. */
  cell?: (row: OfficeRow) => ReactNode;
};

export type OfficeTableData = {
  title: string;
  companyName: string;
  fileName: string;
  columns: OfficeColumn[];
  rows: OfficeRow[];
  /** Total row values by column key. */
  totals?: OfficeRow;
};

export const isNumeric = (column: OfficeColumn) => column.type === "money" || column.type === "number";

export function sumOf(rows: OfficeRow[], ...keys: string[]): OfficeRow {
  return Object.fromEntries(
    keys.map((key) => [key, Math.round(rows.reduce((sum, row) => sum + Number(row[key] || 0), 0) * 100) / 100]),
  );
}

/** Plain text of a value. The built-in PDF font has no ₹ sign, so money is only the number. */
export function plainText(column: OfficeColumn, value: unknown) {
  if (value === null || value === undefined || value === "") return "";
  if (column.type === "money" && typeof value === "number") {
    return value.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  if (column.type === "number" && typeof value === "number") return value.toLocaleString("en-IN", { maximumFractionDigits: 3 });
  if (column.type === "date") return /^\d{4}-/.test(String(value)) ? formatDateDmy(String(value)) : String(value);
  if (column.type === "month") return isMonthKey(String(value)) ? payslipMonthLabel(String(value)) : String(value);
  return String(value);
}

const widthOf = (column: OfficeColumn) => column.width || (column.type === "money" ? 14 : column.type ? 12 : 18);

function saveBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName.replace(/[\\/:*?"<>|]+/g, "-");
  link.click();
  URL.revokeObjectURL(url);
}

export async function downloadOfficeExcel({ title, companyName, fileName, columns, rows, totals }: OfficeTableData) {
  const { default: ExcelJS } = await import("exceljs");
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Sheet1", {
    pageSetup: { orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0, paperSize: 9 },
  });
  const last = columns.length + 1;
  [companyName, title].forEach((value, index) => {
    sheet.mergeCells(index + 1, 1, index + 1, last);
    const cell = sheet.getCell(index + 1, 1);
    cell.value = value;
    cell.font = { bold: true, size: index ? 12 : 14, name: "Calibri" };
    cell.alignment = { horizontal: "center" };
  });

  const thin = { style: "thin" as const };
  const addRow = (values: unknown[], bold: boolean, fill?: string) => {
    const row = sheet.addRow(values);
    row.eachCell({ includeEmpty: true }, (cell, number) => {
      const column = columns[number - 2];
      cell.font = { bold, size: 10, name: "Calibri" };
      cell.border = { top: thin, left: thin, bottom: thin, right: thin };
      cell.alignment = { vertical: "top", wrapText: true, horizontal: column && isNumeric(column) ? "right" : "left" };
      if (fill) cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: fill } };
      if (column?.type === "money") cell.numFmt = "#,##,##0.00";
    });
  };
  // Numbers stay numbers, so the office can add them up in Excel.
  const cellValue = (column: OfficeColumn, value: unknown) =>
    isNumeric(column) && typeof value === "number" ? value : plainText(column, value);

  addRow(["Sl.", ...columns.map((column) => column.label)], true, "FFD9E2F3");
  rows.forEach((row, index) => addRow([index + 1, ...columns.map((column) => cellValue(column, row[column.key]))], false));
  if (totals) addRow(["", ...columns.map((column) => cellValue(column, totals[column.key]))], true, "FFF2F2F2");

  sheet.getColumn(1).width = 5;
  columns.forEach((column, index) => {
    sheet.getColumn(index + 2).width = widthOf(column);
  });
  sheet.views = [{ state: "frozen", ySplit: 3 }];

  const buffer = await workbook.xlsx.writeBuffer();
  saveBlob(
    new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }),
    `${fileName}.xlsx`,
  );
}

export async function downloadOfficePdf({ title, companyName, fileName, columns, rows, totals }: OfficeTableData) {
  const { jsPDF } = await import("jspdf");
  const pdf = new jsPDF({ unit: "mm", format: "a4", orientation: "landscape" });
  const margin = 8;
  const pageW = pdf.internal.pageSize.getWidth();
  const pageH = pdf.internal.pageSize.getHeight();
  const size = columns.length > 11 ? 6.5 : 8;
  const lineH = size * 0.42;
  const all = [5, ...columns.map(widthOf)];
  const scale = (pageW - margin * 2) / all.reduce((sum, width) => sum + width, 0);
  const widths = all.map((width) => width * scale);

  let y = margin + 4;
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(13);
  pdf.text(companyName, pageW / 2, y, { align: "center" });
  y += 6;
  pdf.setFontSize(10);
  pdf.text(title, pageW / 2, y, { align: "center" });
  y += 4;

  const drawRow = (cells: string[], bold: boolean, fill: boolean) => {
    pdf.setFont("helvetica", bold ? "bold" : "normal");
    pdf.setFontSize(size);
    const lines = cells.map((cell, index) => pdf.splitTextToSize(cell, widths[index] - 2) as string[]);
    const height = Math.max(...lines.map((item) => item.length)) * lineH + 2.4;
    if (y + height > pageH - margin) {
      pdf.addPage();
      y = margin;
      if (cells !== header) drawRow(header, true, true);
      pdf.setFont("helvetica", bold ? "bold" : "normal");
    }
    let x = margin;
    cells.forEach((_cell, index) => {
      const right = index > 0 && isNumeric(columns[index - 1]);
      pdf.setFillColor(226, 232, 240);
      pdf.rect(x, y, widths[index], height, fill ? "FD" : "S");
      pdf.text(lines[index], right ? x + widths[index] - 1 : x + 1, y + lineH + 0.6, { align: right ? "right" : "left" });
      x += widths[index];
    });
    y += height;
  };

  const header = ["Sl.", ...columns.map((column) => column.label)];
  drawRow(header, true, true);
  rows.forEach((row, index) => {
    drawRow([String(index + 1), ...columns.map((column) => plainText(column, row[column.key]))], false, false);
  });
  if (totals) drawRow(["", ...columns.map((column) => plainText(column, totals[column.key]))], true, true);

  saveBlob(pdf.output("blob"), `${fileName}.pdf`);
}
