import { idCardFileName, type IdCardPerson } from "@/lib/idCard";

function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

async function capturePairs(root: HTMLElement) {
  const html2canvas = (await import("html2canvas")).default;
  const pairs = Array.from(root.querySelectorAll<HTMLElement>(".id-card-pair"));
  if (!pairs.length) throw new Error("No ID card is ready to print.");
  const images: { src: string; ratio: number }[] = [];
  for (const pair of pairs) {
    const canvas = await html2canvas(pair, {
      scale: 3,
      useCORS: true,
      backgroundColor: "#ffffff",
      logging: false,
    });
    images.push({ src: canvas.toDataURL("image/png"), ratio: canvas.width / canvas.height });
  }
  return images;
}

async function buildIdCardPdf(root: HTMLElement) {
  const images = await capturePairs(root);
  const jspdfMod: any = await import("jspdf");
  const jsPDF = jspdfMod.jsPDF ?? jspdfMod.default;
  const pdf = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  const pageW = pdf.internal.pageSize.getWidth();
  const pageH = pdf.internal.pageSize.getHeight();

  images.forEach((image, index) => {
    if (index > 0) pdf.addPage();
    const maxW = pageW - 20;
    const maxH = pageH - 20;
    const ratio = image.ratio || 560 / 460;
    let drawW = maxW;
    let drawH = drawW / ratio;
    if (drawH > maxH) {
      drawH = maxH;
      drawW = drawH * ratio;
    }
    const x = (pageW - drawW) / 2;
    const y = (pageH - drawH) / 2;
    pdf.addImage(image.src, "PNG", x, y, drawW, drawH);
  });

  return pdf;
}

export async function downloadIdCardsPdf(root: HTMLElement, people: IdCardPerson[]) {
  const pdf = await buildIdCardPdf(root);
  const filename =
    people.length === 1 ? idCardFileName(people[0]) : `Employee_ID_Cards_${people.length}.pdf`;
  saveBlob(pdf.output("blob"), filename);
}

export async function printIdCardsPdf(root: HTMLElement) {
  const pdf = await buildIdCardPdf(root);
  const blob = pdf.output("blob");
  const url = URL.createObjectURL(blob);
  const frame = document.createElement("iframe");
  frame.setAttribute("title", "Employee ID cards");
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
      reject(new Error("The ID card could not be opened for print."));
    }, 20000);
    frame.onload = () => {
      window.clearTimeout(timer);
      try {
        frame.contentWindow?.focus();
        frame.contentWindow?.print();
        resolve();
      } catch {
        saveBlob(blob, "Employee_ID_Cards.pdf");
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
