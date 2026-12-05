import html2canvas from "html2canvas-pro";
import jsPDF from "jspdf";

/**
 * Render a DOM element to a multi-page A4 PDF and trigger download.
 * Element should be visually rendered (not display:none). Use an off-screen
 * absolutely-positioned wrapper if you don't want it visible.
 */
export async function downloadElementAsPdf(element: HTMLElement, filename: string) {
  const canvas = await html2canvas(element, {
    scale: 2,
    useCORS: true,
    backgroundColor: "#ffffff",
    logging: false,
  });

  const pdf = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait" });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();

  const imgWidth = pageWidth;
  const imgHeight = (canvas.height * imgWidth) / canvas.width;

  const imgData = canvas.toDataURL("image/jpeg", 0.95);

  if (imgHeight <= pageHeight) {
    pdf.addImage(imgData, "JPEG", 0, 0, imgWidth, imgHeight);
  } else {
    // Multi-page: slice canvas into page-sized chunks
    const pageHeightPx = (canvas.width * pageHeight) / pageWidth;
    let renderedPx = 0;
    let first = true;
    while (renderedPx < canvas.height) {
      const sliceHeight = Math.min(pageHeightPx, canvas.height - renderedPx);
      const pageCanvas = document.createElement("canvas");
      pageCanvas.width = canvas.width;
      pageCanvas.height = sliceHeight;
      const ctx = pageCanvas.getContext("2d")!;
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, pageCanvas.width, pageCanvas.height);
      ctx.drawImage(canvas, 0, renderedPx, canvas.width, sliceHeight, 0, 0, canvas.width, sliceHeight);
      const pageImg = pageCanvas.toDataURL("image/jpeg", 0.95);
      const pageImgHeight = (sliceHeight * imgWidth) / canvas.width;
      if (!first) pdf.addPage();
      pdf.addImage(pageImg, "JPEG", 0, 0, imgWidth, pageImgHeight);
      first = false;
      renderedPx += sliceHeight;
    }
  }

  pdf.save(filename.endsWith(".pdf") ? filename : `${filename}.pdf`);
}

/**
 * Mount a React-rendered invoice into an off-screen container, wait a tick
 * for images to load, generate the PDF, then unmount.
 */
export async function downloadOffscreenPdf(
  render: (mountEl: HTMLElement) => () => void,
  filename: string,
) {
  const host = document.createElement("div");
  host.style.position = "fixed";
  host.style.left = "-10000px";
  host.style.top = "0";
  host.style.width = "800px";
  host.style.background = "#ffffff";
  document.body.appendChild(host);
  const cleanup = render(host);
  // wait for images
  await new Promise((r) => setTimeout(r, 400));
  const imgs = Array.from(host.querySelectorAll("img"));
  await Promise.all(
    imgs.map(
      (img) =>
        new Promise<void>((res) => {
          if (img.complete) return res();
          img.addEventListener("load", () => res(), { once: true });
          img.addEventListener("error", () => res(), { once: true });
        }),
    ),
  );
  try {
    await downloadElementAsPdf(host, filename);
  } finally {
    cleanup();
    host.remove();
  }
}
