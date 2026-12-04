import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");

test("seller administration is restricted to the active company owner", () => {
  const source = read("supabase/functions/seller-admin/index.ts");
  assert.match(source, /membership\.role !== "owner"/);
  assert.match(source, /membership\.active/);
  assert.match(source, /auth\.admin\.createUser/);
  assert.match(source, /email_confirm: true/);
  assert.match(source, /@myteck\.invalid/);
  assert.match(source, /app_metadata: \{ account_type: "company_seller"/);
  assert.match(source, /ban_duration: "876000h"/);
  assert.match(source, /Deno\.env\.get\("SUPABASE_SERVICE_ROLE_KEY"\)/);
  assert.match(source, /active: false, deleted_at:/);
  assert.doesNotMatch(source, /service_role.*NEXT_PUBLIC/i);
});

test("database migration scopes seller access and retains company history", () => {
  const sql = read("supabase/migrations/20261204120000_add_managed_company_sellers.sql");
  assert.match(sql, /company_memberships[\s\S]*add column if not exists deleted_at/);
  assert.match(sql, /company_role\(company_id\) in \('owner','director','seller'\)/);
  assert.match(sql, /record_company_quote/);
  assert.match(sql, /add_company_stock/);
  assert.match(sql, /Seul le propriétaire peut gérer les membres/);
  assert.match(sql, /create_invoice_for_company_sale/);
});

test("seller sessions are confined to the sales workspace", () => {
  const guard = read("app/access-guard.tsx");
  const layout = read("app/layout.tsx");
  assert.match(guard, /account_type !== "company_seller"/);
  assert.match(guard, /router\.replace\("\/ventes"\)/);
  assert.match(guard, /active/);
  assert.match(guard, /getSession/);
  assert.match(guard, /if \(error \|\| !membership/);
  assert.match(layout, /<AccessGuard>\{children\}<\/AccessGuard>/);
});

test("company sales workspace exposes owner seller management and quote workflows", () => {
  const page = read("app/ventes/page.tsx");
  assert.match(page, /action: "create"/);
  assert.match(page, /action: "remove"/);
  assert.match(page, /action: "reset"/);
  assert.match(page, /canAddProducts/);
  assert.match(page, /add_company_stock/);
  assert.match(page, /record_company_quote/);
  assert.match(page, /downloadQuote/);
  assert.doesNotMatch(page, /Identifiant utilisateur \(UUID\)/);
});

test("quote PDF export authenticates the caller and uses company-scoped invoice rows", () => {
  const route = read("app/api/company-quotes/[quoteId]/pdf/route.ts");
  assert.match(route, /auth\.getUser\(token\)/);
  assert.match(route, /eq\("document_type", "quote"\)/);
  assert.match(route, /company_id/);
  assert.match(route, /generated_files/);
});

test("Gestion uses the company sale transaction for company-owned stock", () => {
  const page = read("app/gestion/page.tsx");
  assert.match(page, /async function sellProduct/);
  assert.match(page, /if\(product\.company_id\)/);
  assert.match(page, /record_company_sale_v2/);
  assert.match(page, /record_personal_product_sale/);
  assert.match(page, /p_idempotency_key:crypto\.randomUUID\(\)/);
});

test("shared product details use the company sale RPC while personal products keep their own sale path", () => {
  const page = read("app/gestion/produits/[id]/page.tsx");
  assert.match(page, /if \(product\.company_id\)/);
  assert.match(page, /record_company_sale_v2/);
  assert.match(page, /record_personal_product_sale/);
  assert.doesNotMatch(page, /eq\("user_id",userData\.user\.id\)/);
  assert.match(page, /product-detail-grid/);
});

test("product image picker is cleared after a successful product creation", () => {
  const page = read("app/ventes/page.tsx");
  assert.match(page, /productImageRef = useRef/);
  assert.match(page, /productImageRef\.current\.value = ""/);
  assert.match(page, /setProductImage\(null\)/);
  const gestion = read("app/gestion/page.tsx");
  assert.match(gestion, /productImageRef=useRef/);
  assert.match(gestion, /productImageRef\.current\.value=""/);
});

test("image AI worker authenticates users and enforces a hard daily free quota", () => {
  const worker = read("cloudflare/image-ai-worker.js");
  assert.match(worker, /auth\/v1\/user/);
  assert.match(worker, /@cf\/black-forest-labs\/flux-2-klein-4b/);
  assert.match(worker, /export class ImageQuota/);
  assert.match(worker, /DAILY_IMAGE_LIMIT = 60/);
  assert.match(worker, /storage\.transaction/);
  assert.match(worker, /env\.AI\.run/);
  assert.match(worker, /ALLOWED_ORIGINS/);
});
