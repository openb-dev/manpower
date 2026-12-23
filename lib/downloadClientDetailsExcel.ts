import ExcelJS from "exceljs";
import { buildClientDepartments, prepareClientDetailsRows } from "@/lib/clientDetailsOrder";

function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export async function downloadClientDetailsExcel({
  companyName,
  rows,
}: {
  companyName: string;
  rows: any[];
}) {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Clients Details", {
    pageSetup: { orientation: "landscape", fitToPage: true, fitToWidth: 1 },
  });

  sheet.mergeCells("A1:M1");
  sheet.getCell("A1").value = companyName;
  sheet.getCell("A1").font = { bold: true, size: 14, name: "Calibri" };
  sheet.getCell("A1").alignment = { horizontal: "center" };

  sheet.mergeCells("A2:M2");
  sheet.getCell("A2").value = "CLIENTS DETAILS";
  sheet.getCell("A2").font = { bold: true, size: 12, name: "Calibri" };
  sheet.getCell("A2").alignment = { horizontal: "center" };

  const headers = [
    "Sl. No.",
    "Department Name",
    "Site Location / City / Town",
    "Officer Name",
    "Designation",
    "Contact Number (Official)",
    "Contact Number (Personal)",
    "WhatsApp Number",
    "Email ID (Official)",
    "Email ID (Personal)",
    "Website Link",
    "Office address",
    "Remarks",
  ];
  const headerRow = sheet.addRow(headers);
  headerRow.eachCell((cell) => {
    cell.font = { bold: true, size: 9, name: "Calibri" };
    cell.alignment = { horizontal: "center", wrapText: true, vertical: "middle" };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFD9E2F3" } };
    cell.border = {
      top: { style: "thin" },
      left: { style: "thin" },
      bottom: { style: "thin" },
      right: { style: "thin" },
    };
  });
  headerRow.height = 32;

  const thin = { style: "thin" as const };
  buildClientDepartments(prepareClientDetailsRows(rows)).forEach((department, departmentIndex) => {
    const { locations } = department;
    // Locations are numbered lists in one merged cell, separate from the officer rows beside them.
    const list = (values: string[]) =>
      locations.length > 1 ? values.map((value, i) => `${i + 1}. ${value || "-"}`).join("\n") : values[0] || "";
    const names = list(locations.map((entry) => entry.location));
    const websites = list(locations.map((entry) => entry.websiteLink));
    const addresses = list(locations.map((entry) => entry.officeAddress));
    const officers = department.officers.length ? department.officers : [undefined];
    const first = sheet.rowCount + 1;
    const textLines = (value: string, width: number) =>
      value.split("\n").reduce((sum, line) => sum + Math.max(1, Math.ceil(line.length / width)), 0);
    const needed = Math.max(textLines(names, 18), textLines(websites, 18), textLines(addresses, 28)) * 12;

    officers.forEach((officer) => {
      const r = sheet.addRow([
        departmentIndex + 1,
        department.departmentName,
        names,
        officer?.officerName || "",
        officer?.designation || "",
        officer?.contactOfficial || "",
        officer?.contactPersonal || "",
        officer?.whatsappNumber || "",
        officer?.emailOfficial || "",
        officer?.emailPersonal || "",
        websites,
        addresses,
        officer?.remarks || "",
      ]);
      r.eachCell({ includeEmpty: true }, (cell) => {
        cell.font = { size: 9, name: "Calibri" };
        cell.border = { top: thin, left: thin, bottom: thin, right: thin };
        cell.alignment = { vertical: "top", wrapText: true };
      });
      if (needed > officers.length * 15) r.height = Math.ceil(needed / officers.length);
    });

    if (officers.length > 1) {
      for (const column of [1, 2, 3, 11, 12]) sheet.mergeCells(first, column, first + officers.length - 1, column);
    }
  });

  [8, 18, 18, 16, 14, 16, 16, 14, 20, 20, 18, 28, 18].forEach((w, i) => {
    sheet.getColumn(i + 1).width = w;
  });

  const buf = await workbook.xlsx.writeBuffer();
  saveBlob(
    new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }),
    "Clients_Details.xlsx",
  );
}
