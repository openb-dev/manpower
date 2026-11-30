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
};

function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

function money(value: number) {
  return Number(value || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export async function downloadLabourPaymentExcel({
  companyName,
  companyAddress,
  nameOfWork,
  department,
  location,
  remarks,
  lines,
}: {
  companyName: string;
  companyAddress?: string;
  nameOfWork?: string;
  department?: string;
  location?: string;
  remarks?: string;
  lines: LabourPaymentExportLine[];
}) {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Labour Payment", {
    pageSetup: { orientation: "landscape", fitToPage: true, fitToWidth: 1 },
  });

  const lastCol = 13;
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
  title(4, `Department Name: ${department || ""}   |   Location: ${location || ""}`, false, 9);
  if (remarks) title(5, `Remarks: ${remarks}`, false, 9);

  // Group headers
  const g = sheet.addRow([
    "Employee details",
    "",
    "",
    "Period",
    "",
    "",
    "Total Billing Details",
    "",
    "",
    "Payment Details",
    "",
    "",
    "",
  ]);
  sheet.mergeCells(6, 1, 6, 3);
  sheet.mergeCells(6, 4, 6, 6);
  sheet.mergeCells(6, 7, 6, 9);
  sheet.mergeCells(6, 10, 6, 13);
  g.eachCell((cell) => {
    cell.font = { bold: true, size: 9, name: "Calibri" };
    cell.alignment = { horizontal: "center", vertical: "middle" };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFDCFCE7" } };
    cell.border = {
      top: { style: "thin" },
      left: { style: "thin" },
      bottom: { style: "thin" },
      right: { style: "thin" },
    };
  });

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
  ];
  const headerRow = sheet.addRow(headers);
  headerRow.eachCell((cell) => {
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
  headerRow.height = 28;

  let sumAmount = 0;
  let sumDone = 0;
  let sumBalance = 0;

  lines.forEach((line) => {
    sumAmount += Number(line.amount || 0);
    // Footer in PDF uses last cumulative totals of Total Payment Amount / Done / Balance across sheet
    // Client PDF shows Total = under Total Payment Amount, Total Payment Done, Balance as last running values sum of amounts etc.
    // Looking at PDF footer: 25000, 30000, -5000 — those are the last person's final running totals OR sum of amounts and sum of actual and overall balance.
    // Amounts: 15000+5000+5000=25000, Actual: 5000+10000+15000=30000, Balance overall = 25000-30000=-5000
    // So footer = sum of Amount, sum of Actual Payment Done, and sum(Amount)-sum(Actual)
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
    ]);
    row.eachCell((cell, col) => {
      cell.font = { size: 8, name: "Calibri" };
      cell.border = {
        top: { style: "thin" },
        left: { style: "thin" },
        bottom: { style: "thin" },
        right: { style: "thin" },
      };
      cell.alignment = {
        horizontal: col === 2 || col === 3 ? "left" : "center",
        vertical: "middle",
      };
      if ([7, 8, 9, 11, 12, 13].includes(col)) {
        cell.numFmt = "#,##0.00";
      }
    });
  });

  sumBalance = Math.round((sumAmount - sumDone) * 100) / 100;

  const footer = sheet.addRow([
    "",
    "",
    "",
    "",
    "",
    "",
    "Total =",
    money(sumAmount),
    "",
    "",
    money(sumDone),
    "",
    money(sumBalance),
  ]);
  // Match PDF: Total under Total Payment Amount, Total Payment Done, Balance
  // Adjust: put totals in cols 9, 12, 13
  footer.getCell(7).value = "";
  footer.getCell(8).value = "";
  footer.getCell(9).value = sumAmount;
  footer.getCell(11).value = "";
  footer.getCell(12).value = sumDone;
  footer.getCell(13).value = sumBalance;
  footer.getCell(5).value = "Total =";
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
  [9, 12, 13].forEach((c) => {
    footer.getCell(c).numFmt = "#,##0.00";
  });

  [6, 18, 14, 11, 11, 10, 11, 11, 14, 12, 12, 12, 11].forEach((w, i) => {
    sheet.getColumn(i + 1).width = w;
  });

  const buf = await workbook.xlsx.writeBuffer();
  saveBlob(
    new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }),
    "Labour_Payment.xlsx",
  );
}
