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
security definer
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
