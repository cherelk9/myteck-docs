-- MyTeck Docs — comptes vendeurs gérés par le propriétaire.
-- Ajout non destructif : les ventes, factures et encaissements historiques sont conservés.

alter table public.company_memberships
  add column if not exists display_name text,
  add column if not exists phone text,
  add column if not exists login_email text,
  add column if not exists deleted_at timestamptz;

create unique index if not exists company_memberships_login_email_unique
  on public.company_memberships(login_email) where login_email is not null;
create index if not exists company_memberships_company_status_idx
  on public.company_memberships(company_id, active, role, created_at);

-- Après révocation, un vendeur ne doit plus lire les produits de son ancienne boutique,
-- même s'il en était l'utilisateur créateur.
drop policy if exists "Read personal or shared company products" on public.products;
create policy "Read personal or active company products"
on public.products for select to authenticated
using (
  (company_id is null and user_id = (select auth.uid()))
  or (company_id is not null and public.is_company_member(company_id))
);

-- Les vendeurs peuvent créer des produits dans le stock de leur entreprise.
drop policy if exists "Create personal or admin company products" on public.products;
create policy "Create personal or company member products"
on public.products for insert to authenticated
with check (
  user_id = (select auth.uid())
  and (company_id is null or public.company_role(company_id) in ('owner','director','seller'))
);

-- Les mouvements d'une boutique ne restent pas lisibles par un vendeur après sa révocation.
drop policy if exists "Read own or authorized company stock movements" on public.stock_movements;
create policy "Read personal or active company stock movements"
on public.stock_movements for select to authenticated
using (
  (company_id is null and user_id = (select auth.uid()))
  or (
    company_id is not null
    and public.is_company_member(company_id)
    and (
      public.company_role(company_id) in ('owner','director')
      or user_id = (select auth.uid())
    )
  )
);

-- L'historique commercial est réservé aux membres encore actifs.
drop policy if exists "Sellers and directors read authorized sales" on public.company_sales;
create policy "Active members read authorized sales"
on public.company_sales for select to authenticated
using (
  public.is_company_member(company_id)
  and (
    seller_id = (select auth.uid())
    or public.company_role(company_id) in ('owner','director')
  )
);

drop policy if exists "Read items of authorized sales" on public.company_sale_items;
create policy "Active members read authorized sale items"
on public.company_sale_items for select to authenticated
using (
  exists (
    select 1 from public.company_sales s
    where s.id = company_sale_items.sale_id
      and public.is_company_member(s.company_id)
      and (
        s.seller_id = (select auth.uid())
        or public.company_role(s.company_id) in ('owner','director')
      )
  )
);

-- Les factures et devis sont désormais explicitement rattachés à la boutique.
alter table public.invoices
  add column if not exists company_id uuid references public.companies(id) on delete restrict;
create index if not exists invoices_company_date_idx
  on public.invoices(company_id, issue_date desc) where company_id is not null;

-- Consolider les SELECT : un seul contrôle RLS par table, avec révocation effective.
drop policy if exists "Users read own or company invoices" on public.invoices;
drop policy if exists "Company members read invoices" on public.invoices;
drop policy if exists "Company managers read sale invoices" on public.invoices;
create policy "Users read own or company invoices"
on public.invoices for select to authenticated
using (
  (
    user_id = (select auth.uid())
    and (company_id is null or public.is_company_member(company_id))
  )
  or (
    company_id is not null
    and public.company_role(company_id) in ('owner','director')
  )
);

drop policy if exists "Users insert own invoices" on public.invoices;
create policy "Users insert own invoices"
on public.invoices for insert to authenticated
with check (
  user_id = (select auth.uid())
  and (
    company_id is null
    or public.company_role(company_id) in ('owner','director','seller')
  )
  and (
    customer_id is null
    or exists (
      select 1 from public.customers c
      where c.id = invoices.customer_id and c.user_id = (select auth.uid())
    )
  )
);

drop policy if exists "Users update own invoices" on public.invoices;
drop policy if exists "Company members update invoices and quotes" on public.invoices;
create policy "Users update own or company invoices"
on public.invoices for update to authenticated
using (
  user_id = (select auth.uid())
  or (company_id is not null and public.company_role(company_id) in ('owner','director'))
)
with check (
  (
    user_id = (select auth.uid())
    and (company_id is null or public.company_role(company_id) in ('owner','director','seller'))
  )
  or (company_id is not null and public.company_role(company_id) in ('owner','director'))
);

