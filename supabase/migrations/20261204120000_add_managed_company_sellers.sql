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

-- Le vendeur peut aussi téléverser les photos des produits qu'il ajoute à sa boutique.
drop policy if exists "Company managers upload product images" on storage.objects;
create policy "Company members upload product images"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'company-product-images'
  and (storage.foldername(name))[2] = (select auth.uid())::text
  and public.company_role((storage.foldername(name))[1]::uuid) in ('owner','director','seller')
);

-- Les vendeurs peuvent préparer des devis liés à leur entreprise.
create or replace function public.record_company_quote(
  p_company_id uuid,
  p_items jsonb,
  p_customer_name text default null,
  p_customer_phone text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_quote_id uuid;
  v_quote_number text;
  v_total numeric(14,2) := 0;
  v_item jsonb;
  v_product_id uuid;
  v_qty numeric(14,3);
  v_price numeric(14,2);
  v_name text;
  v_line numeric(14,2);
begin
  if v_user is null then raise exception 'Authentification requise'; end if;
  if coalesce(public.company_role(p_company_id), '') not in ('owner','director','seller') then
    raise exception 'Accès à cette boutique refusé';
  end if;
  if p_items is null or jsonb_typeof(p_items) is distinct from 'array'
    or jsonb_array_length(p_items) = 0 or jsonb_array_length(p_items) > 100 then
    raise exception 'Liste de produits invalide';
  end if;
  if length(coalesce(p_customer_name,'')) > 120 or length(coalesce(p_customer_phone,'')) > 40 then
    raise exception 'Informations client trop longues';
  end if;

  v_quote_number := 'DEV-' || to_char(now() at time zone 'UTC','YYYYMMDD') || '-' ||
    upper(substr(replace(gen_random_uuid()::text,'-',''),1,8));

  insert into public.invoices(
    user_id, company_id, invoice_number, document_type, status, issue_date, currency,
    subtotal, tax_total, total, paid_amount, notes
  ) values (
    v_user, p_company_id, v_quote_number, 'quote', 'draft', current_date, 'XAF',
    0, 0, 0, 0,
    concat_ws(' ; ', 'Devis créé par ' || v_user::text,
      case when nullif(trim(coalesce(p_customer_name,'')),'') is not null then 'Client : ' || trim(p_customer_name) end,
      case when nullif(trim(coalesce(p_customer_phone,'')),'') is not null then 'Téléphone : ' || trim(p_customer_phone) end)
  ) returning id into v_quote_id;

  for v_item in select value from jsonb_array_elements(p_items)
  loop
    begin
      v_product_id := (v_item->>'product_id')::uuid;
      v_qty := (v_item->>'quantity')::numeric;
    exception when others then
      raise exception 'Ligne de devis invalide';
    end;
    if v_qty is null or v_qty <= 0 then raise exception 'Quantité invalide'; end if;

    select p.name, p.sale_price into v_name, v_price
    from public.products p
    where p.id = v_product_id and p.company_id = p_company_id and p.active = true;
    if not found then raise exception 'Produit indisponible dans cette boutique'; end if;

    v_line := round(v_qty * v_price, 2);
    insert into public.invoice_items(invoice_id, product_id, description, quantity, unit_price, tax_rate, line_total)
    values (v_quote_id, v_product_id, v_name, v_qty, v_price, 0, v_line);
    v_total := v_total + v_line;
  end loop;

  update public.invoices set subtotal = v_total, total = v_total, updated_at = now()
  where id = v_quote_id;

  return jsonb_build_object('quote_id', v_quote_id, 'quote_number', v_quote_number, 'total', v_total);
end
$$;

revoke all on function public.record_company_quote(uuid,jsonb,text,text) from public, anon;
grant execute on function public.record_company_quote(uuid,jsonb,text,text) to authenticated;

-- Seul le propriétaire de la boutique peut ajouter ou réactiver des comptes membres.
create or replace function public.add_company_member(p_company_id uuid, p_user_id uuid, p_role text default 'seller')
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare v_role text;
begin
  v_role := public.company_role(p_company_id);
  if v_role <> 'owner' then raise exception 'Seul le propriétaire peut gérer les membres'; end if;
  if p_role not in ('seller','director') then raise exception 'Rôle invalide'; end if;
  if p_role = 'director' and v_role <> 'owner' then raise exception 'Seul le propriétaire peut nommer un directeur'; end if;
  if p_user_id = auth.uid() then raise exception 'Vous ne pouvez pas modifier votre propre rôle'; end if;
  if exists (select 1 from public.company_memberships m where m.company_id=p_company_id and m.user_id=p_user_id and m.role='owner') then
    raise exception 'Le rôle du propriétaire ne peut pas être modifié';
  end if;
  if p_user_id is null or not exists (select 1 from auth.users u where u.id = p_user_id) then
    raise exception 'Utilisateur introuvable';
  end if;
  insert into public.company_memberships(company_id,user_id,role,active)
  values (p_company_id,p_user_id,p_role,true)
  on conflict (company_id,user_id) do update set role=excluded.role, active=true, deleted_at=null;
end
$$;
revoke all on function public.add_company_member(uuid,uuid,text) from public, anon;
grant execute on function public.add_company_member(uuid,uuid,text) to authenticated;
