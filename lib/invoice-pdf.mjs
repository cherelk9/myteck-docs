/**
 * Branded A5 MyTeck Docs invoice PDF generator.
 * Includes a scanner-readable Code 39 verification barcode when a UUID token is supplied.
 */
function pdfSafe(value) {
  return String(value ?? "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\x20-\x7E]/g, "?").replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
}

const CODE39 = {
  "0":"nnnwwnwnn","1":"wnnwnnnnw","2":"nnwwnnnnw","3":"wnwwnnnnn","4":"nnnwwnnnw",
  "5":"wnnwwnnnn","6":"nnwwwnnnn","7":"nnnwnnwnw","8":"wnnwnnwnn","9":"nnwwnwnnn",
  "A":"wnnnnwnnw","B":"nnwnnwnnw","C":"wnwnnwnnn","D":"nnnnwwnnw","E":"wnnnwwnnn",
  "F":"nnwnwwnnn","G":"nnnnnwwnw","H":"wnnnnwwnn","I":"nnwnnwwnn","J":"nnnnwwwnn",
  "K":"wnnnnnnww","L":"nnwnnnnww","M":"wnwnnnnwn","N":"nnnnwnnww","O":"wnnnwnnwn",
  "P":"nnwnwnnwn","Q":"nnnnnnnww","R":"wnnnnnnwn","S":"nnwnnnnwn","T":"nnnnwnnwn",
  "U":"wwnnnnnnw","V":"nwwnnnnnw","W":"www nnnnnn".replace(/ /g,""),
  "X":"nwnnwnnwn","Y":"wwnnwnnnn","Z":"nwwnwnnnn","-":"nwnnnwnwn",".":"wwnnnwnnn",
  " ":"nwwnnwnnn","$":"nwnwnwnnn","/":"nwnwnnnwn","+":"nwnnnwnwn","%":"nnnwnwnwn","*":"nwnnwnwnn"
};

function barcodeCommands(token) {
  const value = String(token ?? "").toUpperCase();
  if (!value || value.length > 100 || [...value].some(char => !CODE39[char])) return [];
  const encoded = "*" + value + "*";
  const baseNarrow = 0.5, baseWide = 1.15, baseGap = 0.5;
  const baseTotal = [...encoded].reduce((sum, char) => sum + [...CODE39[char]].reduce((s, width) => s + (width === "w" ? baseWide : baseNarrow), 0) + baseGap, -baseGap);
  const scale = Math.min(1, 370 / baseTotal), narrow = baseNarrow * scale, wide = baseWide * scale, gap = baseGap * scale;
  const total = baseTotal * scale;
  let x = (420 - total) / 2;
  const y = 39, height = 29;
  const commands = ["q", "0.08 0.22 0.28 rg"];
  for (const char of encoded) {
    const pattern = CODE39[char];
    for (let index = 0; index < pattern.length; index++) {
      const width = pattern[index] === "w" ? wide : narrow;
      if (index % 2 === 0) commands.push(x.toFixed(2)+" "+y+" "+width.toFixed(2)+" "+height+" re f");
      x += width;
    }
    x += gap;
  }
  commands.push("Q");
  return commands;
}

function pageStream(lines, pageNumber, pageCount, token) {
  const commands = [
    "q", "0.035 0.20 0.27 rg", "0 535 420 60 re f", "Q",
    "q", "0.05 0.63 0.61 rg", "32 548 36 36 re f", "Q",
    "BT", "/F2 22 Tf", "1 1 1 rg", "42 558 Td", "(M) Tj",
    "/F2 18 Tf", "48 10 Td", "(MYTECK DOCS) Tj",
    "/F1 7 Tf", "0 -15 Td", "(DOCUMENTS  /  GESTION PROFESSIONNELLE) Tj", "ET",
    "q", "0.05 0.63 0.61 rg", "32 526 356 2 re f", "Q"
  ];
  let y = 508;
  for (let index = 0; index < lines.length; index++) {
    const line = lines[index];
    if (/^-{5,}$/.test(line.trim())) {
      commands.push("q","0.78 0.85 0.87 RG","0.5 w","32 "+(y-3)+" m","388 "+(y-3)+" l","S","Q");
    } else {
      const isTitle = index === 0;
      const isTotal = /^TOTAL\s*:/i.test(line.trim());
      commands.push(
        "BT",
        isTitle || isTotal ? "/F2 "+(isTitle?"14":"11")+" Tf" : "/F1 8.5 Tf",
        isTotal ? "0.02 0.49 0.43 rg" : "0.12 0.18 0.22 rg",
        "32 "+y+" Td",
        "("+pdfSafe(line)+") Tj",
        "ET"
      );
    }
    y -= index === 0 ? 17 : 11;
  }
  commands.push(
    "BT","/F1 7 Tf","0.35 0.42 0.46 rg","32 78 Td",
    "("+pdfSafe("Document emis par MyTeck Docs · Page "+pageNumber+" / "+pageCount)+") Tj","ET"
  );
  if (token && pageNumber === pageCount) {
    commands.push(...barcodeCommands(token));
    commands.push("BT","/F1 6 Tf","0.25 0.32 0.36 rg","130 28 Td","(SCANNER POUR VERIFIER LA FACTURE) Tj","ET");
  }
  return Buffer.from(commands.join("\n"), "ascii");
}

export function makeInvoicePdf(lines) {
  const safeLines = Array.isArray(lines) ? lines.map(line => String(line)) : [];
  const tokenLine = safeLines.find(line => /^Code de verification\s*:/i.test(line));
  const urlLine = safeLines.find(line => /^Lien de verification\s*:/i.test(line));
  const token = urlLine ? urlLine.split(":").slice(1).join(":").trim() : (tokenLine ? tokenLine.split(":").slice(1).join(":").trim() : "");
  const contentLines = safeLines.filter(line => !/^Code de verification\s*:/i.test(line) && !/^Lien de verification\s*:/i.test(line));
  const pageSize = 38;
  const chunks = [];
  for (let i = 0; i < contentLines.length || i === 0; i += pageSize) chunks.push(contentLines.slice(i, i + pageSize));
  const objects = [];
  objects.push("<< /Type /Catalog /Pages 2 0 R >>");
  const pageObjectIds = chunks.map((_, index) => 5 + index * 2);
  objects.push("<< /Type /Pages /Kids [" + pageObjectIds.map(id => id + " 0 R").join(" ") + "] /Count " + chunks.length + " >>");
  objects.push("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
  objects.push("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>");
  chunks.forEach((chunk, index) => {
    const pageId = 5 + index * 2, streamId = pageId + 1;
    const stream = pageStream(chunk, index + 1, chunks.length, token);
    objects.push("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 420 595] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents " + streamId + " 0 R >>");
    objects.push("<< /Length " + stream.length + " >>\nstream\n" + stream.toString("ascii") + "\nendstream");
  });
  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  objects.forEach((object, index) => { offsets.push(Buffer.byteLength(pdf, "ascii")); pdf += (index + 1) + " 0 obj\n" + object + "\nendobj\n"; });
  const xrefOffset = Buffer.byteLength(pdf, "ascii");
  pdf += "xref\n0 " + (objects.length + 1) + "\n0000000000 65535 f \n";
  for (let index = 1; index < offsets.length; index++) pdf += String(offsets[index]).padStart(10, "0") + " 00000 n \n";
  pdf += "trailer\n<< /Size " + (objects.length + 1) + " /Root 1 0 R >>\nstartxref\n" + xrefOffset + "\n%%EOF";
  return Buffer.from(pdf, "ascii");
}
