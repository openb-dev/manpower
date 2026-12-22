import { movementOrderFileName, type MovementOrderPerson } from "@/lib/movementOrder";

function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

async function captureSheet(root: HTMLElement) {
  const html2canvas = (await import("html2canvas")).default;
  const sheet = root.querySelector<HTMLElement>(".movement-order-sheet");
  if (!sheet) throw new Error("The movement order is not ready to print.");
  const canvas = await html2canvas(sheet, {
    scale: 2,
    useCORS: true,
    backgroundColor: "#ffffff",
    logging: false,
  });
  return { src: canvas.toDataURL("image/png"), ratio: canvas.width / canvas.height };
}

async function buildMovementOrderPdf(root: HTMLElement) {
  const image = await captureSheet(root);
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
  const y = (pageH - drawH) / 2;
  pdf.addImage(image.src, "PNG", x, y, drawW, drawH);
  return pdf;
}

export async function downloadMovementOrderPdf(root: HTMLElement, person: MovementOrderPerson) {
  const pdf = await buildMovementOrderPdf(root);
  saveBlob(pdf.output("blob"), movementOrderFileName(person));
}

export async function printMovementOrderPdf(root: HTMLElement) {
  const pdf = await buildMovementOrderPdf(root);
  const blob = pdf.output("blob");
  const url = URL.createObjectURL(blob);
  const frame = document.createElement("iframe");
  frame.setAttribute("title", "Movement order");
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
      reject(new Error("The movement order could not be opened for print."));
    }, 20000);
    frame.onload = () => {
      window.clearTimeout(timer);
      try {
        frame.contentWindow?.focus();
        frame.contentWindow?.print();
        resolve();
      } catch {
        saveBlob(blob, "Movement_Order.pdf");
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
