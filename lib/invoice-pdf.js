/**
 * Build a small, dependency-free, multi-page PDF invoice.
 * Text is normalized to ASCII for the built-in Helvetica/WinAnsi font.
 */
function pdfSafe(value) {
  return String(value ?? "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\x20-\x7E]/g, "?")
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");
}

function pageStream(lines, pageNumber, pageCount) {
  const commands = [
    "BT",
    "/F1 18 Tf",
    "50 790 Td",
    "(MYTECK DOCS) Tj",
    "/F1 11 Tf",
    "0 -34 Td",
    ...lines.flatMap(line => ["(" + pdfSafe(line) + ") Tj", "0 -18 Td"]),
    "/F1 8 Tf",
    "0 -8 Td",
    "(Page " + pageNumber + " / " + pageCount + ") Tj",
    "ET"
  ];
  return Buffer.from(commands.join("\n"), "ascii");
}

export function makeInvoicePdf(lines) {
  const safeLines = Array.isArray(lines) ? lines.map(line => String(line)) : [];
  const pageSize = 38;
  const chunks = [];
  for (let i = 0; i < safeLines.length || i === 0; i += pageSize) {
    chunks.push(safeLines.slice(i, i + pageSize));
  }

  const objects = [];
  objects.push("<< /Type /Catalog /Pages 2 0 R >>");
  const pageObjectIds = chunks.map((_, index) => 4 + index * 2);
  objects.push("<< /Type /Pages /Kids [" + pageObjectIds.map(id => id + " 0 R").join(" ") + "] /Count " + chunks.length + " >>");
  objects.push("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");

  chunks.forEach((chunk, index) => {
    const pageId = 4 + index * 2;
    const streamId = pageId + 1;
    const stream = pageStream(chunk, index + 1, chunks.length);
    objects.push("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents " + streamId + " 0 R >>");
    objects.push("<< /Length " + stream.length + " >>\nstream\n" + stream.toString("ascii") + "\nendstream");
  });

  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  objects.forEach((object, index) => {
    offsets.push(Buffer.byteLength(pdf, "ascii"));
    pdf += (index + 1) + " 0 obj\n" + object + "\nendobj\n";
  });
  const xrefOffset = Buffer.byteLength(pdf, "ascii");
  pdf += "xref\n0 " + (objects.length + 1) + "\n0000000000 65535 f \n";
  for (let index = 1; index < offsets.length; index++) {
    pdf += String(offsets[index]).padStart(10, "0") + " 00000 n \n";
  }
  pdf += "trailer\n<< /Size " + (objects.length + 1) + " /Root 1 0 R >>\nstartxref\n" + xrefOffset + "\n%%EOF";
  return Buffer.from(pdf, "ascii");
}
