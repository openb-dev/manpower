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
    const markH = 6;
    const jobH = 46;

    const drawHeader = () => {
      if (y + headerH > pageH - margin) {
        pdf.addPage();
        y = margin;
      }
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
      const dateStart = margin + left.reduce((a, b) => a + b, 0);
      const dateW = dayW * days.length;
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(6);
      pdf.rect(dateStart, y, dateW, 4);
      pdf.text("Date", dateStart + dateW / 2, y + 2.8, { align: "center" });

      let hx = margin;
      left.forEach((w, i) => {
        pdf.rect(hx, y, w, headerH);
        const lines = pdf.splitTextToSize(labels[i], w - 1);
        pdf.text(lines, hx + w / 2, y + 3.2, { align: "center" });
        hx += w;
      });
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

      const personHasJobs = Boolean(row.dayJobs && Object.values(row.dayJobs).some(Boolean));
      const lowerH = personHasJobs ? jobH : 6;
      const fullH = markH + lowerH;

      if (y + fullH > pageH - margin) {
        pdf.addPage();
        y = margin;
        drawHeader();
      }

      const person = [
        String(i + 1),
        row.fullName || "",
        row.designation || "",
        row.wagePerDay == null || row.wagePerDay === "" ? "" : String(row.wagePerDay),
      ];
      const monthJob = jobColumnText(row);
      const marks = days.map((d) => row.markCodes?.[String(d)] || "");
      const totals = [
        String(row.totalDays || daysInMonth),
        String(row.totalPresent || 0),
        String(row.totalAbsent || 0),
        String(row.totalWorkingDay || 0),
      ];

      // Left identity cols span both mark + job rows
      let x = margin;
      person.forEach((cell, ci) => {
        const w = left[ci];
        pdf.rect(x, y, w, fullH);
        pdf.setFont("helvetica", "normal");
        pdf.setFontSize(5.5);
        pdf.setTextColor(0, 0, 0);
        const lines = pdf.splitTextToSize(cell, Math.max(w - 1.2, 2));
        if (ci === 0 || ci === 3) pdf.text(lines.slice(0, 4), x + w / 2, y + 3.5, { align: "center" });
        else pdf.text(lines.slice(0, 4), x + 0.5, y + 3.5);
        x += w;
      });

      // Job Description column: top = month note / "-", bottom = "Job Description" label
      const jobColW = left[4];
      pdf.rect(x, y, jobColW, markH);
      pdf.rect(x, y + markH, jobColW, lowerH);
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(5.5);
      pdf.text(monthJob, x + jobColW / 2, y + 4, { align: "center" });
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(5);
      pdf.text("Job Description", x + jobColW / 2, y + markH + lowerH / 2, { align: "center" });
      x += jobColW;

      // Day columns: mark on top, vertical job below
      days.forEach((day, di) => {
        const w = dayW;
        const mark = marks[di];
        const job = row.dayJobs?.[String(day)] || "";
        pdf.rect(x, y, w, markH);
        pdf.rect(x, y + markH, w, lowerH);
        pdf.setFont("helvetica", "bold");
        pdf.setFontSize(6);
        if (mark === "A") pdf.setTextColor(200, 30, 30);
        else pdf.setTextColor(0, 0, 0);
        pdf.text(mark, x + w / 2, y + 4, { align: "center" });
        pdf.setTextColor(0, 0, 0);
        if (job) {
          pdf.setFont("helvetica", "normal");
          pdf.setFontSize(5);
          pdf.text(job, x + w * 0.62, y + markH + lowerH - 1.5, {
            angle: 90,
            maxWidth: lowerH - 2,
          });
        }
        x += w;
      });

      // Summary: numbers on mark row, "-" on job row
      summary.forEach((w, si) => {
        pdf.rect(x, y, w, markH);
        pdf.rect(x, y + markH, w, lowerH);
        pdf.setFont("helvetica", "normal");
        pdf.setFontSize(5.5);
        pdf.text(totals[si], x + w / 2, y + 4, { align: "center" });
        pdf.text("-", x + w / 2, y + markH + lowerH / 2 + 1, { align: "center" });
        x += w;
      });

      y += fullH;
    });

    // Total= footer (client: label under Job Description column)
    const footH = 6.5;
    if (y + footH > pageH - margin) {
      pdf.addPage();
      y = margin;
    }
    let fx = margin;
    // empty under Sl/Name/Desig/wages
    for (let i = 0; i < 4; i++) {
      pdf.rect(fx, y, left[i], footH);
      fx += left[i];
    }
    pdf.rect(fx, y, left[4], footH);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(6);
    pdf.text("Total=", fx + left[4] / 2, y + 4.2, { align: "center" });
    fx += left[4];
    days.forEach(() => {
      pdf.rect(fx, y, dayW, footH);
      fx += dayW;
    });
    const footTotals = [String(totalDaysSum), String(totalPresent), String(totalAbsent), String(totalWorking)];
    summary.forEach((w, i) => {
      pdf.rect(fx, y, w, footH);
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(6);
      pdf.text(footTotals[i], fx + w / 2, y + 4.2, { align: "center" });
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