-- Les factures/devis d'entreprise restent visibles au vendeur auteur et aux responsables actifs.
drop policy if exists "Users read own or company invoice items" on public.invoice_items;
drop policy if exists "Company members read invoice items" on public.invoice_items;
drop policy if exists "Company managers read sale invoice items" on public.invoice_items;
create policy "Users read own or company invoice items"
on public.invoice_items for select to authenticated
using (
  exists (
    select 1 from public.invoices i
    where i.id = invoice_items.invoice_id
      and (
        (i.user_id = (select auth.uid()) and (i.company_id is null or public.is_company_member(i.company_id)))
        or (i.company_id is not null and public.company_role(i.company_id) in ('owner','director'))
      )
  )
);

drop policy if exists "Users insert own invoice items" on public.invoice_items;
drop policy if exists "Company members insert invoice items" on public.invoice_items;
create policy "Users insert own invoice items"
on public.invoice_items for insert to authenticated
with check (
  exists (
    select 1 from public.invoices i
    where i.id = invoice_items.invoice_id
      and (
        (i.user_id = (select auth.uid()) and (i.company_id is null or public.is_company_member(i.company_id)))
        or (i.company_id is not null and public.company_role(i.company_id) in ('owner','director'))
      )
      and (
        product_id is null
        or exists (
          select 1 from public.products p
          where p.id = invoice_items.product_id
            and (
              (i.company_id is null and p.user_id = (select auth.uid()))
              or (i.company_id is not null and p.company_id = i.company_id and public.is_company_member(i.company_id))
            )
        )
      )
  )
);

drop policy if exists "Users update own invoice items" on public.invoice_items;
drop policy if exists "Company members update invoice items" on public.invoice_items;
create policy "Users update own invoice items"
on public.invoice_items for update to authenticated
using (
  exists (
    select 1 from public.invoices i
    where i.id = invoice_items.invoice_id
      and (
        (i.user_id = (select auth.uid()) and (i.company_id is null or public.is_company_member(i.company_id)))
        or (i.company_id is not null and public.company_role(i.company_id) in ('owner','director'))
      )
  )
)
with check (
  exists (
    select 1 from public.invoices i
    where i.id = invoice_items.invoice_id
      and (
        (i.user_id = (select auth.uid()) and (i.company_id is null or public.is_company_member(i.company_id)))
        or (i.company_id is not null and public.company_role(i.company_id) in ('owner','director'))
      )
  )
);

-- Les fichiers d'entreprise ne restent pas lisibles par un vendeur supprimé.
drop policy if exists "Users read own generated files" on public.generated_files;
create policy "Users read own or active company generated files"
on public.generated_files for select to authenticated
using (
  (
    user_id = (select auth.uid())
    and (company_id is null or public.is_company_member(company_id))
  )
  or (company_id is not null and public.company_role(company_id) in ('owner','director'))
);

-- Les encaissements de vente sont identifiés par entreprise pour appliquer la même révocation.
alter table public.cash_transactions
  add column if not exists company_id uuid references public.companies(id) on delete restrict;
alter table public.cash_transactions enable row level security;
create index if not exists cash_transactions_company_date_idx
  on public.cash_transactions(company_id, transaction_date desc) where company_id is not null;

drop policy if exists "Users manage own cash transactions" on public.cash_transactions;
create policy "Users manage personal or active company cash transactions"
on public.cash_transactions for all to authenticated
using (
  (company_id is null and user_id = (select auth.uid()))
  or (
    company_id is not null
    and public.is_company_member(company_id)
    and (
      user_id = (select auth.uid())
      or public.company_role(company_id) in ('owner','director')
    )
  )
)
with check (
  (company_id is null and user_id = (select auth.uid()))
  or (
    company_id is not null
    and public.is_company_member(company_id)
    and (
      user_id = (select auth.uid())
      or public.company_role(company_id) in ('owner','director')
    )
  )
);

-- Les vendeurs peuvent téléverser les photos de leurs produits dans le dossier de leur boutique.
drop policy if exists "Company managers upload product images" on storage.objects;
drop policy if exists "Company members upload product images" on storage.objects;
create policy "Company members upload product images"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'company-product-images'
  and (storage.foldername(name))[2] = (select auth.uid())::text
  and public.company_role((storage.foldername(name))[1]::uuid) in ('owner','director','seller')
);

