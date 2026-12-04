import ExcelJS from "exceljs";
import { labourPaymentFooterTotals } from "@/lib/labourPaymentMath";

export type LabourPaymentExportLine = {
  personNo: number;
  fullName: string;
  designation: string;
  fromDate: string;
  toDate: string;
  workingDays: number;
  ratePerDay: number;
  amount: number;
  totalPaymentAmount: number;
  paymentDate: string;
  actualPayment: number;
  totalPaymentDone: number;
  balance: number;
  payingThrough?: string;
  paymentMode?: string;
  remarks?: string;
};

function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

/**
 * Export matches client Labour_Payment Excel formulas:
 *   H = F*G (Amount)
 *   I = H on first installment of person, else I_prev+H
 *   L = K on first installment, else L_prev+K
 *   M = I-L (Balance)
 *   Footer I/L/M = last cumulative totals
 */
export async function downloadLabourPaymentExcel({
  companyName,
  companyAddress,
  nameOfWork,
  department,
  location,
  lines,
}: {
  companyName: string;
  companyAddress?: string;
  nameOfWork?: string;
  department?: string;
  location?: string;
  lines: LabourPaymentExportLine[];
}) {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Labour Payment", {
    pageSetup: { orientation: "landscape", fitToPage: true, fitToWidth: 1 },
  });

  const lastCol = 16;
  const thin = {
    top: { style: "thin" as const },
    left: { style: "thin" as const },
    bottom: { style: "thin" as const },
    right: { style: "thin" as const },
  };
  const title = (row: number, text: string, bold = false, size = 11) => {
    sheet.mergeCells(row, 1, row, lastCol);
    const cell = sheet.getCell(row, 1);
    cell.value = text;
    cell.font = { bold, size, name: "Calibri" };
    cell.alignment = { horizontal: "center", wrapText: true };
  };

  title(1, companyName, true, 14);
  if (companyAddress) title(2, companyAddress, false, 8);
  title(3, `Name Of Work: ${nameOfWork || ""}`, false, 10);
  title(4, `Department Name : ${department || ""}`, false, 9);
  title(5, `Location: ${location || ""}`, false, 9);

  const groupRow = 6;
  sheet.getRow(groupRow).values = [
    "Employee details",
    "",
    "",
    "Period",
    "",
    "Total Billing Details",
    "",
    "",
    "",
    "Payment Details",
    "",
    "",
    "",
    "Paying Through",
    "Mode of Payment",
    "Remarks",
  ];
  sheet.mergeCells(groupRow, 1, groupRow, 3);
  sheet.mergeCells(groupRow, 4, groupRow, 5);
  sheet.mergeCells(groupRow, 6, groupRow, 9);
  sheet.mergeCells(groupRow, 10, groupRow, 13);
  for (const col of [14, 15, 16]) {
    sheet.mergeCells(groupRow, col, groupRow + 1, col);
  }
  sheet.getRow(groupRow).eachCell((cell) => {
    cell.font = { bold: true, size: 9, name: "Calibri" };
    cell.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFDCFCE7" } };
    cell.border = thin;
  });
  for (const col of [14, 15, 16]) {
    sheet.getCell(groupRow, col).border = thin;
    sheet.getCell(groupRow + 1, col).border = thin;
    sheet.getCell(groupRow, col).fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FFDCFCE7" },
    };
    sheet.getCell(groupRow, col).font = { bold: true, size: 9, name: "Calibri" };
    sheet.getCell(groupRow, col).alignment = { horizontal: "center", vertical: "middle", wrapText: true };
  }

  const headers = [
    "SL No.",
    "Name of Person",
    "Designation",
    "From",
    "To",
    "Working Days",
    "Rate Per Day",
    "Amount",
    "Total Payment Amount",
    "Date of Payment",
    "Actual Payment Done",
    "Total Payment Done",
    "Balance",
    "Paying Through",
    "Mode of Payment",
    "Remarks",
  ];
  const headerRow = sheet.getRow(7);
  headerRow.values = headers;
  headerRow.height = 28;
  headerRow.eachCell((cell) => {
    cell.font = { bold: true, size: 8, name: "Calibri" };
    cell.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE2E8F0" } };
    cell.border = thin;
  });

  const dataStart = 8;
  let prevPersonNo: number | null = null;
  let prevRow = 0;

  lines.forEach((line, index) => {
    const r = dataStart + index;
    const personNo = Number(line.personNo) || 1;
    const isFirstOfPerson = prevPersonNo == null || personNo !== prevPersonNo;

    const row = sheet.getRow(r);
    row.getCell(1).value = personNo;
    row.getCell(2).value = line.fullName || "";
    row.getCell(3).value = line.designation || "";
    row.getCell(4).value = line.fromDate || "";
    row.getCell(5).value = line.toDate || "";
    row.getCell(6).value = Number(line.workingDays) || 0;
    row.getCell(7).value = Number(line.ratePerDay) || 0;
    // Amount = Working Days × Rate Per Day (client: =IF($B="","",F*G))
    row.getCell(8).value = {
      formula: `IF($B${r}="","",F${r}*G${r})`,
      result: Number(line.amount) || 0,
    };
    // Total Payment Amount = Amount on first installment, else prev + Amount
    row.getCell(9).value = isFirstOfPerson
      ? { formula: `H${r}`, result: Number(line.totalPaymentAmount) || 0 }
      : {
          formula: `I${prevRow}+H${r}`,
          result: Number(line.totalPaymentAmount) || 0,
        };
    row.getCell(10).value = line.paymentDate || "";
    row.getCell(11).value = Number(line.actualPayment) || 0;
    // Total Payment Done = Actual on first, else prev + Actual
    row.getCell(12).value = isFirstOfPerson
      ? { formula: `K${r}`, result: Number(line.totalPaymentDone) || 0 }
      : {
          formula: `L${prevRow}+K${r}`,
          result: Number(line.totalPaymentDone) || 0,
        };
    // Balance = Total Payment Amount − Total Payment Done
    row.getCell(13).value = {
      formula: `I${r}-L${r}`,
      result: Number(line.balance) || 0,
    };
    row.getCell(14).value = line.payingThrough || "";
    row.getCell(15).value = line.paymentMode || "";
    row.getCell(16).value = line.remarks || "";

    row.eachCell((cell, col) => {
      cell.font = { size: 8, name: "Calibri" };
      cell.border = thin;
      cell.alignment = {
        horizontal: col === 2 || col === 3 || col >= 14 ? "left" : "center",
        vertical: "middle",
      };
      if ([7, 8, 9, 11, 12, 13].includes(col)) cell.numFmt = "#,##0.00";
    });

    prevPersonNo = personNo;
    prevRow = r;
  });

  const lastDataRow = lines.length ? dataStart + lines.length - 1 : dataStart - 1;
  const footTotals = labourPaymentFooterTotals(lines);
  const footerRowNum = lastDataRow + 1;
  const footer = sheet.getRow(footerRowNum);
  for (let c = 1; c <= 8; c++) footer.getCell(c).value = "Total =";
  // Client sheet: footer Total Payment Amount / Done / Balance from running totals.
  // One person → same as last I/L/M; several people → SUM of Amount / Actual (equals last-per-person sum).
  if (lines.length) {
    const onlyOnePerson = new Set(lines.map((l) => Number(l.personNo) || 1)).size === 1;
    if (onlyOnePerson) {
      footer.getCell(9).value = {
        formula: `I${lastDataRow}`,
        result: footTotals.totalPaymentAmount,
      };
      footer.getCell(12).value = {
        formula: `L${lastDataRow}`,
        result: footTotals.totalPaymentDone,
      };
      footer.getCell(13).value = {
        formula: `M${lastDataRow}`,
        result: footTotals.balance,
      };
    } else {
      footer.getCell(9).value = {
        formula: `SUM(H${dataStart}:H${lastDataRow})`,
        result: footTotals.totalPaymentAmount,
      };
      footer.getCell(12).value = {
        formula: `SUM(K${dataStart}:K${lastDataRow})`,
        result: footTotals.totalPaymentDone,
      };
      footer.getCell(13).value = {
        formula: `I${footerRowNum}-L${footerRowNum}`,
        result: footTotals.balance,
      };
    }
  } else {
    footer.getCell(9).value = 0;
    footer.getCell(12).value = 0;
    footer.getCell(13).value = 0;
  }

  footer.eachCell((cell) => {
    cell.font = { bold: true, size: 8, name: "Calibri" };
    cell.border = thin;
    cell.alignment = { horizontal: "center", vertical: "middle" };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFDCFCE7" } };
  });
  [9, 12, 13].forEach((c) => {
    footer.getCell(c).numFmt = "#,##0.00";
  });

  [6, 16, 12, 11, 11, 10, 11, 11, 14, 12, 12, 12, 11, 14, 12, 12].forEach((w, i) => {
    sheet.getColumn(i + 1).width = w;
  });

  const buf = await workbook.xlsx.writeBuffer();
  saveBlob(
    new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }),
    "Labour_Payment.xlsx",
  );
}
