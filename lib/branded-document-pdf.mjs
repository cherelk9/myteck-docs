function safe(value) {
  return String(value ?? "").normalize("NFKD").replace(/[\u0300-\u036f]/g,"")
    .replace(/[^\x20-\x7E]/g,"?").replace(/\\/g,"\\\\").replace(/\(/g,"\\(").replace(/\)/g,"\\)");
}
function wrap(value,limit=105){
  const words=String(value??"").split(/\s+/);const lines=[];let line="";
  for(const word of words){if(!word){if(!line)lines.push("");continue;}if((line+" "+word).trim().length>limit&&line){lines.push(line);line=word;}else line=(line+" "+word).trim();}
  if(line)lines.push(line);return lines.length?lines:[""];
}
export function makeBrandedDocumentPdf({title,content}){
  const bodyLines=String(content??"").replace(/\r/g,"").split("\n").flatMap(line=>wrap(line,108));
  const lines=bodyLines.length?bodyLines:["Document MyTeck Docs"];
  const pageSize=54,chunks=[];
  for(let i=0;i<lines.length||i===0;i+=pageSize)chunks.push(lines.slice(i,i+pageSize));
  const objects=[];
  objects.push("<< /Type /Catalog /Pages 2 0 R >>");
  const pageIds=chunks.map((_,i)=>5+i*2);
  objects.push("<< /Type /Pages /Kids ["+pageIds.map(id=>id+" 0 R").join(" ")+"] /Count "+chunks.length+" >>");
  objects.push("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
  objects.push("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>");
  chunks.forEach((chunk,index)=>{
    const commands=[
      "q","0.035 0.20 0.27 rg","0 780 595 62 re f","Q",
      "q","0.05 0.63 0.61 rg","34 792 38 38 re f","Q",
      "BT","/F2 23 Tf","1 1 1 rg","46 803 Td","(M) Tj",
      "/F2 17 Tf","50 10 Td","(MYTECK DOCS) Tj",
      "/F1 7 Tf","0 -15 Td","(DOCUMENTS NUMERIQUES  /  ESPACE DE TRAVAIL) Tj","ET",
      "q","0.05 0.63 0.61 rg","34 770 527 2 re f","Q",
      "BT","/F2 20 Tf","0.08 0.18 0.25 rg","34 742 Td","("+safe(title||"Document MyTeck")+") Tj","ET"
    ];
    let y=710;
    chunk.forEach((line,lineIndex)=>{
      const isHeading=/^[A-ZÀ-ÖØ-Þ0-9][A-ZÀ-ÖØ-Þ0-9\s:_-]{3,}$/.test(line.trim());
      commands.push("BT",isHeading?"/F2 10 Tf":"/F1 9.5 Tf",isHeading?"0.02 0.49 0.43 rg":"0.16 0.22 0.27 rg","34 "+y+" Td","("+safe(line)+") Tj","ET");
      y-=12;
    });
    commands.push("q","0.82 0.88 0.90 RG","0.5 w","34 55 m","561 55 l","S","Q");
    commands.push("BT","/F1 7 Tf","0.40 0.47 0.50 rg","34 39 Td","("+safe("Généré avec MyTeck Docs · Page "+(index+1)+" / "+chunks.length)+") Tj","ET");
    const stream=Buffer.from(commands.join("\n"),"ascii"),pageId=5+index*2;
    objects.push("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents "+(pageId+1)+" 0 R >>");
    objects.push("<< /Length "+stream.length+" >>\nstream\n"+stream.toString("ascii")+"\nendstream");
  });
  let pdf="%PDF-1.4\n";const offsets=[0];
  objects.forEach((object,index)=>{offsets.push(Buffer.byteLength(pdf,"ascii"));pdf+=(index+1)+" 0 obj\n"+object+"\nendobj\n";});
  const xref=Buffer.byteLength(pdf,"ascii");pdf+="xref\n0 "+(objects.length+1)+"\n0000000000 65535 f \n";
  for(let i=1;i<offsets.length;i++)pdf+=String(offsets[i]).padStart(10,"0")+" 00000 n \n";
  pdf+="trailer\n<< /Size "+(objects.length+1)+" /Root 1 0 R >>\nstartxref\n"+xref+"\n%%EOF";
  return Buffer.from(pdf,"ascii");
}