-- Les devis sont enregistrés dans invoices avec document_type='quote' et ne déduisent pas le stock.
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
    concat_ws(' ; ', 'Devis créé par un membre de la boutique',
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

-- Seul le propriétaire de la boutique peut gérer les membres via l'ancienne RPC.
create or replace function public.add_company_member(p_company_id uuid, p_user_id uuid, p_role text default 'seller')
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare v_role text;
begin
  v_role := public.company_role(p_company_id);
  if coalesce(v_role,'') <> 'owner' then raise exception 'Seul le propriétaire peut gérer les membres'; end if;
  if p_role not in ('seller','director') then raise exception 'Rôle invalide'; end if;
  if p_user_id = auth.uid() then raise exception 'Vous ne pouvez pas modifier votre propre rôle'; end if;
  if exists (select 1 from public.company_memberships m where m.company_id=p_company_id and m.user_id=p_user_id and m.role='owner') then
    raise exception 'Le rôle du propriétaire ne peut pas être modifié';
  end if;
  if p_user_id is null or not exists (select 1 from auth.users u where u.id = p_user_id) then
    raise exception 'Utilisateur introuvable';
  end if;
  insert into public.company_memberships(company_id,user_id,role,active)
  values (p_company_id,p_user_id,p_role,true)
  on conflict (company_id,user_id) do update
    set role=excluded.role, active=true, deleted_at=null;
end
$$;
revoke all on function public.add_company_member(uuid,uuid,text) from public, anon;
grant execute on function public.add_company_member(uuid,uuid,text) to authenticated;

-- Les factures créées automatiquement héritent du company_id pour que les responsables
-- puissent les lire et que la révocation du vendeur s'applique à l'auteur.
create or replace function public.create_invoice_for_company_sale()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_invoice_id uuid;
begin
  if new.status <> 'completed' or new.invoice_id is not null then return new; end if;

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
  from public.company_sale_items si where si.sale_id = new.id;

  update public.company_sales set invoice_id = v_invoice_id where id = new.id;

  insert into public.notifications(user_id, title, message, kind, metadata)
  values (
    new.seller_id, 'Vente confirmée',
    'La facture ' || new.sale_number || ' a été créée. Le PDF sera archivé lorsque vous le téléchargerez depuis l’historique des ventes.',
    'sale',
    jsonb_build_object('invoice_id', v_invoice_id, 'company_sale_id', new.id, 'sale_number', new.sale_number)
  );
  return new;
end
$$;
revoke all on function public.create_invoice_for_company_sale() from public, anon, authenticated;

-- Les encaissements et remboursements d'entreprise restent dans l'historique du propriétaire.
create or replace function public.record_company_sale_v2(
  p_company_id uuid,
  p_items jsonb,
  p_idempotency_key text,
  p_customer_name text default null,
  p_customer_phone text default null,
  p_payment_method text default 'cash',
  p_payment_reference text default null,
  p_amount_paid numeric default 0
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $body$
declare
  v_result jsonb;
  v_sale_id uuid;
  v_total numeric(14,2);
  v_invoice_id uuid;
  v_name text := nullif(trim(coalesce(p_customer_name,'')), '');
  v_phone text := nullif(trim(coalesce(p_customer_phone,'')), '');
  v_method text := coalesce(p_payment_method,'cash');
  v_reference text := nullif(trim(coalesce(p_payment_reference,'')), '');
begin
  if auth.uid() is null then raise exception 'Authentification requise'; end if;
  if v_name is not null and length(v_name) > 120 then raise exception 'Nom du client trop long'; end if;
  if v_phone is not null and length(v_phone) > 40 then raise exception 'Téléphone trop long'; end if;
  if v_reference is not null and length(v_reference) > 120 then raise exception 'Référence de paiement trop longue'; end if;
  if v_method not in ('cash','mobile_money','bank_transfer','card','other') then raise exception 'Mode de paiement invalide'; end if;
  if p_amount_paid is null or p_amount_paid < 0 then raise exception 'Montant encaissé invalide'; end if;

  v_result := public.record_company_sale(p_company_id,p_items,p_idempotency_key);
  if coalesce((v_result->>'duplicate')::boolean,false) then return v_result; end if;

  v_sale_id := (v_result->>'sale_id')::uuid;
  v_total := (v_result->>'total')::numeric;
  if p_amount_paid > v_total then raise exception 'Le montant encaissé dépasse le total de la vente'; end if;

  select invoice_id into v_invoice_id from public.company_sales where id=v_sale_id;
  update public.company_sales
  set customer_name=v_name, customer_phone=v_phone, payment_method=v_method,
      payment_reference=v_reference, amount_paid=p_amount_paid
  where id=v_sale_id;

  update public.invoices
  set paid_amount=p_amount_paid,
      status=case when p_amount_paid >= v_total and v_total > 0 then 'paid'
                  when p_amount_paid > 0 then 'partially_paid' else 'sent' end,
      notes=concat_ws(' ; ',
        'Facture générée automatiquement pour la vente ' || (v_result->>'sale_number'),
        'Client : ' || coalesce(v_name,'Non renseigné'),
        'Téléphone : ' || coalesce(v_phone,'Non renseigné'),
        'Paiement : ' || v_method,
        case when v_reference is not null then 'Référence : ' || v_reference else null end)
  where id=v_invoice_id;

  if p_amount_paid > 0 then
    insert into public.cash_transactions(user_id,company_id,transaction_type,category,description,amount,transaction_date,reference)
    values (auth.uid(),p_company_id,'income','sale','Encaissement vente ' || (v_result->>'sale_number'),
      p_amount_paid,current_date,v_reference);
  end if;

  return v_result || jsonb_build_object('paid_amount',p_amount_paid,'invoice_id',v_invoice_id);
end
$body$;
revoke all on function public.record_company_sale_v2(uuid,jsonb,text,text,text,text,text,numeric) from public, anon;
grant execute on function public.record_company_sale_v2(uuid,jsonb,text,text,text,text,text,numeric) to authenticated;

create or replace function public.cancel_company_sale(p_sale_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $body$
declare
  v_sale public.company_sales%rowtype;
  v_item record;
begin
  if auth.uid() is null then raise exception 'Authentification requise'; end if;
  select * into v_sale from public.company_sales where id=p_sale_id for update;
  if not found then raise exception 'Vente introuvable'; end if;
  if coalesce(public.company_role(v_sale.company_id), '') not in ('owner','director') then
    raise exception 'Seul un responsable peut annuler cette vente';
  end if;
  if v_sale.status='cancelled' then return; end if;

  for v_item in select product_id,quantity,unit_price from public.company_sale_items where sale_id=p_sale_id
  loop
    update public.products set quantity=quantity+v_item.quantity, updated_at=now()
    where id=v_item.product_id and company_id=v_sale.company_id;
    insert into public.stock_movements(user_id,product_id,company_id,movement_type,quantity,unit_cost,reference,notes)
    values (auth.uid(),v_item.product_id,v_sale.company_id,'return',v_item.quantity,v_item.unit_price,
      v_sale.sale_number,'Annulation de la vente ' || v_sale.sale_number);
  end loop;

  update public.company_sales set status='cancelled',cancelled_at=now(),cancelled_by=auth.uid()
  where id=p_sale_id and status='completed';

  if coalesce(v_sale.amount_paid,0) > 0 then
    insert into public.cash_transactions(user_id,company_id,transaction_type,category,description,amount,transaction_date,reference)
    values (v_sale.seller_id,v_sale.company_id,'expense','refund','Remboursement vente annulée ' || v_sale.sale_number,
      v_sale.amount_paid,current_date,v_sale.sale_number);
  end if;
end
$body$;
revoke all on function public.cancel_company_sale(uuid) from public, anon;
grant execute on function public.cancel_company_sale(uuid) to authenticated;

-- Les notifications de ventes ne sont visibles que tant que l'utilisateur appartient à la boutique.
drop policy if exists "Users read own notifications" on public.notifications;
create policy "Users read own active notifications"
on public.notifications for select to authenticated
using (
  user_id = (select auth.uid())
  and (
    not (kind = 'sale' and metadata ? 'company_sale_id')
    or exists (
      select 1 from public.company_sales s
      where s.id::text = notifications.metadata->>'company_sale_id'
        and public.is_company_member(s.company_id)
    )
  )
);

-- Les vendeurs ne peuvent pas supprimer les factures/devis de l'entreprise.
drop policy if exists "Users delete own invoices" on public.invoices;
create policy "Users delete personal or company invoices"
on public.invoices for delete to authenticated
using (
  (company_id is null and user_id = (select auth.uid()))
  or (company_id is not null and public.company_role(company_id) in ('owner','director'))
);

drop policy if exists "Users delete own invoice items" on public.invoice_items;
create policy "Users delete personal or managed company invoice items"
on public.invoice_items for delete to authenticated
using (
  exists (
    select 1 from public.invoices i
    where i.id = invoice_items.invoice_id
      and (
        (i.company_id is null and i.user_id = (select auth.uid()))
        or (i.company_id is not null and public.company_role(i.company_id) in ('owner','director'))
      )
  )
);

drop policy if exists "Users delete own generated files" on public.generated_files;
create policy "Users delete personal or active company generated files"
on public.generated_files for delete to authenticated
using (
  (
    user_id = (select auth.uid())
    and (company_id is null or public.is_company_member(company_id))
  )
  or (company_id is not null and public.company_role(company_id) in ('owner','director'))
);

-- Les fichiers PDF d'entreprise suivent l'adhésion active, y compris lors de la création
-- de liens signés depuis le centre de téléchargement.
drop policy if exists "Users read own document files" on storage.objects;
create policy "Users read own document files"
on storage.objects for select to authenticated
using (
  bucket_id = 'user-documents'
  and (
    exists (
      select 1 from public.generated_files gf
      where gf.storage_path = name
        and gf.company_id is not null
        and (
          (gf.user_id = (select auth.uid()) and public.is_company_member(gf.company_id))
          or public.company_role(gf.company_id) in ('owner','director')
        )
    )
    or (
      (storage.foldername(name))[1] = (select auth.uid())::text
      and not exists (
        select 1 from public.generated_files gf
        where gf.storage_path = name and gf.company_id is not null
      )
    )
  )
);

drop policy if exists "Users delete own document files" on storage.objects;
create policy "Users delete own document files"
on storage.objects for delete to authenticated
using (
  bucket_id = 'user-documents'
  and (
    exists (
      select 1 from public.generated_files gf
      where gf.storage_path = name
        and gf.company_id is not null
        and (
          (gf.user_id = (select auth.uid()) and public.is_company_member(gf.company_id))
          or public.company_role(gf.company_id) in ('owner','director')
        )
    )
    or (
      (storage.foldername(name))[1] = (select auth.uid())::text
      and not exists (
        select 1 from public.generated_files gf
        where gf.storage_path = name and gf.company_id is not null
      )
    )
  )
);

drop policy if exists "Users update own document files" on storage.objects;
create policy "Users update own document files"
on storage.objects for update to authenticated
using (
  bucket_id = 'user-documents'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and not exists (
    select 1 from public.generated_files gf
    where gf.storage_path = name and gf.company_id is not null
  )
)
with check (
  bucket_id = 'user-documents'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and not exists (
    select 1 from public.generated_files gf
    where gf.storage_path = name and gf.company_id is not null
  )
);

-- Les lignes de devis/factures ne peuvent référencer que des produits de la même entreprise.
drop policy if exists "Users update own invoice items" on public.invoice_items;
create policy "Users update own invoice items"
on public.invoice_items for update to authenticated
using (
  exists (
    select 1 from public.invoices i
    where i.id = invoice_items.invoice_id
      and (
        (i.user_id = (select auth.uid()) and (i.company_id is null or public.is_company_member(i.company_id)))
        or (i.company_id is not null and public.company_role(i.company_id) in ('owner','director'))
      )
  )
)
with check (
  exists (
    select 1 from public.invoices i
    where i.id = invoice_items.invoice_id
      and (
        (i.user_id = (select auth.uid()) and (i.company_id is null or public.is_company_member(i.company_id)))
        or (i.company_id is not null and public.company_role(i.company_id) in ('owner','director'))
      )
      and (
        product_id is null
        or exists (
          select 1 from public.products p
          where p.id = invoice_items.product_id
            and (
              (i.company_id is null and p.user_id = (select auth.uid()))
              or (i.company_id is not null and p.company_id = i.company_id and public.is_company_member(i.company_id))
            )
        )
      )
  )
);

-- Un compte vendeur ne peut pas se transformer lui-même en propriétaire d'un autre espace.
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
  if coalesce(auth.jwt()->'app_metadata'->>'account_type','') = 'company_seller' then
    raise exception 'Un compte vendeur ne peut pas créer un espace entreprise';
  end if;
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

-- Réapprovisionnement atomique du stock partagé, autorisé aux membres actifs.
create or replace function public.add_company_stock(
  p_company_id uuid,
  p_product_id uuid,
  p_quantity numeric,
  p_unit_cost numeric default 0,
  p_reference text default null,
  p_notes text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role text;
  v_product public.products%rowtype;
  v_new_quantity numeric(14,3);
  v_reference text := nullif(trim(coalesce(p_reference,'')), '');
  v_notes text := nullif(trim(coalesce(p_notes,'')), '');
begin
  if auth.uid() is null then raise exception 'Authentification requise'; end if;
  v_role := public.company_role(p_company_id);
  if coalesce(v_role,'') not in ('owner','director','seller') then
    raise exception 'Accès à cette boutique refusé';
  end if;
  if p_quantity is null or p_quantity <= 0 or p_quantity > 1000000 then
    raise exception 'Quantité de réapprovisionnement invalide';
  end if;
  if p_unit_cost is null or p_unit_cost < 0 then raise exception 'Coût unitaire invalide'; end if;
  if length(coalesce(v_reference,'')) > 120 or length(coalesce(v_notes,'')) > 500 then
    raise exception 'Référence ou note trop longue';
  end if;

  select * into v_product
  from public.products
  where id=p_product_id and company_id=p_company_id and active=true
  for update;
  if not found then raise exception 'Produit introuvable dans cette boutique'; end if;

  v_new_quantity := v_product.quantity + p_quantity;
  update public.products set quantity=v_new_quantity, updated_at=now()
  where id=p_product_id and company_id=p_company_id;

  insert into public.stock_movements(
    user_id,product_id,company_id,movement_type,quantity,unit_cost,reference,notes
  ) values (
    auth.uid(),p_product_id,p_company_id,'purchase',p_quantity,p_unit_cost,
    v_reference,v_notes
  );

  return jsonb_build_object(
    'product_id',p_product_id,'product_name',v_product.name,
    'added_quantity',p_quantity,'new_quantity',v_new_quantity
  );
end
$$;
revoke all on function public.add_company_stock(uuid,uuid,numeric,numeric,text,text) from public, anon;
grant execute on function public.add_company_stock(uuid,uuid,numeric,numeric,text,text) to authenticated;

-- Le contrôle "fichier personnel ou fichier d'entreprise" doit pouvoir distinguer
-- les fichiers d'entreprise même quand la RLS masque leur ligne generated_files.
create or replace function public.is_company_generated_file(p_storage_path text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.generated_files gf
    where gf.storage_path = p_storage_path and gf.company_id is not null
  )
$$;
revoke all on function public.is_company_generated_file(text) from public, anon;
grant execute on function public.is_company_generated_file(text) to authenticated;

drop policy if exists "Users read own document files" on storage.objects;
create policy "Users read own document files"
on storage.objects for select to authenticated
using (
  bucket_id = 'user-documents'
  and (
    exists (
      select 1 from public.generated_files gf
      where gf.storage_path = name
        and gf.company_id is not null
        and (
          (gf.user_id = (select auth.uid()) and public.is_company_member(gf.company_id))
          or public.company_role(gf.company_id) in ('owner','director')
        )
    )
    or (
      (storage.foldername(name))[1] = (select auth.uid())::text
      and not public.is_company_generated_file(name)
    )
  )
);

drop policy if exists "Users delete own document files" on storage.objects;
create policy "Users delete own document files"
on storage.objects for delete to authenticated
using (
  bucket_id = 'user-documents'
  and (
    exists (
      select 1 from public.generated_files gf
      where gf.storage_path = name
        and gf.company_id is not null
        and (
          (gf.user_id = (select auth.uid()) and public.is_company_member(gf.company_id))
          or public.company_role(gf.company_id) in ('owner','director')
        )
    )
    or (
      (storage.foldername(name))[1] = (select auth.uid())::text
      and not public.is_company_generated_file(name)
    )
  )
);

drop policy if exists "Users update own document files" on storage.objects;
create policy "Users update own document files"
on storage.objects for update to authenticated
using (
  bucket_id = 'user-documents'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and not public.is_company_generated_file(name)
)
with check (
  bucket_id = 'user-documents'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and not public.is_company_generated_file(name)
);

-- Les vendeurs peuvent consulter les PDF commerciaux mais pas effacer l'archive de la boutique.
drop policy if exists "Users delete personal or active company generated files" on public.generated_files;
create policy "Users delete personal or managed company generated files"
on public.generated_files for delete to authenticated
using (
  (company_id is null and user_id = (select auth.uid()))
  or (company_id is not null and public.company_role(company_id) in ('owner','director'))
);

drop policy if exists "Users delete own document files" on storage.objects;
create policy "Users delete own document files"
on storage.objects for delete to authenticated
using (
  bucket_id = 'user-documents'
  and (
    exists (
      select 1 from public.generated_files gf
      where gf.storage_path = name
        and gf.company_id is not null
        and public.company_role(gf.company_id) in ('owner','director')
    )
    or (
      (storage.foldername(name))[1] = (select auth.uid())::text
      and not public.is_company_generated_file(name)
    )
  )
);
