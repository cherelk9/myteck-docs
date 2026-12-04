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


function barcodeCommands(token) {
  const value = String(token ?? "").toUpperCase();
  if (!value || value.length > 100 || [...value].some(char => !CODE39[char])) return [];
  const encoded = "*" + value + "*";
  const baseNarrow = 0.5, baseWide = 1.15, baseGap = 0.5;
  const baseTotal = [...encoded].reduce((sum, char) => sum + [...CODE39[char]].reduce((s, width) => s + (width === "w" ? baseWide : baseNarrow), 0) + baseGap, -baseGap);
  const scale = Math.min(1, 470 / baseTotal), narrow = baseNarrow * scale, wide = baseWide * scale, gap = baseGap * scale;
  const total = baseTotal * scale;
  let x = (595 - total) / 2;
  const y = 22, height = 25;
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

function textCommand(value, x, y, size = 9, font = "F1", color = "0.15 0.21 0.29") {
  return ["BT", `/${font} ${size} Tf`, `${color} rg`, `${x} ${y} Td`, `(${pdfSafe(value)}) Tj`, "ET"];
}
function rectCommand(x,y,w,h,color) { return ["q",color+" rg",x+" "+y+" "+w+" "+h+" re f","Q"]; }
function lineCommand(x1,y1,x2,y2,color="0.88 0.91 0.94") { return ["q",color+" RG","0.7 w",x1+" "+y1+" m",x2+" "+y2+" l","S","Q"]; }
function parseAmount(value) { return Number(String(value ?? "").replace(/\s/g,"").replace(",",".").replace(/[^0-9.-]/g,"")) || 0; }
function pageStream(lines, pageNumber, pageCount, token, isLast) {
  const title = lines[0] || "DOCUMENT";
  const meta = {};
  const items = [];
  const notes = [];
  let totalLine = "";
  for (const raw of lines.slice(1)) {
    const line = String(raw).trim();
    const item = line.match(/^\d+\.\s*(.*?)\s*\|\s*([\d.,]+)\s*x\s*([\d\s.,]+?)\s*=\s*([\d\s.,]+)\s*FCFA\s*$/i);
    if (item) { items.push({name:item[1],qty:item[2],price:item[3],total:item[4]}); continue; }
    if (/^TOTAL(?:\s+ESTIMATIF)?\s*:/i.test(line)) { totalLine = line; continue; }
    if (/^-{5,}$/.test(line) || /^Document généré|^Document emis/i.test(line) || /^Code de verification|^Lien de verification/i.test(line)) continue;
    const split = line.indexOf(":");
    if (split > 0 && split < 35) meta[line.slice(0,split).trim()] = line.slice(split+1).trim();
    else if (line) notes.push(line);
  }
  const commands = [
    ...rectCommand(0,748,595,94,"0.035 0.16 0.27"),
    ...rectCommand(38,778,42,42,"0.05 0.63 0.61"),
    ...textCommand("M",51,791,23,"F2","1 1 1"),
    ...textCommand("MYTECK DOCS",94,805,17,"F2","1 1 1"),
    ...textCommand("GESTION COMMERCIALE  ·  DOCUMENT OFFICIEL",95,788,7,"F1","0.75 0.85 0.89"),
    ...textCommand(title.toUpperCase(),390,805,12,"F2","1 1 1"),
    ...textCommand("Émis depuis votre espace MyTeck",390,788,7,"F1","0.75 0.85 0.89"),
    ...rectCommand(38,744,519,2,"0.05 0.63 0.61"),
    ...textCommand(meta["Entreprise"] || "Entreprise",42,719,15,"F2","0.09 0.18 0.29"),
    ...textCommand(meta["Date"] || "",42,701,9,"F1","0.38 0.45 0.54"),
    ...rectCommand(38,602,519,78,"0.96 0.97 0.985"),
    ...lineCommand(297,614,297,668,"0.87 0.90 0.94")
  ];
  const leftKeys=["Client","Téléphone","Créé par","Préparé par"];
  const rightKeys=["Mode de paiement","Référence paiement","Montant encaissé","Reste à payer"];
  let y=662;
  for (const key of leftKeys) {
    if (meta[key]) { commands.push(...textCommand(key.toUpperCase(),52,y,6,"F2","0.49 0.56 0.65")); commands.push(...textCommand(meta[key],52,y-13,9,"F1","0.13 0.20 0.30")); y-=23; }
  }
  y=662;
  for (const key of rightKeys) {
    if (meta[key]) { commands.push(...textCommand(key.toUpperCase(),315,y,6,"F2","0.49 0.56 0.65")); commands.push(...textCommand(meta[key],315,y-13,9,"F1","0.13 0.20 0.30")); y-=23; }
  }
  commands.push(...textCommand("DÉTAIL DES ARTICLES",42,573,9,"F2","0.09 0.18 0.29"));
  commands.push(...rectCommand(38,540,519,24,"0.93 0.96 0.98"));
  commands.push(...textCommand("DÉSIGNATION",49,549,7,"F2","0.29 0.38 0.49"));
  commands.push(...textCommand("QTÉ",348,549,7,"F2","0.29 0.38 0.49"));
  commands.push(...textCommand("PRIX UNIT.",405,549,7,"F2","0.29 0.38 0.49"));
  commands.push(...textCommand("MONTANT",500,549,7,"F2","0.29 0.38 0.49"));
  let rowY=518;
  for (const item of items) {
    const name = item.name.length > 48 ? item.name.slice(0,45)+"..." : item.name;
    commands.push(...textCommand(name,49,rowY,8,"F1","0.16 0.23 0.32"));
    commands.push(...textCommand(item.qty,350,rowY,8,"F1","0.16 0.23 0.32"));
    commands.push(...textCommand(item.price,405,rowY,8,"F1","0.16 0.23 0.32"));
    commands.push(...textCommand(item.total,500,rowY,8,"F2","0.12 0.25 0.34"));
    commands.push(...lineCommand(46,rowY-10,550,rowY-10));
    rowY-=27;
  }
  if (!items.length && notes.length) {
    let noteY=510;
    for (const note of notes.slice(0,8)) { commands.push(...textCommand(note.slice(0,100),49,noteY,8,"F1","0.32 0.39 0.48")); noteY-=18; }
  }
  if (isLast) {
    const total = totalLine || "TOTAL : 0 FCFA";
    commands.push(...rectCommand(342,Math.max(115,rowY-12),215,48,"0.91 0.97 0.96"));
    commands.push(...textCommand(total.split(":")[0].trim().toUpperCase(),356,Math.max(145,rowY+5),7,"F2","0.28 0.43 0.45"));
    commands.push(...textCommand(total.split(":").slice(1).join(":").trim(),356,Math.max(126,rowY-11),14,"F2","0.02 0.48 0.42"));
    const status = meta["Statut"];
    if (status) commands.push(...textCommand("Statut : "+status,42,Math.max(120,rowY-8),8,"F2","0.36 0.43 0.52"));
    commands.push(...textCommand("Merci de votre confiance.",42,82,9,"F2","0.09 0.30 0.34"));
    commands.push(...textCommand("Document généré par MyTeck Docs · Page "+pageNumber+" / "+pageCount,42,62,7,"F1","0.48 0.55 0.63"));
    if (token) {
      commands.push(...barcodeCommands(token));
      commands.push(...textCommand("SCANNER POUR VÉRIFIER LE DOCUMENT",200,12,5,"F1","0.30 0.38 0.43"));
    }
  } else {
    commands.push(...textCommand("MyTeck Docs · Suite du document · Page "+pageNumber+" / "+pageCount,42,42,7,"F1","0.48 0.55 0.63"));
  }
  return Buffer.from(commands.join("\n"), "ascii");
}

export function makeInvoicePdf(lines) {
  const safeLines = Array.isArray(lines) ? lines.map(line => String(line)) : [];
  const tokenLine = safeLines.find(line => /^Code de verification\s*:/i.test(line));
  const urlLine = safeLines.find(line => /^Lien de verification\s*:/i.test(line));
  const token = urlLine ? urlLine.split(":").slice(1).join(":").trim() : (tokenLine ? tokenLine.split(":").slice(1).join(":").trim() : "");
  const contentLines = safeLines.filter(line => !/^Code de verification\s*:/i.test(line) && !/^Lien de verification\s*:/i.test(line));
  const itemLines = contentLines.filter(line => /^\d+\.\s.*\|.*=\s*[\d\s.,]+\s*FCFA\s*$/i.test(line));
  const nonItems = contentLines.filter(line => !/^\d+\.\s.*\|.*=\s*[\d\s.,]+\s*FCFA\s*$/i.test(line));
  const chunks = [];
  const pageSize = 14;
  for (let i=0;i<itemLines.length || i===0;i+=pageSize) chunks.push([...nonItems,...itemLines.slice(i,i+pageSize)]);
  const objects = [];
  objects.push("<< /Type /Catalog /Pages 2 0 R >>");
  const pageObjectIds = chunks.map((_,index)=>5+index*2);
  objects.push("<< /Type /Pages /Kids ["+pageObjectIds.map(id=>id+" 0 R").join(" ")+"] /Count "+chunks.length+" >>");
  objects.push("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
  objects.push("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>");
  chunks.forEach((chunk,index)=>{
    const pageId=5+index*2,streamId=pageId+1;
    const stream=pageStream(chunk,index+1,chunks.length,token,index===chunks.length-1);
    objects.push("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents "+streamId+" 0 R >>");
    objects.push("<< /Length "+stream.length+" >>\nstream\n"+stream.toString("ascii")+"\nendstream");
  });
  let pdf="%PDF-1.4\n";const offsets=[0];
  objects.forEach((object,index)=>{offsets.push(Buffer.byteLength(pdf,"ascii"));pdf+=(index+1)+" 0 obj\n"+object+"\nendobj\n";});
  const xrefOffset=Buffer.byteLength(pdf,"ascii");
  pdf+="xref\n0 "+(objects.length+1)+"\n0000000000 65535 f \n";
  for(let index=1;index<offsets.length;index++)pdf+=String(offsets[index]).padStart(10,"0")+" 00000 n \n";
  pdf+="trailer\n<< /Size "+(objects.length+1)+" /Root 1 0 R >>\nstartxref\n"+xrefOffset+"\n%%EOF";
  return Buffer.from(pdf,"ascii");
}
