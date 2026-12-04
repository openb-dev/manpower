import type { LabourPaymentExportLine } from "@/lib/downloadLabourPaymentExcel";
import { labourPaymentFooterTotals } from "@/lib/labourPaymentMath";

async function loadJsPdf() {
  const jspdfMod: any = await import("jspdf");
  const jsPDF = jspdfMod.jsPDF ?? jspdfMod.default;
  if (!jsPDF) throw new Error("PDF library did not load.");
  return jsPDF;
}

function money(value: number) {
  return Number(value || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

type PdfOpts = {
  companyName: string;
  companyAddress?: string;
  nameOfWork?: string;
  department?: string;
  location?: string;
  lines: LabourPaymentExportLine[];
};

export async function downloadLabourPaymentPdf(opts: PdfOpts) {
  const jsPDF = await loadJsPdf();
  const { companyName, companyAddress, nameOfWork, department, location, lines } = opts;

  const pdf = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  const pageW = pdf.internal.pageSize.getWidth();
  const pageH = pdf.internal.pageSize.getHeight();
  const margin = 6;
  let y = 8;

  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(13);
  pdf.text(companyName, pageW / 2, y, { align: "center" });
  y += 4.5;
  if (companyAddress) {
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(6);
    const addr = pdf.splitTextToSize(companyAddress, pageW - margin * 2);
    pdf.text(addr, pageW / 2, y, { align: "center" });
    y += addr.length * 2.3 + 1.5;
  }

  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(7.5);
  pdf.text(`Name Of Work: ${nameOfWork || ""}`, margin, y);
  y += 3.2;
  pdf.text(`Department Name : ${department || ""}`, margin, y);
  y += 3.2;
  pdf.text(`Location: ${location || ""}`, margin, y);
  y += 4.5;

  // 16 columns
  const widths = [7, 22, 18, 15, 15, 12, 13, 15, 18, 15, 16, 16, 14, 18, 16, 18];
  const markH = 5.5;
  const subH = 7.5;
  const headerH = markH + subH;

  const drawHeader = () => {
    if (y + headerH > pageH - margin) {
      pdf.addPage();
      y = margin;
    }
    const groups: { label: string; cols: number; spanFull?: boolean }[] = [
      { label: "Employee details", cols: 3 },
      { label: "Period", cols: 2 },
      // Client PDF: Working Days, Rate Per Day, Amount, Total Payment Amount
      { label: "Total Billing Details", cols: 4 },
      // Date of Payment, Actual Payment Done, Total Payment Done, Balance
      { label: "Payment Details", cols: 4 },
      { label: "Paying Through", cols: 1, spanFull: true },
      { label: "Mode of Payment", cols: 1, spanFull: true },
      { label: "Remarks", cols: 1, spanFull: true },
    ];
    let x = margin;
    let col = 0;
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(5.5);
    groups.forEach((g) => {
      const w = widths.slice(col, col + g.cols).reduce((a, b) => a + b, 0);
      if (g.spanFull) {
        pdf.rect(x, y, w, headerH);
        const linesText = pdf.splitTextToSize(g.label, w - 1);
        pdf.text(linesText, x + w / 2, y + headerH / 2, { align: "center" });
      } else {
        pdf.rect(x, y, w, markH);
        pdf.text(g.label, x + w / 2, y + 3.6, { align: "center" });
      }
      x += w;
      col += g.cols;
    });

    const subs = [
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
      "",
      "",
      "",
    ];
    x = margin;
    pdf.setFontSize(4.8);
    subs.forEach((label, i) => {
      const w = widths[i];
      if (i < 13) {
        pdf.rect(x, y + markH, w, subH);
        const linesText = pdf.splitTextToSize(label, w - 1);
        pdf.text(linesText, x + w / 2, y + markH + 2.8, { align: "center" });
      }
      x += w;
    });
    y += headerH;
  };

  drawHeader();

  const rowH = 6.5;

  lines.forEach((line) => {
    if (y + rowH > pageH - margin) {
      pdf.addPage();
      y = margin;
      drawHeader();
    }
    const cells = [
      String(line.personNo || ""),
      line.fullName || "",
      line.designation || "",
      line.fromDate || "",
      line.toDate || "",
      String(line.workingDays ?? ""),
      money(Number(line.ratePerDay || 0)),
      money(Number(line.amount || 0)),
      money(Number(line.totalPaymentAmount || 0)),
      line.paymentDate || "",
      money(Number(line.actualPayment || 0)),
      money(Number(line.totalPaymentDone || 0)),
      money(Number(line.balance || 0)),
      line.payingThrough || "",
      line.paymentMode || "",
      line.remarks || "",
    ];
    let x = margin;
    cells.forEach((cell, i) => {
      const w = widths[i];
      pdf.rect(x, y, w, rowH);
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(4.8);
      const linesText = pdf.splitTextToSize(String(cell), Math.max(w - 1, 2));
      const alignLeft = i === 1 || i === 2 || i >= 13;
      if (alignLeft) pdf.text(linesText.slice(0, 2), x + 0.3, y + 2.5);
      else pdf.text(linesText.slice(0, 2), x + w / 2, y + 2.5, { align: "center" });
      x += w;
    });
    y += rowH;
  });

  const footTotals = labourPaymentFooterTotals(lines);
  const sumAmount = footTotals.totalPaymentAmount;
  const sumDone = footTotals.totalPaymentDone;
  const sumBalance = footTotals.balance;
  if (y + rowH > pageH - margin) {
    pdf.addPage();
    y = margin;
  }
  const footRow = [
    "",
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
    money(sumBalance),
    "",
    "",
    "",
  ];
  let fx = margin;
  footRow.forEach((cell, i) => {
    const w = widths[i];
    pdf.rect(fx, y, w, rowH);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(5);
    if (cell) pdf.text(String(cell), fx + w / 2, y + 4.2, { align: "center" });
    fx += w;
  });

  pdf.save("Labour_Payment.pdf");
}
