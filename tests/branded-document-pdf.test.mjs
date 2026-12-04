import test from "node:test";
import assert from "node:assert/strict";
import { makeBrandedDocumentPdf } from "../lib/branded-document-pdf.mjs";

test("generates a branded A4 MyTeck document PDF",()=>{
  const pdf=makeBrandedDocumentPdf({title:"Rapport d’activité",content:"Première section\nUn contenu de test pour MyTeck Docs."});
  const text=pdf.toString("ascii");
  assert.ok(text.startsWith("%PDF-1.4\n"));
  assert.match(text,/\/MediaBox \[0 0 595 842\]/);
  assert.match(text,/\(MYTECK DOCS\) Tj/);
  assert.match(text,/Premiere section/);
  assert.match(text,/Genere avec MyTeck Docs/);
  assert.match(text,/startxref\n\d+\n%%EOF$/);
});

test("paginates long branded documents",()=>{
  const content=Array.from({length:120},(_,index)=>"Ligne de document "+(index+1)).join("\n");
  const text=makeBrandedDocumentPdf({title:"Document long",content}).toString("ascii");
  assert.match(text,/\/Count 3/);
  assert.match(text,/Page 3 \/ 3/);
  assert.match(text,/Ligne de document 120/);
});
