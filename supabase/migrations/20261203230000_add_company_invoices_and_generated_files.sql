-- MyTeck Docs: factures automatiques et centre de téléchargement.
-- Migration additive : aucune donnée existante n'est supprimée.

alter table public.invoices
  add column if not exists verification_token uuid not null default gen_random_uuid();

create unique index if not exists invoices_verification_token_unique
  on public.invoices(verification_token);

alter table public.company_sales
  add column if not exists invoice_id uuid references public.invoices(id) on delete set null;

alter table public.company_sales
  add column if not exists customer_name text,
  add column if not exists customer_phone text,
  add column if not exists payment_method text not null default 'cash'
    check (payment_method in ('cash','mobile_money','bank_transfer','card','other')),
  add column if not exists payment_reference text,
  add column if not exists amount_paid numeric(14,2) not null default 0 check (amount_paid >= 0);

create unique index if not exists company_sales_invoice_id_unique
  on public.company_sales(invoice_id)
  where invoice_id is not null;

-- Images produits privées, accessibles aux membres de l’entreprise.
insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
values ('company-product-images', 'company-product-images', false, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update
set public = false, file_size_limit = 5242880, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Company members read product images" on storage.objects;
create policy "Company members read product images"
on storage.objects for select to authenticated
using (
  bucket_id = 'company-product-images'
  and public.company_role((storage.foldername(name))[1]::uuid) in ('owner','director','seller')
);

drop policy if exists "Company managers upload product images" on storage.objects;
create policy "Company managers upload product images"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'company-product-images'
  and (storage.foldername(name))[2] = (select auth.uid())::text
  and public.company_role((storage.foldername(name))[1]::uuid) in ('owner','director')
);

drop policy if exists "Company managers update product images" on storage.objects;
create policy "Company managers update product images"
on storage.objects for update to authenticated
using (
  bucket_id = 'company-product-images'
  and (storage.foldername(name))[2] = (select auth.uid())::text
  and public.company_role((storage.foldername(name))[1]::uuid) in ('owner','director')
)
with check (
  bucket_id = 'company-product-images'
  and (storage.foldername(name))[2] = (select auth.uid())::text
  and public.company_role((storage.foldername(name))[1]::uuid) in ('owner','director')
);

drop policy if exists "Company managers delete product images" on storage.objects;
create policy "Company managers delete product images"
on storage.objects for delete to authenticated
using (
  bucket_id = 'company-product-images'
  and (storage.foldername(name))[2] = (select auth.uid())::text
  and public.company_role((storage.foldername(name))[1]::uuid) in ('owner','director')
);

-- Les responsables peuvent lire les factures associées aux ventes de leur entreprise.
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

