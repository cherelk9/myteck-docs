export type ManagementReport = {
  startDate: string;
  endDate: string;
  generatedAt: string;
  metrics: {
    income: number; expense: number; net: number; receivables: number;
    invoiceCount: number; invoiceTotal: number; invoicePaid: number; invoiceBalance: number;
    productCount: number; stockUnits: number; lowStockCount: number; debtCount: number; stockMovements: number;
  };
  transactions: Array<{ transaction_date: string; description: string; transaction_type: string; amount: number }>;
};
export function makeManagementReportPdf(report: ManagementReport): Buffer;
