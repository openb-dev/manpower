import type { LabourAttendanceExportRow } from "@/lib/downloadLabourAttendanceExcel";
import { labourAttendanceFileStem } from "@/lib/downloadLabourAttendanceExcel";

function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

async function loadJsPdf() {
  const jspdfMod: any = await import("jspdf");
  const jsPDF = jspdfMod.jsPDF ?? jspdfMod.default;
  if (!jsPDF) throw new Error("PDF library did not load.");
  return jsPDF;
}

/** Job Description column value (client sample uses "-" when day jobs sit under dates). */
function jobColumnText(row: LabourAttendanceExportRow) {
  const own = String(row.jobDescription || "").trim();
  if (own) return own;
  return "-";
}

type PdfOpts = {
  companyName: string;
  companyAddress?: string;
  monthLabel: string;
  fromTo: { from: string; to: string };
  nameOfWork?: string;
  department?: string;
  location?: string;
  daysInMonth: number;
  rows: LabourAttendanceExportRow[];
};

function buildPdf(opts: PdfOpts) {
  return loadJsPdf().then((jsPDF) => {
    const {
      companyName,
      companyAddress,
      monthLabel,
      fromTo,
      nameOfWork,
      department,
      location,
      daysInMonth,
      rows,
    } = opts;
    const days = Array.from({ length: daysInMonth }, (_, i) => i + 1);
    const pdf = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
    const pageW = pdf.internal.pageSize.getWidth();
    const pageH = pdf.internal.pageSize.getHeight();
    const margin = 6;
    let y = 8;

    // Client header: company + address centered
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(14);
    pdf.text(companyName, pageW / 2, y, { align: "center" });
    y += 5;
    if (companyAddress) {
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(6.5);
      const addr = pdf.splitTextToSize(companyAddress, pageW - margin * 2);
      pdf.text(addr, pageW / 2, y, { align: "center" });
      y += addr.length * 2.5 + 2;
    }

    // Meta left (client format)
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(8);
    pdf.text(`Name Of Work: ${nameOfWork || ""}`, margin, y);
    y += 3.5;
    pdf.text(`Department Name : ${department || ""}`, margin, y);
    y += 3.5;
    pdf.text(`Location: ${location || ""}`, margin, y);
    y += 5;

    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(9);
    pdf.text(
      `Attendance sheet for the month of ${monthLabel} (From ${fromTo.from} To ${fromTo.to})`,
      pageW / 2,
      y,
      { align: "center" },
    );
    y += 5;

    // Client column order:
    // Sl No. | Name | Designation | wages | Job Description | Date 1..n | Total Days | Present | Absent | Total Working
    const left = [8, 22, 18, 12, 22];
    const summary = [12, 12, 12, 14];
    const leftW = left.reduce((a, b) => a + b, 0) + summary.reduce((a, b) => a + b, 0);
    const dayW = Math.max(4.2, (pageW - margin * 2 - leftW) / days.length);
    const widths = [...left, ...days.map(() => dayW), ...summary];

    const headerH = 9;
    const hasDayJobs = rows.some((r) => r.dayJobs && Object.values(r.dayJobs).some(Boolean));
    // Tall rows so job description sits vertically under each day mark (client PDF)
    const rowH = hasDayJobs ? 52 : 8;

    const drawHeader = () => {
      if (y + headerH > pageH - margin) {
        pdf.addPage();
        y = margin;
      }
      let x = margin;
      const labels = [
        "Sl No.",
        "Name",
        "Designation",
        "wages",
        "Job Description",
        ...days.map(String),
        "Total\nDays",
        "Present",
        "Absent",
        "Total\nWorking",
      ];
      // "Date" span label above day numbers
      const dateStart = margin + left.reduce((a, b) => a + b, 0);
      const dateW = dayW * days.length;
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(6);
      pdf.rect(dateStart, y, dateW, 4);
      pdf.text("Date", dateStart + dateW / 2, y + 2.8, { align: "center" });

      // Top partial for left + summary (rowspan visual)
      let hx = margin;
      left.forEach((w, i) => {
        pdf.rect(hx, y, w, headerH);
        const lines = pdf.splitTextToSize(labels[i], w - 1);
        pdf.text(lines, hx + w / 2, y + 3.2, { align: "center" });
        hx += w;
      });
      // Day number row under Date
      days.forEach((d, i) => {
        const dx = dateStart + i * dayW;
        pdf.rect(dx, y + 4, dayW, headerH - 4);
        pdf.setFontSize(5.5);
        pdf.text(String(d), dx + dayW / 2, y + 7.2, { align: "center" });
      });
      hx = dateStart + dateW;
      summary.forEach((w, i) => {
        pdf.rect(hx, y, w, headerH);
        pdf.setFontSize(5.5);
        const lines = pdf.splitTextToSize(labels[left.length + days.length + i], w - 1);
        pdf.text(lines, hx + w / 2, y + 3.2, { align: "center" });
        hx += w;
      });
      y += headerH;
    };

    drawHeader();

    let totalPresent = 0;
    let totalAbsent = 0;
    let totalWorking = 0;
    let totalDaysSum = 0;

    rows.forEach((row, i) => {
      totalPresent += Number(row.totalPresent || 0);
      totalAbsent += Number(row.totalAbsent || 0);
      totalWorking += Number(row.totalWorkingDay || 0);
      totalDaysSum += Number(row.totalDays || daysInMonth);

      if (y + rowH > pageH - margin) {
        pdf.addPage();
        y = margin;
        drawHeader();
      }

      const cells: string[] = [
        String(i + 1),
        row.fullName || "",
        row.designation || "",
        row.wagePerDay == null || row.wagePerDay === "" ? "" : String(row.wagePerDay),
        jobColumnText(row),
        ...days.map((d) => row.markCodes?.[String(d)] || ""),
        String(row.totalDays || daysInMonth),
        String(row.totalPresent || 0),
        String(row.totalAbsent || 0),
        String(row.totalWorkingDay || 0),
      ];

      let x = margin;
      cells.forEach((cell, ci) => {
        const w = widths[ci] || 8;
        pdf.rect(x, y, w, rowH);
        const isDayCol = ci >= left.length && ci < left.length + days.length;
        if (isDayCol) {
          const day = days[ci - left.length];
          const mark = String(cell || "");
          const job = row.dayJobs?.[String(day)] || "";
          pdf.setFont("helvetica", "bold");
          pdf.setFontSize(6);
          if (mark === "A") pdf.setTextColor(200, 30, 30);
          else pdf.setTextColor(0, 0, 0);
          pdf.text(mark, x + w / 2, y + 3.2, { align: "center" });
          pdf.setTextColor(0, 0, 0);
          if (job) {
            pdf.setFont("helvetica", "normal");
            pdf.setFontSize(5);
            // Vertical text under mark, reading upward (client sample)
            const tx = x + w * 0.62;
            const ty = y + rowH - 2;
            pdf.text(job, tx, ty, { angle: 90, maxWidth: rowH - 6 });
          }
        } else {
          pdf.setFont("helvetica", "normal");
          pdf.setFontSize(5.5);
          pdf.setTextColor(0, 0, 0);
          const lines = pdf.splitTextToSize(String(cell || ""), Math.max(w - 1.2, 2));
          const alignCenter = ci === 0 || ci >= left.length + days.length || ci === 3;
          if (alignCenter) {
            pdf.text(lines.slice(0, 4), x + w / 2, y + 3.5, { align: "center" });
          } else {
            pdf.text(lines.slice(0, 4), x + 0.5, y + 3.5);
          }
        }
        x += w;
      });
      y += rowH;
    });

    // Total = row
    const footH = 6.5;
    if (y + footH > pageH - margin) {
      pdf.addPage();
      y = margin;
    }
    const footCells = [
      "",
      "",
      "Total=",
      "",
      "",
      ...days.map(() => ""),
      String(totalDaysSum),
      String(totalPresent),
      String(totalAbsent),
      String(totalWorking),
    ];
    let fx = margin;
    footCells.forEach((cell, ci) => {
      const w = widths[ci] || 8;
      pdf.rect(fx, y, w, footH);
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(6);
      if (cell) pdf.text(String(cell), fx + w / 2, y + 4.2, { align: "center" });
      fx += w;
    });
    y += footH;

    return pdf;
  });
}

