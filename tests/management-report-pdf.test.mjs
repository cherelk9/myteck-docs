import test from "node:test";
import assert from "node:assert/strict";
import { makeManagementReportPdf } from "../lib/management-report-pdf.mjs";

const sample = {
  startDate: "2026-11-30",
  endDate: "2026-12-06",
  generatedAt: "06/12/2026 12:00",
  metrics: {
    income: 125000, expense: 45000, net: 80000, receivables: 25000,
    invoiceCount: 4, invoiceTotal: 90000, invoicePaid: 65000, invoiceBalance: 25000,
    productCount: 12, stockUnits: 84, lowStockCount: 2, debtCount: 3, stockMovements: 9
  },
  transactions: [
    { transaction_date: "2026-12-04", description: "Vente test", transaction_type: "income", amount: 12500 }
  ]
};

test("creates a styled private management report PDF", () => {
  const pdf = makeManagementReportPdf(sample);
  const content = pdf.toString("ascii");
  assert.ok(content.startsWith("%PDF-1.4\\n"));
  assert.match(content, /Rapport de gestion MyTeck Docs/);
  assert.match(content, /RECETTES ENREGISTREES/);
  assert.match(content, /DEPENSES ENREGISTREES/);
  assert.match(content, /\/Count 1/);
  assert.match(content, /startxref\\n\\d+\\n%%EOF$/);
});

test("escapes untrusted text before writing it into a PDF", () => {
  const content = makeManagementReportPdf({
    ...sample,
    transactions: [{ ...sample.transactions[0], description: "Client (test) \\\\ vente — Yaoundé" }]
  }).toString("ascii");
  assert.ok(content.includes("Client \\\\(test\\\\) \\\\\\\\ vente ? Yaounde"));
});

test("includes confidential-access notice and the selected period", () => {
  const content = makeManagementReportPdf(sample).toString("ascii");
  assert.match(content, /Document confidentiel/);
  assert.match(content, /2026-11-30 au 2026-12-06/);
});
