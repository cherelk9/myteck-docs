-- MyTeck Docs: espaces d'entreprise et ventes sur stock partagé.
-- Migration additive : les stocks personnels existants restent disponibles.
create table if not exists public.companies (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 2 and 120),
  owner_id uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now()
);

create table if not exists public.company_memberships (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('owner','director','seller')),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique(company_id, user_id)
);

alter table public.products
  add column if not exists company_id uuid references public.companies(id) on delete restrict,
  add column if not exists image_url text;

alter table public.stock_movements
  add column if not exists company_id uuid references public.companies(id) on delete restrict;

create unique index if not exists products_company_sku_unique
  on public.products(company_id, sku)
  where company_id is not null and sku is not null and sku <> '';
create index if not exists company_memberships_user_active_idx
  on public.company_memberships(user_id, active, company_id);
create unique index if not exists company_single_owner_idx
  on public.company_memberships(company_id) where role = 'owner';
create index if not exists products_company_name_idx
  on public.products(company_id, name)
  where company_id is not null;
create index if not exists stock_movements_company_date_idx
  on public.stock_movements(company_id, occurred_at desc)
  where company_id is not null;

create table if not exists public.company_sales (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete restrict,
  seller_id uuid not null references auth.users(id) on delete restrict,
  sale_number text not null,
  idempotency_key text not null check (length(idempotency_key) between 8 and 120),
  status text not null default 'completed' check (status in ('completed','cancelled')),
  total numeric(14,2) not null default 0 check (total >= 0),
  created_at timestamptz not null default now(),
  cancelled_at timestamptz,
  cancelled_by uuid references auth.users(id) on delete set null,
  unique(company_id, idempotency_key),
  unique(company_id, sale_number)
);
create index if not exists company_sales_company_date_idx
  on public.company_sales(company_id, created_at desc);
create index if not exists company_sales_seller_date_idx
  on public.company_sales(seller_id, created_at desc);

create table if not exists public.company_sale_items (
  id uuid primary key default gen_random_uuid(),
  sale_id uuid not null references public.company_sales(id) on delete restrict,
  product_id uuid not null references public.products(id) on delete restrict,
  description text not null,
  quantity numeric(14,3) not null check (quantity > 0),
  unit_price numeric(14,2) not null check (unit_price >= 0),
  line_total numeric(14,2) not null check (line_total >= 0),
  created_at timestamptz not null default now()
);
create index if not exists company_sale_items_sale_idx on public.company_sale_items(sale_id);

alter table public.companies enable row level security;
alter table public.company_memberships enable row level security;
alter table public.company_sales enable row level security;
alter table public.company_sale_items enable row level security;

