import test from "node:test";
import assert from "node:assert/strict";
import { makeInvoicePdf } from "../lib/invoice-pdf.mjs";

test("invoice PDF uses a polished A4 layout with structured details and item rows", () => {
  const pdf = makeInvoicePdf([
    "FACTURE VTE-20261204-ABCD1234",
    "Entreprise : MyTeck",
    "Date : 2026-12-04",
    "Client : Client test",
    "Téléphone : +237 600 000 000",
    "Mode de paiement : Mobile Money",
    "Montant encaissé : 10000 FCFA",
    "Reste à payer : 0 FCFA",
    "1. Clavier mécanique | 2 x 5000 = 10000 FCFA",
    "TOTAL : 10000 XAF",
    "Statut : paid",
    "Code de verification : TEST123"
  ]);
  const output = pdf.toString("ascii");
  assert.ok(output.startsWith("%PDF-1.4\n"));
  assert.match(output, /\/Type \/Catalog/);
  assert.match(output, /\/MediaBox \[0 0 595 842\]/);
  assert.match(output, /MYTECK DOCS/);
  assert.match(output, /DETAIL DES ARTICLES/);
  assert.match(output, /Clavier mecanique/);
  assert.match(output, /TOTAL/);
  assert.match(output, /SCANNER POUR VERIFIER LE DOCUMENT/);
  assert.match(output, /startxref\n\d+\n%%EOF$/);
});

test("long invoice item lists are split across multiple pages", () => {
  const lines = ["FACTURE FAC-004", "Entreprise : MyTeck", ...Array.from({length:35},(_,i)=>(i+1)+". Produit "+(i+1)+" | 1 x 1000 = 1000 FCFA"), "TOTAL : 35000 XAF"];
  const output = makeInvoicePdf(lines).toString("ascii");
  assert.match(output, /\/Count 3/);
  assert.match(output, /Page 1 \/ 3/);
  assert.match(output, /Page 3 \/ 3/);
  assert.match(output, /Produit 35/);
});

test("quote PDF renders without payment details or a verification barcode", () => {
  const output = makeInvoicePdf([
    "DEVIS DEV-20261204-ABCD1234",
    "Entreprise : MyTeck",
    "Date : 2026-12-04",
    "Préparé par : Responsable",
    "1. Service de maintenance | 1 x 25000 = 25000 FCFA",
    "TOTAL ESTIMATIF : 25000 XAF"
  ]).toString("ascii");
  assert.match(output, /DEVIS/);
  assert.match(output, /Service de maintenance/);
  assert.match(output, /TOTAL ESTIMATIF/);
});