-- Génération automatique d'une facture dès que la vente atomique est finalisée.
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
    user_id, invoice_number, document_type, status, issue_date, currency,
    subtotal, tax_total, total, paid_amount, notes
  )
  values (
    new.seller_id, new.sale_number, 'invoice', 'sent', new.created_at::date, 'XAF',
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

drop trigger if exists company_sale_invoice_after_total on public.company_sales;
create trigger company_sale_invoice_after_total
after update of total on public.company_sales
for each row
when (old.invoice_id is null and new.status = 'completed')
execute function public.create_invoice_for_company_sale();
revoke all on function public.create_invoice_for_company_sale() from public, anon, authenticated;

create or replace function public.sync_company_sale_invoice_status()
returns trigger language plpgsql security definer set search_path = '' as $body$
begin
  if new.status = 'cancelled' and new.invoice_id is not null then
    update public.invoices set status = 'cancelled', updated_at = now() where id = new.invoice_id;
  end if;
  return new;
end
$body$;
drop trigger if exists company_sale_invoice_status_sync on public.company_sales;
create trigger company_sale_invoice_status_sync after update of status on public.company_sales
for each row when (new.status = 'cancelled' and old.status is distinct from new.status)
execute function public.sync_company_sale_invoice_status();
revoke all on function public.sync_company_sale_invoice_status() from public, anon, authenticated;

-- Annuler une vente restaure le stock et contre-passe tout encaissement associé.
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

  for v_item in
    select product_id,quantity,unit_price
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

  if coalesce(v_sale.amount_paid,0) > 0 then
    insert into public.cash_transactions(user_id,transaction_type,category,description,amount,transaction_date,reference)
    values (v_sale.seller_id,'expense','refund','Remboursement vente annulée ' || v_sale.sale_number,
      v_sale.amount_paid,current_date,v_sale.sale_number);
  end if;
end
$body$;
revoke all on function public.cancel_company_sale(uuid) from public, anon;
grant execute on function public.cancel_company_sale(uuid) to authenticated;




-- Variante de confirmation qui conserve les détails client et le mode de règlement.
-- L'ancienne RPC à trois paramètres reste disponible pour compatibilité.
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
  if coalesce((v_result->>'duplicate')::boolean,false) then
    return v_result;
  end if;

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
    insert into public.cash_transactions(user_id,transaction_type,category,description,amount,transaction_date,reference)
    values (auth.uid(),'income','sale','Encaissement vente ' || (v_result->>'sale_number'),
      p_amount_paid,current_date,v_reference);
  end if;

  return v_result || jsonb_build_object('paid_amount',p_amount_paid,'invoice_id',v_invoice_id);
end
$body$;

revoke all on function public.record_company_sale_v2(uuid,jsonb,text,text,text,text,text,numeric) from public, anon;
grant execute on function public.record_company_sale_v2(uuid,jsonb,text,text,text,text,text,numeric) to authenticated;

-- Répertoire des fichiers générés. Les objets sont conservés dans le bucket privé user-documents.
create table if not exists public.generated_files (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  company_id uuid references public.companies(id) on delete set null,
  invoice_id uuid references public.invoices(id) on delete set null,
  file_name text not null check (length(trim(file_name)) between 1 and 240),
  storage_bucket text not null default 'user-documents',
  storage_path text not null unique,
  mime_type text not null,
  size_bytes bigint not null check (size_bytes >= 0),
  expires_at timestamptz not null default (now() + interval '30 days'),
  created_at timestamptz not null default now()
);

create index if not exists generated_files_user_date_idx
  on public.generated_files(user_id, created_at desc);
create index if not exists generated_files_expiry_idx
  on public.generated_files(expires_at);

alter table public.generated_files enable row level security;
drop policy if exists "Users read own generated files" on public.generated_files;
create policy "Users read own generated files"
on public.generated_files for select to authenticated
using (user_id = (select auth.uid()));
drop policy if exists "Users register own generated files" on public.generated_files;
create policy "Users register own generated files"
on public.generated_files for insert to authenticated
with check (
  user_id = (select auth.uid())
  and (company_id is null or public.is_company_member(company_id))
  and storage_bucket = 'user-documents'
);
drop policy if exists "Users delete own generated files" on public.generated_files;
create policy "Users delete own generated files"
on public.generated_files for delete to authenticated
using (user_id = (select auth.uid()));

grant select, insert, delete on public.generated_files to authenticated;

-- Une notification est créée automatiquement quand un fichier est enregistré dans le centre.
create or replace function public.notify_generated_file_ready()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.notifications(user_id, title, message, kind, metadata)
  values (
    new.user_id,
    'Votre fichier est prêt',
    new.file_name || ' est disponible. Touchez Télécharger pour l’enregistrer sur votre appareil.',
    'generated_file',
    jsonb_build_object(
      'generated_file_id', new.id,
      'file_name', new.file_name,
      'mime_type', new.mime_type,
      'expires_at', new.expires_at
    )
  );
  return new;
end
$$;

drop trigger if exists generated_file_ready_notification on public.generated_files;
create trigger generated_file_ready_notification
after insert on public.generated_files
for each row execute function public.notify_generated_file_ready();
revoke all on function public.notify_generated_file_ready() from public, anon, authenticated;

-- Vérification publique limitée : le jeton UUID ne révèle aucune donnée client.
create or replace function public.verify_company_invoice(p_token uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'valid', true,
    'invoice_number', i.invoice_number,
    'issue_date', i.issue_date,
    'total', i.total,
    'currency', i.currency,
    'status', i.status,
    'company', c.name
  )
  from public.invoices i
  join public.company_sales s on s.invoice_id = i.id
  join public.companies c on c.id = s.company_id
  where i.verification_token = p_token
  limit 1
$$;

revoke all on function public.verify_company_invoice(uuid) from public;
grant execute on function public.verify_company_invoice(uuid) to anon, authenticated;
