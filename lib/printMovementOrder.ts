import { movementOrderFileName, type MovementOrderPerson } from "@/lib/movementOrder";

function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

/** A4 width at 96 dpi. The export is always laid out at this width, even on a phone. */
const SHEET_WIDTH = 794;

/** Copy of the sheet for export: fixed width, with form controls turned into plain text. */
function buildPaperCopy(sheet: HTMLElement) {
  const copy = sheet.cloneNode(true) as HTMLElement;
  copy.style.width = `${SHEET_WIDTH}px`;
  copy.style.maxWidth = "none";
  copy.style.boxShadow = "none";

  // cloneNode does not keep what was chosen in a <select>, so read from the live controls.
  const controls = "input, select, textarea";
  const live = sheet.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>(controls);
  copy.querySelectorAll(controls).forEach((control, index) => {
    const text = document.createElement("span");
    text.className = control.className;
    text.textContent = live[index]?.value || control.getAttribute("placeholder") || "\u00a0";
    text.style.display = "inline-block";
    text.style.fontWeight = "600";
    if (control.tagName === "TEXTAREA") text.style.whiteSpace = "pre-wrap";
    control.replaceWith(text);
  });

  // html2canvas ignores object-fit, which stretches the photo.
  copy.querySelectorAll("img").forEach((img) => {
    if (img.dataset.printKeep) return;
    const photo = document.createElement("div");
    photo.style.width = "100%";
    photo.style.height = "100%";
    photo.style.backgroundImage = `url("${img.src}")`;
    photo.style.backgroundSize = "cover";
    photo.style.backgroundPosition = "center";
    img.replaceWith(photo);
  });

  return copy;
}

async function captureSheet(root: HTMLElement, selector: string) {
  const html2canvas = (await import("html2canvas")).default;
  const sheet = root.querySelector<HTMLElement>(selector);
  if (!sheet) throw new Error("The sheet is not ready to print.");

  const holder = document.createElement("div");
  holder.style.position = "fixed";
  holder.style.left = "-10000px";
  holder.style.top = "0";
  holder.appendChild(buildPaperCopy(sheet));

  // Tailwind sets img to display:block, which makes html2canvas draw text too low.
  const textFix = document.createElement("style");
  textFix.textContent = "body > div:last-child img { display: inline-block; }";

  document.head.appendChild(textFix);
  document.body.appendChild(holder);
  try {
    const canvas = await html2canvas(holder.firstElementChild as HTMLElement, {
      scale: 2,
      useCORS: true,
      backgroundColor: "#ffffff",
      logging: false,
      windowWidth: 1024,
    });
    return { src: canvas.toDataURL("image/png"), ratio: canvas.width / canvas.height };
  } finally {
    holder.remove();
    textFix.remove();
  }
}

async function buildSheetPdf(root: HTMLElement, selector: string) {
  const image = await captureSheet(root, selector);
  const jspdfMod: any = await import("jspdf");
  const jsPDF = jspdfMod.jsPDF ?? jspdfMod.default;
  const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const pageW = pdf.internal.pageSize.getWidth();
  const pageH = pdf.internal.pageSize.getHeight();
  const maxW = pageW - 12;
  const maxH = pageH - 12;
  let drawW = maxW;
  let drawH = drawW / image.ratio;
  if (drawH > maxH) {
    drawH = maxH;
    drawW = drawH * image.ratio;
  }
  const x = (pageW - drawW) / 2;
  // Short sheets such as the payslip start near the top rather than floating mid-page.
  const y = Math.min((pageH - drawH) / 2, 10);
  pdf.addImage(image.src, "PNG", x, y, drawW, drawH, undefined, "FAST");
  return pdf;
}

export async function downloadSheetPdf(root: HTMLElement, selector: string, fileName: string) {
  const pdf = await buildSheetPdf(root, selector);
  saveBlob(pdf.output("blob"), fileName);
}

export async function downloadMovementOrderPdf(root: HTMLElement, person: MovementOrderPerson) {
  await downloadSheetPdf(root, ".movement-order-sheet", movementOrderFileName(person));
}

export async function printMovementOrderPdf(root: HTMLElement) {
  await printSheetPdf(root, ".movement-order-sheet", "Movement_Order.pdf");
}

export async function printSheetPdf(root: HTMLElement, selector: string, fileName: string) {
  const pdf = await buildSheetPdf(root, selector);
  const blob = pdf.output("blob");
  const url = URL.createObjectURL(blob);
  const frame = document.createElement("iframe");
  frame.setAttribute("title", fileName);
  frame.style.position = "fixed";
  frame.style.right = "0";
  frame.style.bottom = "0";
  frame.style.width = "0";
  frame.style.height = "0";
  frame.style.border = "0";
  document.body.appendChild(frame);
  await new Promise<void>((resolve, reject) => {
    const timer = window.setTimeout(() => {
      frame.remove();
      URL.revokeObjectURL(url);
      reject(new Error("The sheet could not be opened for print."));
    }, 20000);
    frame.onload = () => {
      window.clearTimeout(timer);
      try {
        frame.contentWindow?.focus();
        frame.contentWindow?.print();
        resolve();
      } catch {
        saveBlob(blob, fileName);
        resolve();
      }
      window.setTimeout(() => {
        frame.remove();
        URL.revokeObjectURL(url);
      }, 120000);
    };
    frame.src = url;
  });
}
