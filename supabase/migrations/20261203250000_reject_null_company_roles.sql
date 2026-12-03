-- Corrige les contrôles SQL NULL : un compte sans rôle ne doit jamais être autorisé.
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
  if coalesce(public.company_role(p_company_id), '') not in ('owner','director','seller') then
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
  return jsonb_build_object('sale_id',v_sale_id,'sale_number',v_sale_number,'total',v_total,'duplicate',false);
end
$$;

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
