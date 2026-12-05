import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const catalog = JSON.parse(readFileSync(new URL("../lib/billing/plans.json", import.meta.url), "utf8"));

test("the four subscription plans expose all five billing intervals", () => {
  assert.deepEqual(catalog.plans.map((plan) => plan.code), ["classique", "vip", "premium", "premium_plus"]);
  for (const plan of catalog.plans) {
    for (const interval of ["day", "week", "month", "quarter", "year"]) {
      assert.ok(Number.isInteger(plan.prices[interval]) && plan.prices[interval] >= 100);
    }
  }
});

test("Premium Plus is 8,000 XAF monthly and 3-day trial is Premium Plus", () => {
  const premiumPlus = catalog.plans.find((plan) => plan.code === "premium_plus");
  assert.equal(premiumPlus.prices.month, 8000);
  assert.equal(catalog.trialDays, 3);
  assert.equal(catalog.trialPlan, "premium_plus");
});

test("subscription intervals map to fixed durations", () => {
  assert.deepEqual(
    Object.fromEntries(Object.entries(catalog.intervals).map(([key, value]) => [key, value.days])),
    { day: 1, week: 7, month: 30, quarter: 90, year: 365 }
  );
});
