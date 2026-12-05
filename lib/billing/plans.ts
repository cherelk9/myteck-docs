import catalog from "@/lib/billing/plans.json";

export type PlanCode = "classique" | "vip" | "premium" | "premium_plus";
export type BillingInterval = "day" | "week" | "month" | "quarter" | "year";

export const BILLING_CATALOG = catalog;
export const ADMIN_EMAILS = [
  "ongouda.cherel.lionel@gmail.com",
  "cherel.elembe@facsciences-uy1.cm"
] as const;

export function isPlanCode(value: unknown): value is PlanCode {
  return typeof value === "string" && BILLING_CATALOG.plans.some((plan) => plan.code === value);
}

export function isBillingInterval(value: unknown): value is BillingInterval {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(BILLING_CATALOG.intervals, value);
}

export function getPlanPrice(plan: PlanCode, interval: BillingInterval): number {
  const selected = BILLING_CATALOG.plans.find((item) => item.code === plan);
  return selected?.prices[interval] ?? 0;
}

export function getDurationDays(interval: BillingInterval): number {
  return BILLING_CATALOG.intervals[interval].days;
}

export function isAdminEmail(email: string | null | undefined): boolean {
  return ADMIN_EMAILS.includes((email ?? "").trim().toLowerCase() as typeof ADMIN_EMAILS[number]);
}
