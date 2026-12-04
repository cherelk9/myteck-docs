/**
 * PDF de rapport de gestion MyTeck Docs.
 * Génération sans dépendance externe ; les fichiers restent dans le stockage privé.
 */
function safeText(value) {
  return String(value ?? "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\x20-\x7E]/g, "?")
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");
}

function money(value) {
  return new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 }).format(Number(value) || 0).replace(/[\\u00A0\\u202F]/g, " ") + " FCFA";
}

function text(x, y, size, value, font = "F1", rgb = [0.12, 0.17, 0.27]) {
  return "BT\n/" + font + " " + size + " Tf\n" + rgb.join(" ") + " rg\n1 0 0 1 " + x + " " + y + " Tm\n(" + safeText(value) + ") Tj\nET";
}

function box(x, y, width, height, rgb) {
  return "q\n" + rgb.join(" ") + " rg\n" + x + " " + y + " " + width + " " + height + " re f\nQ";
}

export function makeManagementReportPdf(report) {
  const m = report.metrics;
  const commands = [
    box(0, 0, 595, 842, [1, 1, 1]),
    box(0, 742, 595, 100, [0.055, 0.13, 0.27]),
    box(42, 817, 34, 4, [0.16, 0.72, 0.75]),
    text(42, 790, 20, "MYTECK DOCS", "F2", [1, 1, 1]),
    text(42, 768, 10, "RAPPORT DE GESTION ET D'ACTIVITE", "F2", [0.77, 0.88, 0.96]),
    text(42, 724, 10, "Periode : " + report.startDate + " au " + report.endDate, "F2", [0.15, 0.22, 0.34]),
    text(42, 707, 8, "Genere le " + report.generatedAt, "F1", [0.38, 0.43, 0.52]),
    box(42, 625, 247, 65, [0.94, 0.97, 0.99]),
    box(306, 625, 247, 65, [0.94, 0.97, 0.99]),
    box(42, 548, 247, 65, [0.94, 0.97, 0.99]),
    box(306, 548, 247, 65, [0.94, 0.97, 0.99]),
    text(56, 670, 9, "RECETTES ENREGISTREES", "F2", [0.35, 0.42, 0.52]),
    text(56, 643, 16, money(m.income), "F2", [0.05, 0.43, 0.34]),
    text(320, 670, 9, "DEPENSES ENREGISTREES", "F2", [0.35, 0.42, 0.52]),
    text(320, 643, 16, money(m.expense), "F2", [0.65, 0.25, 0.25]),
    text(56, 593, 9, "SOLDE NET DE LA PERIODE", "F2", [0.35, 0.42, 0.52]),
    text(56, 566, 16, money(m.net), "F2", [0.055, 0.13, 0.27]),
    text(320, 593, 9, "RESTE A RECEVOIR", "F2", [0.35, 0.42, 0.52]),
    text(320, 566, 16, money(m.receivables), "F2", [0.055, 0.13, 0.27]),
    text(42, 520, 12, "ACTIVITE COMMERCIALE", "F2", [0.055, 0.13, 0.27]),
    box(42, 513, 511, 1, [0.84, 0.88, 0.92]),
    text(48, 491, 9, "Documents emis : " + m.invoiceCount + "    |    Montant : " + money(m.invoiceTotal), "F1"),
    text(48, 472, 9, "Encaisse sur factures : " + money(m.invoicePaid) + "    |    Solde factures : " + money(m.invoiceBalance), "F1"),
    text(42, 438, 12, "STOCKS ET CREANCES", "F2", [0.055, 0.13, 0.27]),
    box(42, 431, 511, 1, [0.84, 0.88, 0.92]),
    text(48, 409, 9, "Produits actifs : " + m.productCount + "    |    Unites en stock : " + m.stockUnits, "F1"),
    text(48, 390, 9, "Produits sous le seuil d'alerte : " + m.lowStockCount + "    |    Dettes clients ouvertes : " + m.debtCount, "F1"),
    text(48, 371, 9, "Mouvements de stock : " + m.stockMovements + "    |    Valeur des creances : " + money(m.receivables), "F1"),
    text(42, 337, 12, "DERNIERES OPERATIONS", "F2", [0.055, 0.13, 0.27]),
    box(42, 330, 511, 1, [0.84, 0.88, 0.92]),
    box(42, 306, 511, 20, [0.94, 0.97, 0.99]),
    text(49, 313, 8, "DATE", "F2", [0.25, 0.32, 0.42]),
    text(128, 313, 8, "LIBELLE", "F2", [0.25, 0.32, 0.42]),
    text(440, 313, 8, "TYPE", "F2", [0.25, 0.32, 0.42]),
    text(500, 313, 8, "MONTANT", "F2", [0.25, 0.32, 0.42])
  ];

  const transactions = Array.isArray(report.transactions) ? report.transactions.slice(0, 10) : [];
  let y = 288;
  if (transactions.length === 0) {
    commands.push(text(49, y, 9, "Aucune operation comptable sur cette periode.", "F1", [0.42, 0.47, 0.55]));
  } else {
    for (const item of transactions) {
      const label = String(item.description ?? "Operation").slice(0, 48);
      commands.push(text(49, y, 8, item.transaction_date, "F1", [0.35, 0.40, 0.48]));
      commands.push(text(128, y, 8, label, "F1", [0.12, 0.17, 0.27]));
      commands.push(text(440, y, 8, item.transaction_type === "income" ? "RECETTE" : "DEPENSE", "F2", item.transaction_type === "income" ? [0.05, 0.43, 0.34] : [0.65, 0.25, 0.25]));
      commands.push(text(500, y, 8, money(item.amount).replace(" FCFA", ""), "F2", [0.12, 0.17, 0.27]));
      y -= 18;
    }
  }

  commands.push(box(42, 55, 511, 1, [0.84, 0.88, 0.92]));
  commands.push(text(42, 39, 7, "Document confidentiel - acces reserve au compte autorise dans MyTeck Docs.", "F1", [0.42, 0.47, 0.55]));
  commands.push(text(465, 39, 7, "MYTECK DOCS", "F2", [0.055, 0.13, 0.27]));

  const stream = Buffer.from(commands.join("\n"), "ascii");
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>",
    "<< /Length " + stream.length + " >>\nstream\n" + stream.toString("ascii") + "\nendstream",
    "<< /Title (Rapport de gestion MyTeck Docs) /Author (MyTeck Docs) /Subject (Rapport confidentiel d'activite) >>"
  ];
  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  objects.forEach((object, index) => {
    offsets.push(Buffer.byteLength(pdf, "ascii"));
    pdf += (index + 1) + " 0 obj\n" + object + "\nendobj\n";
  });
  const xrefOffset = Buffer.byteLength(pdf, "ascii");
  pdf += "xref\n0 " + (objects.length + 1) + "\n0000000000 65535 f \n";
  for (let index = 1; index < offsets.length; index++) pdf += String(offsets[index]).padStart(10, "0") + " 00000 n \n";
  pdf += "trailer\n<< /Size " + (objects.length + 1) + " /Root 1 0 R /Info 7 0 R >>\nstartxref\n" + xrefOffset + "\n%%EOF";
  return Buffer.from(pdf, "ascii");
}
