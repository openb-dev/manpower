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

function jobColumnText(row: LabourAttendanceExportRow) {
  const own = String(row.jobDescription || "").trim();
  if (own) return own;
  return "-";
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

  const group = sheet.getRow(headerRowNum);
  const groupLabels: (string | null)[] = ["Sl No.", "Name", "Designation", "wages", "Job Description"];
  for (let i = 0; i < days.length; i++) groupLabels.push(i === 0 ? "Date" : null);
  groupLabels.push("Total Days", "Present", "Absent", "Total Working");
  group.values = groupLabels;
  if (days.length > 1) {
    sheet.mergeCells(headerRowNum, dayStartCol, headerRowNum, dayEndCol);
  }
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

  const thin = {
    top: { style: "thin" as const },
    left: { style: "thin" as const },
    bottom: { style: "thin" as const },
    right: { style: "thin" as const },
  };

  let totalPresent = 0;
  let totalAbsent = 0;
  let totalWorking = 0;
  let totalDaysSum = 0;
  let excelRowNum = headerRowNum + 2;

  rows.forEach((row, i) => {
    totalPresent += Number(row.totalPresent || 0);
    totalAbsent += Number(row.totalAbsent || 0);
    totalWorking += Number(row.totalWorkingDay || 0);
    totalDaysSum += Number(row.totalDays || daysInMonth);

    const markRow = sheet.getRow(excelRowNum);
    const jobRow = sheet.getRow(excelRowNum + 1);

    // Identity cols merge across mark + job rows
    markRow.getCell(1).value = i + 1;
    markRow.getCell(2).value = row.fullName || "";
    markRow.getCell(3).value = row.designation || "";
    markRow.getCell(4).value =
      row.wagePerDay == null || row.wagePerDay === "" ? "" : Number(row.wagePerDay);
    markRow.getCell(5).value = jobColumnText(row);
    days.forEach((d, di) => {
      markRow.getCell(dayStartCol + di).value = row.markCodes?.[String(d)] || "";
    });
    markRow.getCell(dayEndCol + 1).value = row.totalDays || daysInMonth;
    markRow.getCell(dayEndCol + 2).value = row.totalPresent || 0;
    markRow.getCell(dayEndCol + 3).value = row.totalAbsent || 0;
    markRow.getCell(dayEndCol + 4).value = row.totalWorkingDay || 0;

    jobRow.getCell(5).value = "Job Description";
    days.forEach((d, di) => {
      jobRow.getCell(dayStartCol + di).value = row.dayJobs?.[String(d)] || "";
    });
    jobRow.getCell(dayEndCol + 1).value = "-";
    jobRow.getCell(dayEndCol + 2).value = "-";
    jobRow.getCell(dayEndCol + 3).value = "-";
    jobRow.getCell(dayEndCol + 4).value = "-";

    for (const col of [1, 2, 3, 4]) {
      sheet.mergeCells(excelRowNum, col, excelRowNum + 1, col);
    }

    markRow.height = 18;
    jobRow.height = 70;

    for (let col = 1; col <= colCount; col++) {
      for (const r of [markRow, jobRow]) {
        const cell = r.getCell(col);
        cell.border = thin;
        cell.font = { size: 8, name: "Calibri" };
        cell.alignment = {
          horizontal: col === 2 || col === 3 ? "left" : "center",
          vertical: "middle",
          wrapText: true,
          textRotation: r === jobRow && col >= dayStartCol && col <= dayEndCol ? 90 : 0,
        };
        if (r === markRow && col >= dayStartCol && col <= dayEndCol && String(cell.value) === "A") {
          cell.font = { size: 8, name: "Calibri", color: { argb: "FFC81E1E" }, bold: true };
        }
      }
    }

    excelRowNum += 2;
  });

  const footer = sheet.getRow(excelRowNum);
  footer.getCell(5).value = "Total=";
  footer.getCell(dayEndCol + 1).value = totalDaysSum;
  footer.getCell(dayEndCol + 2).value = totalPresent;
  footer.getCell(dayEndCol + 3).value = totalAbsent;
  footer.getCell(dayEndCol + 4).value = totalWorking;
  footer.eachCell((cell) => {
    cell.font = { bold: true, size: 8, name: "Calibri" };
    cell.border = thin;
    cell.alignment = { horizontal: "center", vertical: "middle" };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFDCFCE7" } };
  });
  for (let col = 1; col <= colCount; col++) {
    footer.getCell(col).border = thin;
  }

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