/** Build PDF blob URL for on-screen View (caller must revoke). */
export async function labourAttendancePdfObjectUrl(opts: PdfOpts) {
  const pdf = await buildPdf(opts);
  return URL.createObjectURL(pdf.output("blob"));
}

export async function downloadLabourAttendancePdf(opts: PdfOpts & { filename?: string }) {
  const pdf = await buildPdf(opts);
  const blob = pdf.output("blob");
  saveBlob(blob, opts.filename || `${labourAttendanceFileStem(opts.monthLabel, opts.rows)}.pdf`);
}

export async function printLabourAttendancePdf(opts: PdfOpts) {
  const pdf = await buildPdf(opts);
  const blob = pdf.output("blob");
  const url = URL.createObjectURL(blob);
  const frame = document.createElement("iframe");
  frame.style.position = "fixed";
  frame.style.right = "0";
  frame.style.bottom = "0";
  frame.style.width = "0";
  frame.style.height = "0";
  frame.style.border = "0";
  frame.src = url;
  document.body.appendChild(frame);
  await new Promise<void>((resolve) => {
    frame.onload = () => {
      try {
        frame.contentWindow?.focus();
        frame.contentWindow?.print();
      } finally {
        setTimeout(() => {
          URL.revokeObjectURL(url);
          frame.remove();
          resolve();
        }, 1000);
      }
    };
  });
}
