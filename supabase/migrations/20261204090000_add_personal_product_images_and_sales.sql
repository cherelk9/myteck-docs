-- MyTeck Docs: images privées des produits personnels et ventes atomiques.
alter table public.products add column if not exists image_url text, add column if not exists brand text;
alter table public.stock_movements add column if not exists sale_price numeric(14,2) not null default 0 check (sale_price >= 0);

insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('product-images','product-images',false,5242880,array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public=false,file_size_limit=5242880,allowed_mime_types=excluded.allowed_mime_types;

drop policy if exists "Users read own product images" on storage.objects;
create policy "Users read own product images" on storage.objects for select to authenticated
using (bucket_id='product-images' and (storage.foldername(name))[1]=(select auth.uid())::text);
drop policy if exists "Users upload own product images" on storage.objects;
create policy "Users upload own product images" on storage.objects for insert to authenticated
with check (bucket_id='product-images' and (storage.foldername(name))[1]=(select auth.uid())::text);
drop policy if exists "Users delete own product images" on storage.objects;
create policy "Users delete own product images" on storage.objects for delete to authenticated
using (bucket_id='product-images' and (storage.foldername(name))[1]=(select auth.uid())::text);

create or replace function public.record_personal_product_sale(
  p_product_id uuid,
  p_quantity numeric,
  p_reference text default null
) returns jsonb
language plpgsql
security invoker
set search_path=''
as $$
declare
  v_user uuid := auth.uid();
  v_product public.products%rowtype;
  v_revenue numeric(14,2);
  v_cost numeric(14,2);
  v_profit numeric(14,2);
  v_ref text := nullif(trim(coalesce(p_reference,'')),'');
begin
  if v_user is null then raise exception 'Authentification requise'; end if;
  if p_quantity is null or p_quantity <= 0 or p_quantity > 1000000 then raise exception 'Quantité invalide'; end if;
  if v_ref is not null and length(v_ref)>120 then raise exception 'Référence trop longue'; end if;

  select * into v_product from public.products
  where id=p_product_id and user_id=v_user and active=true and company_id is null
  for update;
  if not found then raise exception 'Produit introuvable ou accès refusé'; end if;
  if v_product.quantity < p_quantity then raise exception 'Stock insuffisant'; end if;

  v_revenue := round(p_quantity*v_product.sale_price,2);
  v_cost := round(p_quantity*v_product.purchase_price,2);
  v_profit := v_revenue-v_cost;
  if v_revenue <= 0 then raise exception 'Le prix de vente doit être supérieur à zéro'; end if;

  update public.products set quantity=quantity-p_quantity,updated_at=now()
  where id=p_product_id and user_id=v_user;

  insert into public.stock_movements(user_id,product_id,movement_type,quantity,unit_cost,sale_price,reference,notes)
  values(v_user,p_product_id,'sale',p_quantity,v_product.purchase_price,v_product.sale_price,
    coalesce(v_ref,'VENTE-'||to_char(now(),'YYYYMMDD-HH24MISS')),
    'Vente enregistrée depuis le bouton Vendu');

  insert into public.cash_transactions(user_id,transaction_type,category,description,amount,transaction_date,reference)
  values(v_user,'income','sale','Vente de '||v_product.name||' ('||p_quantity||' '||v_product.unit||')',
    v_revenue,current_date,coalesce(v_ref,'VENTE-'||to_char(now(),'YYYYMMDD-HH24MISS')));

  return jsonb_build_object('product_id',p_product_id,'quantity_sold',p_quantity,
    'remaining_stock',v_product.quantity-p_quantity,'revenue',v_revenue,'cost',v_cost,'profit',v_profit);
end
$$;
revoke all on function public.record_personal_product_sale(uuid,numeric,text) from public,anon;
grant execute on function public.record_personal_product_sale(uuid,numeric,text) to authenticated;

-- Capturer le coût et le prix de vente historiques pour calculer la marge journalière.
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
  v_cost numeric(14,2);
  v_name text;
  v_line numeric(14,2);
  v_existing_total numeric(14,2);
  v_existing_seller uuid;
begin
  if v_user is null then raise exception 'Authentification requise'; end if;
  if coalesce(public.company_role(p_company_id), '') not in ('owner','director','seller') then raise exception 'Accès à cet espace refusé'; end if;
  if p_items is null or jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items)=0 or jsonb_array_length(p_items)>100 then raise exception 'Liste de produits invalide'; end if;
  if length(coalesce(p_idempotency_key,''))<8 or length(p_idempotency_key)>120 then raise exception 'Clé de confirmation invalide'; end if;

  v_sale_number := 'VTE-' || to_char(now() at time zone 'UTC','YYYYMMDD') || '-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,8));
  insert into public.company_sales(company_id,seller_id,sale_number,idempotency_key)
  values(p_company_id,v_user,v_sale_number,p_idempotency_key)
  on conflict(company_id,idempotency_key) do nothing returning id into v_sale_id;

  if v_sale_id is null then
    select id,total,seller_id into v_sale_id,v_existing_total,v_existing_seller
    from public.company_sales where company_id=p_company_id and idempotency_key=p_idempotency_key;
    if v_existing_seller is distinct from v_user then raise exception 'Clé de confirmation déjà utilisée'; end if;
    return jsonb_build_object('sale_id',v_sale_id,'total',v_existing_total,'duplicate',true);
  end if;

  for v_item in select value from jsonb_array_elements(p_items) loop
    begin
      v_product_id := (v_item->>'product_id')::uuid;
      v_qty := (v_item->>'quantity')::numeric;
    exception when others then raise exception 'Ligne de vente invalide'; end;
    if v_qty is null or v_qty<=0 then raise exception 'Quantité invalide'; end if;

    update public.products p set quantity=p.quantity-v_qty,updated_at=now()
    where p.id=v_product_id and p.company_id=p_company_id and p.active=true and p.quantity>=v_qty
    returning p.name,p.sale_price,p.purchase_price into v_name,v_price,v_cost;
    if not found then raise exception 'Stock insuffisant ou produit indisponible : %',v_product_id; end if;

    v_line := round(v_qty*v_price,2);
    insert into public.company_sale_items(sale_id,product_id,description,quantity,unit_price,line_total)
    values(v_sale_id,v_product_id,v_name,v_qty,v_price,v_line);
    insert into public.stock_movements(user_id,product_id,company_id,movement_type,quantity,unit_cost,sale_price,reference,notes)
    values(v_user,v_product_id,p_company_id,'sale',v_qty,v_cost,v_price,v_sale_number,'Vente confirmée '||v_sale_number);
    v_total := v_total+v_line;
  end loop;

  update public.company_sales set total=v_total where id=v_sale_id;
  return jsonb_build_object('sale_id',v_sale_id,'sale_number',v_sale_number,'total',v_total,'duplicate',false);
