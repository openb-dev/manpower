import ExcelJS from "exceljs";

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

  // 16 cols: Employee(3) Period(2) Billing(3) Payment(5) Paying Through | Mode | Remarks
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
  // Billing: Working Days, Rate Per Day, Amount, Total Payment Amount
  sheet.mergeCells(groupRow, 6, groupRow, 9);
  // Payment: Date of Payment, Actual Payment Done, Total Payment Done, Balance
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

  let sumAmount = 0;
  let sumDone = 0;

  lines.forEach((line) => {
    sumAmount += Number(line.amount || 0);
    sumDone += Number(line.actualPayment || 0);
    const row = sheet.addRow([
      line.personNo,
      line.fullName,
      line.designation,
      line.fromDate,
      line.toDate,
      line.workingDays,
      Number(line.ratePerDay || 0),
      Number(line.amount || 0),
      Number(line.totalPaymentAmount || 0),
      line.paymentDate,
      Number(line.actualPayment || 0),
      Number(line.totalPaymentDone || 0),
      Number(line.balance || 0),
      line.payingThrough || "",
      line.paymentMode || "",
      line.remarks || "",
    ]);
    row.eachCell((cell, col) => {
      cell.font = { size: 8, name: "Calibri" };
      cell.border = thin;
      cell.alignment = {
        horizontal: col === 2 || col === 3 || col >= 14 ? "left" : "center",
        vertical: "middle",
      };
      if ([7, 8, 9, 11, 12, 13].includes(col)) cell.numFmt = "#,##0.00";
    });
  });

  const sumBalance = Math.round((sumAmount - sumDone) * 100) / 100;
  const footer = sheet.addRow([
    "",
    "",
    "",
    "",
    "",
    "",
    "",
    "Total =",
    sumAmount,
    "",
    "",
    sumDone,
    sumBalance,
    "",
    "",
    "",
  ]);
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
