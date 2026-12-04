-- MyTeck Docs — comptes vendeurs gérés par le propriétaire.
-- Ajout non destructif : les ventes historiques restent rattachées à leur auteur.

alter table public.company_memberships
  add column if not exists display_name text,
  add column if not exists phone text,
  add column if not exists login_email text,
  add column if not exists deleted_at timestamptz;

create unique index if not exists company_memberships_login_email_unique
  on public.company_memberships(login_email)
  where login_email is not null;

create index if not exists company_memberships_company_status_idx
  on public.company_memberships(company_id, active, role, created_at);

-- Un vendeur peut créer des produits dans le stock de son entreprise.
-- Il ne peut toujours pas modifier/supprimer les produits ni changer les paramètres du stock.
drop policy if exists "Create personal or admin company products" on public.products;
create policy "Create personal or company member products"
on public.products for insert to authenticated
with check (
  user_id = (select auth.uid())
  and (
    company_id is null
    or public.company_role(company_id) in ('owner','director','seller')
  )
);

-- Les factures créées à partir des ventes sont explicitement rattachées à l'entreprise.
alter table public.invoices
  add column if not exists company_id uuid references public.companies(id) on delete restrict;

create index if not exists invoices_company_date_idx
  on public.invoices(company_id, issue_date desc)
  where company_id is not null;

drop policy if exists "Company members read invoices" on public.invoices;
create policy "Company members read invoices"
on public.invoices for select to authenticated
using (
  company_id is not null
  and (
    public.company_role(company_id) in ('owner','director')
    or (public.company_role(company_id) = 'seller' and user_id = (select auth.uid()))
  )
);

drop policy if exists "Company members create invoices and quotes" on public.invoices;
create policy "Company members create invoices and quotes"
on public.invoices for insert to authenticated
with check (
  user_id = (select auth.uid())
  and company_id is not null
  and public.company_role(company_id) in ('owner','director','seller')
);

drop policy if exists "Company members update invoices and quotes" on public.invoices;
create policy "Company members update invoices and quotes"
on public.invoices for update to authenticated
using (
  company_id is not null
  and (
    public.company_role(company_id) in ('owner','director')
    or (public.company_role(company_id) = 'seller' and user_id = (select auth.uid()))
  )
)
with check (
  company_id is not null
  and (
    public.company_role(company_id) in ('owner','director')
    or (public.company_role(company_id) = 'seller' and user_id = (select auth.uid()))
  )
);

drop policy if exists "Company members read invoice items" on public.invoice_items;
create policy "Company members read invoice items"
on public.invoice_items for select to authenticated
using (
  exists (
    select 1 from public.invoices i
    where i.id = invoice_id
      and i.company_id is not null
      and (
        public.company_role(i.company_id) in ('owner','director')
        or (public.company_role(i.company_id) = 'seller' and i.user_id = (select auth.uid()))
      )
  )
);

drop policy if exists "Company members insert invoice items" on public.invoice_items;
create policy "Company members insert invoice items"
on public.invoice_items for insert to authenticated
with check (
  exists (
    select 1 from public.invoices i
    where i.id = invoice_id
      and i.company_id is not null
      and (
        public.company_role(i.company_id) in ('owner','director')
        or (public.company_role(i.company_id) = 'seller' and i.user_id = (select auth.uid()))
      )
  )
);

drop policy if exists "Company members update invoice items" on public.invoice_items;
create policy "Company members update invoice items"
on public.invoice_items for update to authenticated
using (
  exists (
    select 1 from public.invoices i
    where i.id = invoice_id
      and i.company_id is not null
      and (
        public.company_role(i.company_id) in ('owner','director')
        or (public.company_role(i.company_id) = 'seller' and i.user_id = (select auth.uid()))
      )
  )
)
with check (
  exists (
    select 1 from public.invoices i
    where i.id = invoice_id
      and i.company_id is not null
      and (
        public.company_role(i.company_id) in ('owner','director')
        or (public.company_role(i.company_id) = 'seller' and i.user_id = (select auth.uid()))
      )
  )
);

-- Les vendeurs peuvent télécharger leurs propres factures/devis ; les responsables ceux de toute l'entreprise.
drop policy if exists "Company managers read sale invoices" on public.invoices;
create policy "Company managers read sale invoices"
on public.invoices for select to authenticated
using (
  exists (
    select 1 from public.company_sales s
    where s.invoice_id = invoices.id
      and public.company_role(s.company_id) in ('owner','director')
  )
);

drop policy if exists "Company managers read sale invoice items" on public.invoice_items;
create policy "Company managers read sale invoice items"
on public.invoice_items for select to authenticated
using (
  exists (
    select 1
    from public.invoices i
    join public.company_sales s on s.invoice_id = i.id
    where i.id = invoice_items.invoice_id
      and public.company_role(s.company_id) in ('owner','director')
  )
);

create or replace function public.create_invoice_for_company_sale()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_invoice_id uuid;
begin
  if new.status <> 'completed' or new.invoice_id is not null then
    return new;
  end if;

  insert into public.invoices(
    user_id, company_id, invoice_number, document_type, status, issue_date, currency,
    subtotal, tax_total, total, paid_amount, notes
  )
  values (
    new.seller_id, new.company_id, new.sale_number, 'invoice', 'sent', new.created_at::date, 'XAF',
    new.total, 0, new.total, 0,
    'Facture générée automatiquement pour la vente ' || new.sale_number
  )
  returning id into v_invoice_id;

  insert into public.invoice_items(invoice_id, product_id, description, quantity, unit_price, tax_rate, line_total)
  select v_invoice_id, si.product_id, si.description, si.quantity, si.unit_price, 0, si.line_total
  from public.company_sale_items si
  where si.sale_id = new.id;

  update public.company_sales set invoice_id = v_invoice_id where id = new.id;

  insert into public.notifications(user_id, title, message, kind, metadata)
  values (
    new.seller_id,
    'Vente confirmée',
    'La facture ' || new.sale_number || ' a été créée. Le PDF sera archivé lorsque vous le téléchargerez depuis l’historique des ventes.',
    'sale',
    jsonb_build_object('invoice_id', v_invoice_id, 'company_sale_id', new.id, 'sale_number', new.sale_number)
  );

  return new;
end
$$;
revoke all on function public.create_invoice_for_company_sale() from public, anon, authenticated;