create or replace function public.company_role(p_company_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select m.role
  from public.company_memberships m
  where m.company_id = p_company_id
    and m.user_id = (select auth.uid())
    and m.active = true
  limit 1
$$;

create or replace function public.is_company_member(p_company_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.company_memberships m
    where m.company_id = p_company_id
      and m.user_id = (select auth.uid())
      and m.active = true
  )
$$;

revoke all on function public.company_role(uuid) from public, anon;
revoke all on function public.is_company_member(uuid) from public, anon;
grant execute on function public.company_role(uuid) to authenticated;
grant execute on function public.is_company_member(uuid) to authenticated;

drop policy if exists "Users manage own products" on public.products;
create policy "Read personal or shared company products"
on public.products for select to authenticated
using (user_id = (select auth.uid()) or (company_id is not null and public.is_company_member(company_id)));
create policy "Create personal or admin company products"
on public.products for insert to authenticated
with check (
  user_id = (select auth.uid())
  and (company_id is null or public.company_role(company_id) in ('owner','director'))
);
create policy "Update personal or admin company products"
on public.products for update to authenticated
using (
  (company_id is null and user_id = (select auth.uid()))
  or (company_id is not null and public.company_role(company_id) in ('owner','director'))
)
with check (
  (company_id is null and user_id = (select auth.uid()))
  or (company_id is not null and public.company_role(company_id) in ('owner','director'))
);
create policy "Delete personal or admin company products"
on public.products for delete to authenticated
using (
  (company_id is null and user_id = (select auth.uid()))
  or (company_id is not null and public.company_role(company_id) in ('owner','director'))
);

drop policy if exists "Users manage own stock movements" on public.stock_movements;
create policy "Read own or authorized company stock movements"
on public.stock_movements for select to authenticated
using (
  (company_id is null and user_id = (select auth.uid()))
  or (company_id is not null and (
    public.company_role(company_id) in ('owner','director')
    or user_id = (select auth.uid())
  ))
);
create policy "Insert personal or admin stock movements"
on public.stock_movements for insert to authenticated
with check (
  (company_id is null and user_id = (select auth.uid())
    and exists (select 1 from public.products p where p.id = product_id and p.user_id = (select auth.uid()) and p.company_id is null))
  or (company_id is not null and user_id = (select auth.uid())
    and public.company_role(company_id) in ('owner','director')
    and exists (select 1 from public.products p where p.id = product_id and p.company_id = company_id))
);
create policy "No stock movement updates or deletes"
on public.stock_movements for update to authenticated using (false) with check (false);
create policy "No stock movement deletes"
on public.stock_movements for delete to authenticated using (false);

create policy "Members read their companies"
on public.companies for select to authenticated
using (public.is_company_member(id));
create or replace function public.prevent_company_owner_change()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.owner_id is distinct from old.owner_id then
    raise exception 'Le propriétaire de l’entreprise ne peut pas être modifié';
  end if;
  return new;
end
$$;
drop trigger if exists companies_owner_immutable on public.companies;
create trigger companies_owner_immutable before update on public.companies
for each row execute function public.prevent_company_owner_change();

create policy "Owners update their companies"
on public.companies for update to authenticated
using (public.company_role(id) in ('owner','director'))
with check (public.company_role(id) in ('owner','director'));
create policy "Members read memberships"
on public.company_memberships for select to authenticated
using (
  user_id = (select auth.uid())
  or public.company_role(company_id) in ('owner','director')
);
create policy "Sellers and directors read authorized sales"
on public.company_sales for select to authenticated
using (
  seller_id = (select auth.uid())
  or public.company_role(company_id) in ('owner','director')
);
create policy "Read items of authorized sales"
on public.company_sale_items for select to authenticated
using (
  exists (
    select 1 from public.company_sales s
    where s.id = sale_id
      and (s.seller_id = (select auth.uid()) or public.company_role(s.company_id) in ('owner','director'))
  )
);

-- Crée l'espace d'entreprise et rattache au stock partagé les produits personnels du créateur.
create or replace function public.create_company_workspace(p_name text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_company uuid;
begin
  if v_user is null then raise exception 'Authentification requise'; end if;
  if length(trim(coalesce(p_name,''))) < 2 or length(trim(p_name)) > 120 then
    raise exception 'Nom d’entreprise invalide';
  end if;
  insert into public.companies(name, owner_id)
  values (trim(p_name), v_user)
  returning id into v_company;

  insert into public.company_memberships(company_id, user_id, role)
  values (v_company, v_user, 'owner');

  update public.products set company_id = v_company
  where user_id = v_user and company_id is null;

  update public.stock_movements sm
  set company_id = v_company
  from public.products p
  where sm.product_id = p.id
    and sm.user_id = v_user
    and p.company_id = v_company
    and sm.company_id is null;

  return v_company;
end
$$;
revoke all on function public.create_company_workspace(text) from public, anon;
grant execute on function public.create_company_workspace(text) to authenticated;

-- L’ajout d’un vendeur se fait par son identifiant Auth, jamais par une adresse libre.
create or replace function public.add_company_member(p_company_id uuid, p_user_id uuid, p_role text default 'seller')
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare v_role text;
begin
  v_role := public.company_role(p_company_id);
  if v_role not in ('owner','director') then raise exception 'Droits insuffisants'; end if;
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
  on conflict (company_id,user_id) do update set role=excluded.role, active=true;
end
$$;
revoke all on function public.add_company_member(uuid,uuid,text) from public, anon;
grant execute on function public.add_company_member(uuid,uuid,text) to authenticated;

-- Vente atomique : stock, lignes et historique sont validés dans une seule transaction.
-- La clé d’idempotence empêche une double confirmation lors d’un double-clic ou d’un retry réseau.
create or replace function public.record_company_sale(
  p_company_id uuid,
  p_items jsonb,
  p_idempotency_key text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_sale_id uuid;
  v_sale_number text;
  v_total numeric(14,2) := 0;
  v_item jsonb;
  v_product_id uuid;
  v_qty numeric(14,3);
  v_price numeric(14,2);
  v_name text;
  v_line numeric(14,2);
  v_existing_total numeric(14,2);
  v_existing_seller uuid;
begin
  if v_user is null then raise exception 'Authentification requise'; end if;
  if public.company_role(p_company_id) not in ('owner','director','seller') then
    raise exception 'Accès à cet espace refusé';
  end if;
  if p_items is null or jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) = 0 or jsonb_array_length(p_items) > 100 then
    raise exception 'Liste de produits invalide';
  end if;
  if length(coalesce(p_idempotency_key,'')) < 8 or length(p_idempotency_key) > 120 then
    raise exception 'Clé de confirmation invalide';
  end if;

  v_sale_number := 'VTE-' || to_char(now() at time zone 'UTC','YYYYMMDD') || '-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,8));
  insert into public.company_sales(company_id,seller_id,sale_number,idempotency_key)
  values (p_company_id,v_user,v_sale_number,p_idempotency_key)
  on conflict (company_id,idempotency_key) do nothing
  returning id into v_sale_id;

  if v_sale_id is null then
    select id,total,seller_id into v_sale_id,v_existing_total,v_existing_seller
    from public.company_sales
    where company_id=p_company_id and idempotency_key=p_idempotency_key;
    if v_existing_seller is distinct from v_user then
      raise exception 'Clé de confirmation déjà utilisée';
    end if;
    return jsonb_build_object('sale_id',v_sale_id,'total',v_existing_total,'duplicate',true);
  end if;

  for v_item in select value from jsonb_array_elements(p_items)
  loop
    begin
      v_product_id := (v_item->>'product_id')::uuid;
      v_qty := (v_item->>'quantity')::numeric;
      v_price := null;
    exception when others then
      raise exception 'Ligne de vente invalide';
    end;
    if v_qty is null or v_qty <= 0 then
      raise exception 'Quantité ou prix invalide';
    end if;

    update public.products p
    set quantity = p.quantity - v_qty, updated_at = now()
    where p.id = v_product_id and p.company_id = p_company_id
      and p.active = true and p.quantity >= v_qty
    returning p.name,p.sale_price into v_name,v_price;

    if not found then
      raise exception 'Stock insuffisant ou produit indisponible : %', v_product_id;
    end if;

    v_line := round(v_qty * v_price, 2);
    insert into public.company_sale_items(sale_id,product_id,description,quantity,unit_price,line_total)
    values (v_sale_id,v_product_id,v_name,v_qty,v_price,v_line);

    insert into public.stock_movements(user_id,product_id,company_id,movement_type,quantity,unit_cost,reference,notes)
    values (v_user,v_product_id,p_company_id,'sale',v_qty,v_price,v_sale_number,'Vente confirmée ' || v_sale_number);

    v_total := v_total + v_line;
  end loop;

  update public.company_sales set total=v_total where id=v_sale_id;
  if v_total > 0 then
    insert into public.cash_transactions(user_id,transaction_type,category,description,amount,currency,transaction_date,reference)
    values (v_user,'income','sale','Vente ' || v_sale_number,v_total,'XAF',current_date,v_sale_number);
  end if;
  return jsonb_build_object('sale_id',v_sale_id,'sale_number',v_sale_number,'total',v_total,'duplicate',false);
end
$$;
revoke all on function public.record_company_sale(uuid,jsonb,text) from public, anon;
grant execute on function public.record_company_sale(uuid,jsonb,text) to authenticated;

-- Annulation réservée au propriétaire/directeur, avec restauration auditée du stock.
create or replace function public.cancel_company_sale(p_sale_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_sale public.company_sales%rowtype;
  v_item record;
begin
  select * into v_sale from public.company_sales where id=p_sale_id for update;
  if not found then raise exception 'Vente introuvable'; end if;
  if public.company_role(v_sale.company_id) not in ('owner','director') then
    raise exception 'Seul un responsable peut annuler cette vente';
  end if;
  if v_sale.status='cancelled' then return; end if;

  for v_item in
    select product_id,quantity,unit_price,description
    from public.company_sale_items where sale_id=p_sale_id
  loop
    update public.products set quantity=quantity+v_item.quantity, updated_at=now()
    where id=v_item.product_id and company_id=v_sale.company_id;
    insert into public.stock_movements(user_id,product_id,company_id,movement_type,quantity,unit_cost,reference,notes)
    values (auth.uid(),v_item.product_id,v_sale.company_id,'return',v_item.quantity,v_item.unit_price,
      v_sale.sale_number,'Annulation de la vente ' || v_sale.sale_number);
  end loop;

  update public.company_sales
  set status='cancelled',cancelled_at=now(),cancelled_by=auth.uid()
  where id=p_sale_id and status='completed';
  if v_sale.total > 0 then
    insert into public.cash_transactions(user_id,transaction_type,category,description,amount,currency,transaction_date,reference)
    values (auth.uid(),'expense','sale_refund','Annulation ' || v_sale.sale_number,v_sale.total,'XAF',current_date,'ANN-' || v_sale.sale_number);
  end if;
end
$$;
revoke all on function public.cancel_company_sale(uuid) from public, anon;
grant execute on function public.cancel_company_sale(uuid) to authenticated;

grant select on public.companies, public.company_memberships, public.company_sales, public.company_sale_items to authenticated;
grant update on public.companies to authenticated;
grant select, insert, update, delete on public.products to authenticated;
grant select, insert, update, delete on public.stock_movements to authenticated;