end
$$;
revoke all on function public.record_company_sale(uuid,jsonb,text) from public,anon;
grant execute on function public.record_company_sale(uuid,jsonb,text) to authenticated;


-- Les notifications persistantes identifient le type de document exporté.
create or replace function public.notify_generated_file_ready()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_title text;
begin
  v_title := case
    when lower(new.file_name) like 'facture-%' then 'Nouvelle facture générée'
    when lower(new.file_name) like 'devis-%' then 'Nouveau devis généré'
    when lower(new.file_name) like 'recu-%' or lower(new.file_name) like 'reçu-%' then 'Nouveau reçu généré'
    when lower(new.file_name) like 'rapport-%' then 'Nouveau rapport généré'
    when lower(new.file_name) like 'cv-%' then 'Votre CV est prêt'
    else 'Nouveau document exporté'
  end;
  insert into public.notifications(user_id,title,message,kind,metadata)
  values(
    new.user_id,
    v_title,
    new.file_name || ' est prêt. Vous pouvez le télécharger depuis cette notification.',
    'generated_file',
    jsonb_build_object(
      'generated_file_id',new.id,
      'file_name',new.file_name,
      'mime_type',new.mime_type,
      'expires_at',new.expires_at
    )
  );
  return new;
end
$$;
revoke all on function public.notify_generated_file_ready() from public,anon,authenticated;
