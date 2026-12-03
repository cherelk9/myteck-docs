import test from "node:test";
import assert from "node:assert/strict";
import { makeInvoicePdf } from "../lib/invoice-pdf.mjs";

test("creates a valid single-page PDF with invoice text", () => {
  const pdf = makeInvoicePdf(["FACTURE FAC-001", "Client : Client test", "TOTAL : 12500 FCFA"]);
  const text = pdf.toString("ascii");
  assert.ok(text.startsWith("%PDF-1.4\n"));
  assert.match(text, /\/Type \/Catalog/);
  assert.match(text, /\/Count 1/);
  assert.match(text, /FACTURE FAC-001/);
  assert.match(text, /TOTAL : 12500 FCFA/);
  assert.match(text, /startxref\n\d+\n%%EOF$/);
});

test("splits long invoices across multiple pages", () => {
  const lines = Array.from({ length: 90 }, (_, index) => "Ligne " + (index + 1));
  const text = makeInvoicePdf(lines).toString("ascii");
  assert.match(text, /\/Count 3/);
  assert.match(text, /Page 1 \/ 3/);
  assert.match(text, /Page 3 \/ 3/);
  assert.match(text, /Ligne 90/);
});

test("escapes PDF delimiters and strips unsupported glyphs", () => {
  const text = makeInvoicePdf(["Client (A) \\ Test — Yaoundé"]).toString("ascii");
  assert.ok(text.includes("Client \\(A\\) \\\\ Test ? Yaounde"));
});
