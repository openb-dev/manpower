import ExcelJS from "exceljs";

export type LabourAttendanceExportRow = {
  fullName: string;
  designation: string;
  wagePerDay?: string | number | null;
  jobDescription?: string;
  dayJobs?: Record<string, string>;
  markCodes: Record<string, string>;
  totalDays: number;
  totalPresent: number;
  totalAbsent: number;
  totalWorkingDay: number;
};

function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export function labourAttendanceFileStem(monthLabel: string, rows: LabourAttendanceExportRow[]) {
  const month = String(monthLabel || "month").replace(/[^\w\-]+/g, "_");
  if (rows.length === 1) {
    const person = String(rows[0].fullName || "person").replace(/[^\w\-]+/g, "_");
    return `Labour_Attendance_${month}_${person}`.slice(0, 80);
  }
  return `Labour_Attendance_${month}`.slice(0, 80);
}

/** Job Description column — client uses "-" when detail lives under day columns. */
function jobColumnText(row: LabourAttendanceExportRow) {
  const own = String(row.jobDescription || "").trim();
  if (own) return own;
  return "-";
}

function dayCellValue(row: LabourAttendanceExportRow, day: number) {
  const mark = row.markCodes?.[String(day)] || "";
  const job = row.dayJobs?.[String(day)] || "";
  if (mark && job) return `${mark}\n${job}`;
  return mark || job || "";
}

export async function downloadLabourAttendanceExcel({
  companyName,
  companyAddress,
  monthLabel,
  fromTo,
  nameOfWork,
  department,
  location,
  daysInMonth,
  rows,
  filename,
}: {
  companyName: string;
  companyAddress?: string;
  monthLabel: string;
  fromTo: { from: string; to: string };
  nameOfWork?: string;
  department?: string;
  location?: string;
  daysInMonth: number;
  rows: LabourAttendanceExportRow[];
  filename?: string;
}) {
  const days = Array.from({ length: daysInMonth }, (_, i) => i + 1);
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Labour Attendance", {
    pageSetup: { orientation: "landscape", fitToPage: true, fitToWidth: 1 },
  });

  // Client order: Sl, Name, Designation, wages, Job Description, days..., Total Days, Present, Absent, Total Working
  const colCount = 5 + days.length + 4;
  const title = (row: number, text: string, bold = false, size = 11) => {
    sheet.mergeCells(row, 1, row, colCount);
    const cell = sheet.getCell(row, 1);
    cell.value = text;
    cell.font = { bold, size, name: "Calibri" };
    cell.alignment = { horizontal: "center", wrapText: true };
  };

  title(1, companyName, true, 14);
  if (companyAddress) title(2, companyAddress, false, 8);
  title(3, `Name Of Work: ${nameOfWork || ""}`, false, 9);
  title(4, `Department Name : ${department || ""}`, false, 9);
  title(5, `Location: ${location || ""}`, false, 9);
  title(6, `Attendance sheet for the month of ${monthLabel} (From ${fromTo.from} To ${fromTo.to})`, true, 11);

  const headerRowNum = 7;
  const dayStartCol = 6;
  const dayEndCol = 5 + days.length;

  // Row 7: group headers (Date spans day cols)
  const group = sheet.getRow(headerRowNum);
  const groupLabels: (string | null)[] = ["Sl No.", "Name", "Designation", "wages", "Job Description"];
  for (let i = 0; i < days.length; i++) groupLabels.push(i === 0 ? "Date" : null);
  groupLabels.push("Total Days", "Present", "Absent", "Total Working");
  group.values = groupLabels;
  if (days.length > 1) {
    sheet.mergeCells(headerRowNum, dayStartCol, headerRowNum, dayEndCol);
  }
  // Merge left + summary headers down into day-number row
  for (const col of [1, 2, 3, 4, 5, dayEndCol + 1, dayEndCol + 2, dayEndCol + 3, dayEndCol + 4]) {
    sheet.mergeCells(headerRowNum, col, headerRowNum + 1, col);
  }

  const dayNumRow = sheet.getRow(headerRowNum + 1);
  days.forEach((d, i) => {
    dayNumRow.getCell(dayStartCol + i).value = d;
  });

  [group, dayNumRow].forEach((row) => {
    row.eachCell((cell) => {
      cell.font = { bold: true, size: 8, name: "Calibri" };
      cell.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE2E8F0" } };
      cell.border = {
        top: { style: "thin" },
        left: { style: "thin" },
        bottom: { style: "thin" },
        right: { style: "thin" },
      };
    });
    row.height = 20;
  });

  let totalPresent = 0;
  let totalAbsent = 0;
  let totalWorking = 0;
  let totalDaysSum = 0;

  rows.forEach((row, i) => {
    const excelRow = sheet.addRow([
      i + 1,
      row.fullName || "",
      row.designation || "",
      row.wagePerDay == null || row.wagePerDay === "" ? "" : Number(row.wagePerDay),
      jobColumnText(row),
      ...days.map((d) => dayCellValue(row, d)),
      row.totalDays || daysInMonth,
      row.totalPresent || 0,
      row.totalAbsent || 0,
      row.totalWorkingDay || 0,
    ]);
    totalPresent += Number(row.totalPresent || 0);
    totalAbsent += Number(row.totalAbsent || 0);
    totalWorking += Number(row.totalWorkingDay || 0);
    totalDaysSum += Number(row.totalDays || daysInMonth);

    const hasJobs = days.some((d) => Boolean(row.dayJobs?.[String(d)]));
    excelRow.height = hasJobs ? 60 : 18;

    excelRow.eachCell((cell, col) => {
      cell.font = { size: 8, name: "Calibri" };
      cell.border = {
        top: { style: "thin" },
        left: { style: "thin" },
        bottom: { style: "thin" },
        right: { style: "thin" },
      };
      const isDay = col >= dayStartCol && col <= dayEndCol;
      cell.alignment = {
        horizontal: col === 2 || col === 3 || col === 5 ? "left" : "center",
        vertical: isDay ? "top" : "middle",
        wrapText: true,
      };
      if (isDay && String(cell.value || "").startsWith("A")) {
        cell.font = { size: 8, name: "Calibri", color: { argb: "FFC81E1E" }, bold: true };
      }
    });
  });

  const footer = sheet.addRow([
    "",
    "",
    "Total=",
    "",
    "",
    ...days.map(() => ""),
    totalDaysSum,
    totalPresent,
    totalAbsent,
    totalWorking,
  ]);
  footer.eachCell((cell) => {
    cell.font = { bold: true, size: 8, name: "Calibri" };
    cell.border = {
      top: { style: "thin" },
      left: { style: "thin" },
      bottom: { style: "thin" },
      right: { style: "thin" },
    };
    cell.alignment = { horizontal: "center", vertical: "middle" };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFDCFCE7" } };
  });

  sheet.getColumn(1).width = 6;
  sheet.getColumn(2).width = 14;
  sheet.getColumn(3).width = 12;
  sheet.getColumn(4).width = 8;
  sheet.getColumn(5).width = 14;
  days.forEach((_, i) => {
    sheet.getColumn(dayStartCol + i).width = 5;
  });
  sheet.getColumn(dayEndCol + 1).width = 9;
  sheet.getColumn(dayEndCol + 2).width = 8;
  sheet.getColumn(dayEndCol + 3).width = 8;
  sheet.getColumn(dayEndCol + 4).width = 10;

  const buf = await workbook.xlsx.writeBuffer();
  saveBlob(
    new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }),
    filename || `${labourAttendanceFileStem(monthLabel, rows)}.xlsx`,
  );
}
