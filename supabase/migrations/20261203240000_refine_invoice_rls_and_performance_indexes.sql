-- MyTeck Docs: affiner les policies de factures et indexer les clés étrangères du nouveau module.
-- Migration additive : ne modifie ni ne supprime les données métier.

create index if not exists companies_owner_id_idx
  on public.companies(owner_id);
create index if not exists company_sale_items_product_idx
  on public.company_sale_items(product_id);
create index if not exists company_sales_cancelled_by_idx
  on public.company_sales(cancelled_by)
  where cancelled_by is not null;
create index if not exists generated_files_company_idx
  on public.generated_files(company_id)
  where company_id is not null;
create index if not exists generated_files_invoice_idx
  on public.generated_files(invoice_id)
  where invoice_id is not null;
create index if not exists invoice_items_invoice_idx
  on public.invoice_items(invoice_id);
create index if not exists invoice_items_product_idx
  on public.invoice_items(product_id)
  where product_id is not null;

-- Une seule policy SELECT sur chaque table évite l'empilement de policies permissives.
drop policy if exists "Users manage own invoices" on public.invoices;
drop policy if exists "Company managers read sale invoices" on public.invoices;

create policy "Users read own or company invoices"
on public.invoices for select to authenticated
using (
  user_id = (select auth.uid())
  or exists (
    select 1 from public.company_sales s
    where s.invoice_id = invoices.id
      and public.company_role(s.company_id) in ('owner','director')
  )
);

create policy "Users insert own invoices"
on public.invoices for insert to authenticated
with check (
  user_id = (select auth.uid())
  and (
    customer_id is null
    or exists (
      select 1 from public.customers c
      where c.id = invoices.customer_id and c.user_id = (select auth.uid())
    )
  )
);

create policy "Users update own invoices"
on public.invoices for update to authenticated
using (user_id = (select auth.uid()))
with check (
  user_id = (select auth.uid())
  and (
    customer_id is null
    or exists (
      select 1 from public.customers c
      where c.id = invoices.customer_id and c.user_id = (select auth.uid())
    )
  )
);

create policy "Users delete own invoices"
on public.invoices for delete to authenticated
using (user_id = (select auth.uid()));

drop policy if exists "Users manage own invoice items" on public.invoice_items;
drop policy if exists "Company managers read sale invoice items" on public.invoice_items;

create policy "Users read own or company invoice items"
on public.invoice_items for select to authenticated
using (
  exists (
    select 1 from public.invoices i
    where i.id = invoice_items.invoice_id
      and i.user_id = (select auth.uid())
  )
  or exists (
    select 1
    from public.invoices i
    join public.company_sales s on s.invoice_id = i.id
    where i.id = invoice_items.invoice_id
      and public.company_role(s.company_id) in ('owner','director')
  )
);

create policy "Users insert own invoice items"
on public.invoice_items for insert to authenticated
with check (
  exists (
    select 1 from public.invoices i
    where i.id = invoice_items.invoice_id
      and i.user_id = (select auth.uid())
  )
  and (
    product_id is null
    or exists (
      select 1 from public.products p
      where p.id = invoice_items.product_id and p.user_id = (select auth.uid())
    )
  )
);

create policy "Users update own invoice items"
on public.invoice_items for update to authenticated
using (
  exists (
    select 1 from public.invoices i
    where i.id = invoice_items.invoice_id and i.user_id = (select auth.uid())
  )
)
with check (
  exists (
    select 1 from public.invoices i
    where i.id = invoice_items.invoice_id and i.user_id = (select auth.uid())
  )
  and (
    product_id is null
    or exists (
      select 1 from public.products p
      where p.id = invoice_items.product_id and p.user_id = (select auth.uid())
    )
  )
);

create policy "Users delete own invoice items"
on public.invoice_items for delete to authenticated
using (
  exists (
    select 1 from public.invoices i
    where i.id = invoice_items.invoice_id and i.user_id = (select auth.uid())
  )
);
