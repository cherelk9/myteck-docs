-- Fix company stock movement ownership checks.
-- The previous policy compared products.company_id to an unqualified company_id,
-- which resolved to the inner products table and did not bind the product to
-- the company_id being written on the stock_movements row.

drop policy if exists "Insert personal or admin stock movements" on public.stock_movements;

create policy "Insert personal or admin stock movements"
on public.stock_movements for insert to authenticated
with check (
  (company_id is null
    and user_id = (select auth.uid())
    and exists (
      select 1
      from public.products p
      where p.id = stock_movements.product_id
        and p.user_id = (select auth.uid())
        and p.company_id is null
    ))
  or
  (company_id is not null
    and user_id = (select auth.uid())
    and public.company_role(stock_movements.company_id) in ('owner','director')
    and exists (
      select 1
      from public.products p
      where p.id = stock_movements.product_id
        and p.company_id = stock_movements.company_id
    ))
);
