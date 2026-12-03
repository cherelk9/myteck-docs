-- Restreindre les relations entre clients, produits, factures et rappels au propriétaire connecté.
drop policy if exists "Users manage own stock movements" on public.stock_movements;
create policy "Users manage own stock movements" on public.stock_movements for all to authenticated
using ((select auth.uid()) = user_id and exists (select 1 from public.products p where p.id = product_id and p.user_id = (select auth.uid())))
with check ((select auth.uid()) = user_id and exists (select 1 from public.products p where p.id = product_id and p.user_id = (select auth.uid())));

drop policy if exists "Users manage own invoices" on public.invoices;
create policy "Users manage own invoices" on public.invoices for all to authenticated
using ((select auth.uid()) = user_id and (customer_id is null or exists (select 1 from public.customers c where c.id = customer_id and c.user_id = (select auth.uid()))))
with check ((select auth.uid()) = user_id and (customer_id is null or exists (select 1 from public.customers c where c.id = customer_id and c.user_id = (select auth.uid()))));

drop policy if exists "Users manage own invoice items" on public.invoice_items;
create policy "Users manage own invoice items" on public.invoice_items for all to authenticated
using (exists (select 1 from public.invoices i where i.id = invoice_id and i.user_id = (select auth.uid())) and (product_id is null or exists (select 1 from public.products p where p.id = product_id and p.user_id = (select auth.uid()))))
with check (exists (select 1 from public.invoices i where i.id = invoice_id and i.user_id = (select auth.uid())) and (product_id is null or exists (select 1 from public.products p where p.id = product_id and p.user_id = (select auth.uid()))));

drop policy if exists "Users manage own customer debts" on public.customer_debts;
create policy "Users manage own customer debts" on public.customer_debts for all to authenticated
using ((select auth.uid()) = user_id and (customer_id is null or exists (select 1 from public.customers c where c.id = customer_id and c.user_id = (select auth.uid()))))
with check ((select auth.uid()) = user_id and (customer_id is null or exists (select 1 from public.customers c where c.id = customer_id and c.user_id = (select auth.uid()))));

drop policy if exists "Users manage own debt reminders" on public.debt_reminders;
create policy "Users manage own debt reminders" on public.debt_reminders for all to authenticated
using ((select auth.uid()) = user_id and exists (select 1 from public.customer_debts d where d.id = debt_id and d.user_id = (select auth.uid())))
with check ((select auth.uid()) = user_id and exists (select 1 from public.customer_debts d where d.id = debt_id and d.user_id = (select auth.uid())));
