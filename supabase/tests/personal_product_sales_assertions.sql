\set ON_ERROR_STOP on
set role authenticated;
select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',false);

do $$
declare
  v_product uuid;
  v_result jsonb;
  v_stock numeric;
  v_revenue numeric;
  v_cost numeric;
  v_sale_price numeric;
begin
  insert into public.products(user_id,name,sku,purchase_price,sale_price,quantity,min_quantity)
  values(auth.uid(),'Tennis de test','TEST-SHOE-001',4000,6000,10,2)
  returning id into v_product;

  v_result := public.record_personal_product_sale(v_product,3,'TEST-SALE-001');
  if (v_result->>'revenue')::numeric <> 18000 then raise exception 'Recette incorrecte : %',v_result; end if;
  if (v_result->>'cost')::numeric <> 12000 then raise exception 'Coût incorrect : %',v_result; end if;
  if (v_result->>'profit')::numeric <> 6000 then raise exception 'Marge incorrecte : %',v_result; end if;
  if (v_result->>'remaining_stock')::numeric <> 7 then raise exception 'Stock restant incorrect : %',v_result; end if;

  select quantity into v_stock from public.products where id=v_product;
  if v_stock <> 7 then raise exception 'La quantité du produit n’a pas été décrémentée'; end if;

  select unit_cost,sale_price into v_cost,v_sale_price
  from public.stock_movements where product_id=v_product and movement_type='sale';
  if v_cost <> 4000 or v_sale_price <> 6000 then raise exception 'Historique de marge incorrect'; end if;

  select amount into v_revenue from public.cash_transactions
  where reference='TEST-SALE-001' and category='sale';
  if v_revenue <> 18000 then raise exception 'Recette journalière non enregistrée'; end if;

  perform set_config('request.jwt.claim.sub','22222222-2222-4222-8222-222222222222',false);
  begin
    perform public.record_personal_product_sale(v_product,1,'UNAUTHORIZED-SALE');
    raise exception 'Une vente non autorisée a été acceptée';
  exception when others then
    if sqlerrm='Une vente non autorisée a été acceptée' then raise; end if;
  end;
  perform set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',false);
  select quantity into v_stock from public.products where id=v_product;
  if v_stock <> 7 then raise exception 'Un utilisateur tiers a modifié le stock'; end if;
end
$$;

reset role;
