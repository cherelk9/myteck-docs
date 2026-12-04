\set ON_ERROR_STOP on

-- Owner creates the company and migrates their existing personal stock.
set role authenticated;
select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',false);
select public.create_company_workspace('MyTeck SQL test') as company_id \gset
reset role;

-- Owner adds two sellers and one director.
set role authenticated;
select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',false);
select public.add_company_member(:'company_id','22222222-2222-4222-8222-222222222222','seller');
select public.add_company_member(:'company_id','33333333-3333-4333-8333-333333333333','seller');
select public.add_company_member(:'company_id','44444444-4444-4444-8444-444444444444','director');
insert into storage.objects(bucket_id,name,owner_id) values ('company-product-images', :'company_id' || '/11111111-1111-4111-8111-111111111111/photo.jpg', '11111111-1111-4111-8111-111111111111');
reset role;

-- A non-member must not be able to read or sell from the company's stock.
set role authenticated;
select set_config('request.jwt.claim.sub','55555555-5555-4555-8555-555555555555',false);
select set_config('test.company_id', :'company_id', false);
do $body$
declare v_msg text;
begin
  begin
    perform public.record_company_sale(
      current_setting('test.company_id')::uuid,
      '[{"product_id":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","quantity":1}]'::jsonb,
      'outsider-sale-0001'
    );
    raise exception 'TEST_EXPECTED_NON_MEMBER_DENIAL_NOT_RAISED';
  exception when others then
    get stacked diagnostics v_msg = message_text;
    if v_msg = 'TEST_EXPECTED_NON_MEMBER_DENIAL_NOT_RAISED' or v_msg <> 'Accès à cet espace refusé' then
      raise exception 'Unexpected non-member access result: %',v_msg;
    end if;
  end;
end
$body$;
reset role;

-- Seller B sells two units. A tampered client price must be ignored: DB price is 100.
set role authenticated;
select set_config('request.jwt.claim.sub','22222222-2222-4222-8222-222222222222',false);
select set_config('request.jwt.claims','{"app_metadata":{"account_type":"company_seller"}}',false);
select set_config('test.company_id', :'company_id', false);
do $body$
declare v_msg text;
begin
  begin
    perform public.create_company_workspace('Seller must not own a new shop');
    raise exception 'TEST_EXPECTED_SELLER_WORKSPACE_DENIAL_NOT_RAISED';
  exception when others then
    get stacked diagnostics v_msg = message_text;
    if v_msg = 'TEST_EXPECTED_SELLER_WORKSPACE_DENIAL_NOT_RAISED' or v_msg <> 'Un compte vendeur ne peut pas créer un espace entreprise' then
      raise exception 'Unexpected seller workspace creation result: %',v_msg;
    end if;
  end;
end
$body$;
select set_config('request.jwt.claims','{}',false);
insert into storage.objects(bucket_id,name,owner_id)
values ('company-product-images', current_setting('test.company_id') || '/22222222-2222-4222-8222-222222222222/seller-upload.jpg', auth.uid());

insert into public.products(user_id,company_id,sku,name,quantity,sale_price)
values (auth.uid(),current_setting('test.company_id')::uuid,'SELLER-NEW','Produit ajouté par vendeur',2,250);
select public.add_company_stock(
  current_setting('test.company_id')::uuid,
  (select id from public.products where company_id=current_setting('test.company_id')::uuid and sku='SELLER-NEW'),
  3,40,'RESTOCK-TEST','Réapprovisionnement par vendeur'
);

do $body$
begin
  if (select count(*) from storage.objects where bucket_id='company-product-images') <> 2 then
    raise exception 'Company seller cannot read shared product images or upload their own';
  end if;
  if (select quantity from public.products where sku='SELLER-NEW') <> 5 then
    raise exception 'Seller stock replenishment did not update the product quantity';
  end if;
  if (select count(*) from public.stock_movements where reference='RESTOCK-TEST' and movement_type='purchase') <> 1 then
    raise exception 'Seller stock replenishment movement was not recorded';
  end if;
  begin
    insert into storage.objects(bucket_id,name,owner_id) values ('company-product-images', current_setting('test.company_id') || '/11111111-1111-4111-8111-111111111111/forbidden.jpg', auth.uid());
    raise exception 'TEST_EXPECTED_CROSS_USER_IMAGE_UPLOAD_DENIED_NOT_RAISED';
  exception when insufficient_privilege then
    null;
  end;
end
$body$;
select (public.record_company_sale(
  :'company_id',
  '[{"product_id":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","quantity":2,"unit_price":1}]'::jsonb,
  'seller-b-sale-0001'
)->>'sale_id') as sale_id \gset
select public.record_company_sale(
  :'company_id',
  '[{"product_id":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","quantity":2,"unit_price":999999}]'::jsonb,
  'seller-b-sale-0001'
) as duplicate_result \gset
select set_config('test.duplicate_result', :'duplicate_result', false);
select set_config('test.company_id', :'company_id', false);
select set_config('test.sale_id', :'sale_id', false);
select invoice_id::text as invoice_id
from public.company_sales
where id = :'sale_id'::uuid \gset
select set_config('test.invoice_id', :'invoice_id', false);
select (public.record_company_quote(
  :'company_id',
  '[{"product_id":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","quantity":1}]'::jsonb,
  'Client devis test',
  '+237600000001'
)->>'quote_id') as quote_id \gset
select set_config('test.quote_id', :'quote_id', false);

do $$
declare v_msg text;
begin
  if (current_setting('test.duplicate_result')::jsonb->>'duplicate')::boolean is distinct from true then
    raise exception 'Idempotent retry was not recognized';
  end if;
  if (current_setting('test.duplicate_result')::jsonb->>'total')::numeric <> 200 then
    raise exception 'Sale total did not use the server product price';
  end if;
  if (select count(*) from public.invoices where id=current_setting('test.invoice_id')::uuid and total=200 and document_type='invoice') <> 1 then
    raise exception 'Automatic invoice was not generated with the correct total';
  end if;
  if (select count(*) from public.invoice_items where invoice_id=current_setting('test.invoice_id')::uuid) <> 1 then
    raise exception 'Automatic invoice line was not generated';
  end if;
  if (select count(*) from public.stock_movements where reference=(select sale_number from public.company_sales where id=current_setting('test.sale_id')::uuid) and movement_type='sale' and unit_cost=50 and sale_price=100) <> 1 then
    raise exception 'Historical product cost and sale price were not recorded for daily margin';
  end if;
  if (public.verify_company_invoice((select verification_token from public.invoices where id=current_setting('test.invoice_id')::uuid))->>'valid')::boolean is distinct from true then
    raise exception 'Invoice verification token did not validate';
  end if;
  if (select count(*) from public.invoices where id=current_setting('test.quote_id')::uuid and company_id=current_setting('test.company_id')::uuid and document_type='quote' and total=100) <> 1 then
    raise exception 'Seller company quote was not created with the server-side price';
  end if;
  if (select count(*) from public.invoice_items where invoice_id=current_setting('test.quote_id')::uuid) <> 1 then
    raise exception 'Seller company quote line was not created';
  end if;
  if (select count(*) from public.notifications where user_id='22222222-2222-4222-8222-222222222222' and kind='sale') <> 1 then
    raise exception 'Invoice-ready notification was not generated';
  end if;
  if (select count(*) from public.company_sales) <> 1 then
    raise exception 'Seller can see another seller sales or duplicate sale';
  end if;
  if (select quantity from public.products where id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa') <> 8 then
    raise exception 'Stock changed more than once on duplicate retry';
  end if;
  begin
    perform public.record_company_sale(
      current_setting('test.company_id')::uuid,
      '[{"product_id":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","quantity":99}]'::jsonb,
      'seller-b-overstock'
    );
    raise exception 'TEST_EXPECTED_STOCK_FAILURE_NOT_RAISED';
  exception when others then
    get stacked diagnostics v_msg = message_text;
    if v_msg = 'TEST_EXPECTED_STOCK_FAILURE_NOT_RAISED' or v_msg not like 'Stock insuffisant%' then
      raise exception 'Unexpected oversell test result: %',v_msg;
    end if;
  end;
  if (select quantity from public.products where id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa') <> 8 then
    raise exception 'Failed sale did not roll back stock';
  end if;
end
$$;
-- Registering a generated artifact creates a download-center notification.
set role authenticated;
select set_config('request.jwt.claim.sub','22222222-2222-4222-8222-222222222222',false);
insert into storage.objects(bucket_id,name,owner_id)
values ('user-documents','22222222-2222-4222-8222-222222222222/test.pdf','22222222-2222-4222-8222-222222222222');
insert into public.generated_files(user_id,company_id,invoice_id,file_name,storage_path,mime_type,size_bytes)
values ('22222222-2222-4222-8222-222222222222',current_setting('test.company_id')::uuid,
  current_setting('test.invoice_id')::uuid,'Facture-test.pdf','22222222-2222-4222-8222-222222222222/test.pdf','application/pdf',1200);
delete from public.generated_files where storage_path='22222222-2222-4222-8222-222222222222/test.pdf';
delete from storage.objects where bucket_id='user-documents' and name='22222222-2222-4222-8222-222222222222/test.pdf';
do $body$
begin
  if (select count(*) from public.generated_files where user_id=auth.uid()) <> 1 then
    raise exception 'Generated file metadata was not stored';
  end if;
  if (select count(*) from storage.objects where bucket_id='user-documents' and name='22222222-2222-4222-8222-222222222222/test.pdf') <> 1 then
    raise exception 'Seller deleted a company PDF storage object';
  end if;
  if (select count(*) from public.notifications where user_id=auth.uid() and kind='generated_file') <> 1 then
    raise exception 'Generated file download notification was not created';
  end if;
end
$body$;
reset role;

-- A non-member cannot cancel a company sale either.
set role authenticated;
select set_config('request.jwt.claim.sub','55555555-5555-4555-8555-555555555555',false);
do $body$
declare v_msg text;
begin
  begin
    perform public.cancel_company_sale(current_setting('test.sale_id')::uuid);
    raise exception 'TEST_EXPECTED_NON_MEMBER_CANCEL_DENIAL_NOT_RAISED';
  exception when others then
    get stacked diagnostics v_msg = message_text;
    if v_msg = 'TEST_EXPECTED_NON_MEMBER_CANCEL_DENIAL_NOT_RAISED' or v_msg <> 'Seul un responsable peut annuler cette vente' then
      raise exception 'Unexpected non-member cancellation result: %',v_msg;
    end if;
  end;
end
$body$;
reset role;

-- Seller C makes a separate sale and cannot see seller B's sale.
set role authenticated;
select set_config('request.jwt.claim.sub','33333333-3333-4333-8333-333333333333',false);
select (public.record_company_sale_v2(
  :'company_id',
  '[{"product_id":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","quantity":1}]'::jsonb,
  'seller-c-sale-0001',
  'Client test',
  '+237600000000',
  'mobile_money',
  'MOMO-TEST-001',
  50
)->>'sale_id') as sale_c_id \gset
select set_config('test.sale_c_id', :'sale_c_id', false);
select set_config('test.sale_c_invoice_id', (select invoice_id::text from public.company_sales where id=:'sale_c_id'::uuid), false);
do $body$
begin
  if (select count(*) from public.company_sales where id=current_setting('test.sale_c_id')::uuid and customer_name='Client test' and payment_method='mobile_money' and amount_paid=50) <> 1 then
    raise exception 'Customer and payment details were not saved on the sale';
  end if;
  if (select count(*) from public.invoices where id=current_setting('test.sale_c_invoice_id')::uuid and paid_amount=50 and status='partially_paid') <> 1 then
    raise exception 'Invoice payment status was not updated';
  end if;
  if (select count(*) from public.invoices where document_type='quote') <> 0 then
    raise exception 'Seller can read another seller quote';
  end if;
  if (select count(*) from public.cash_transactions where user_id=auth.uid() and category='sale' and amount=50) <> 1 then
    raise exception 'Sale payment cash entry was not created';
  end if;
end
$body$;

do $$
begin
  if (select count(*) from public.company_sales) <> 1 then
    raise exception 'Seller isolation failed';
  end if;
end
$$;
reset role;

-- Director sees both sellers' sales and can cancel a sale, restoring stock.
set role authenticated;
select set_config('request.jwt.claim.sub','44444444-4444-4444-8444-444444444444',false);
do $$
begin
  if (select count(*) from public.company_sales) <> 2 then
    raise exception 'Director cannot see all company sales';
  end if;
  if (select count(*) from public.invoices where document_type='invoice') <> 2 then
    raise exception 'Director cannot see all company invoices';
  end if;
end
$$;
select public.cancel_company_sale(:'sale_id'::uuid);
do $$
begin
  if (select quantity from public.products where id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa') <> 9 then
    raise exception 'Cancellation did not restore stock';
  end if;
  if (select status from public.company_sales where id=current_setting('test.sale_id')::uuid) <> 'cancelled' then
    raise exception 'Sale cancellation status was not recorded';
  end if;
  if (select status from public.invoices where id=current_setting('test.invoice_id')::uuid) <> 'cancelled' then
    raise exception 'Invoice was not cancelled with its sale';
  end if;
end
$$;
reset role;

-- Seller B cannot cancel seller C's sale; the owner can still see both.
set role authenticated;
select set_config('request.jwt.claim.sub','22222222-2222-4222-8222-222222222222',false);
do $$
declare v_msg text;
begin
  if (select count(*) from public.company_sales) <> 1 then
    raise exception 'Seller isolation failed after another seller sale';
  end if;
  begin
    perform public.cancel_company_sale(current_setting('test.sale_c_id')::uuid);
    raise exception 'TEST_EXPECTED_PERMISSION_FAILURE_NOT_RAISED';
  exception when others then
    get stacked diagnostics v_msg = message_text;
    if v_msg = 'TEST_EXPECTED_PERMISSION_FAILURE_NOT_RAISED' or v_msg <> 'Seul un responsable peut annuler cette vente' then
      raise exception 'Unexpected seller cancellation test result: %',v_msg;
    end if;
  end;
end
$$;
reset role;

set role authenticated;
select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',false);
do $body$
begin
  if (select count(*) from public.company_sales) <> 2 then
    raise exception 'Owner cannot see all company sales';
  end if;
  if (select count(*) from public.invoices where document_type='invoice') <> 2 then
    raise exception 'Owner cannot see all company invoices';
  end if;
end
$body$;
select public.cancel_company_sale(:'sale_c_id'::uuid);
do $body$
begin
  if (select quantity from public.products where id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa') <> 10 then
    raise exception 'Second cancellation did not restore the full stock';
  end if;
  if (select count(*) from public.cash_transactions where user_id='33333333-3333-4333-8333-333333333333' and category='refund' and amount=50) <> 1 then
    raise exception 'Paid sale cancellation did not reverse the cash entry';
  end if;
  if (select status from public.invoices where id=current_setting('test.sale_c_invoice_id')::uuid) <> 'cancelled' then
    raise exception 'Paid sale invoice was not cancelled';
  end if;
end
$body$;
reset role;

select 'PASS: company creation, membership roles, shared stock, server-side prices, idempotency, oversell rollback, seller isolation, director visibility and controlled cancellation' as test_result;


do $body$
begin
  if not exists (select 1 from pg_indexes where schemaname='public' and indexname='products_company_name_idx') then
    raise exception 'Missing shared product lookup index';
  end if;
  if not exists (select 1 from pg_indexes where schemaname='public' and indexname='company_sales_company_date_idx') then
    raise exception 'Missing company sales history index';
  end if;
  if not exists (select 1 from pg_indexes where schemaname='public' and indexname='generated_files_user_date_idx') then
    raise exception 'Missing generated file history index';
  end if;
  if not exists (select 1 from pg_indexes where schemaname='public' and indexname='generated_files_expiry_idx') then
    raise exception 'Missing generated file expiry index';
  end if;
  if (select count(*) from pg_policies where schemaname='storage' and tablename='objects' and policyname like 'Company % product images') < 3 then
    raise exception 'Expected company product image access policies are missing';
  end if;
  if not exists (select 1 from pg_indexes where schemaname='public' and indexname='companies_owner_id_idx') then
    raise exception 'Missing company owner index';
  end if;
  if not exists (select 1 from pg_indexes where schemaname='public' and indexname='company_sale_items_product_idx') then
    raise exception 'Missing sale item product index';
  end if;
  if not exists (select 1 from pg_indexes where schemaname='public' and indexname='generated_files_invoice_idx') then
    raise exception 'Missing generated file invoice index';
  end if;
  if (select count(*) from pg_policies where schemaname='public' and tablename='invoices' and cmd='SELECT') <> 1 then
    raise exception 'Invoice SELECT policies are not consolidated';
  end if;
  if (select count(*) from pg_policies where schemaname='public' and tablename='invoice_items' and cmd='SELECT') <> 1 then
    raise exception 'Invoice item SELECT policies are not consolidated';
  end if;

end
$body$;


-- Removing a seller revokes access to every company-scoped record, without deleting history.
reset role;
update public.company_memberships
set active=false, deleted_at=now()
where company_id=:'company_id'::uuid
  and user_id='22222222-2222-4222-8222-222222222222'
  and role='seller';

set role authenticated;
select set_config('request.jwt.claim.sub','22222222-2222-4222-8222-222222222222',false);
select set_config('test.company_id', :'company_id', false);
do $body$
declare v_msg text;
begin
  if public.company_role(current_setting('test.company_id')::uuid) is not null then
    raise exception 'Removed seller still has an active company role';
  end if;
  if (select count(*) from public.products where company_id=current_setting('test.company_id')::uuid) <> 0 then
    raise exception 'Removed seller can still read company products';
  end if;
  if (select count(*) from public.company_sales where company_id=current_setting('test.company_id')::uuid) <> 0 then
    raise exception 'Removed seller can still read company sales';
  end if;
  if (select count(*) from public.invoices where company_id=current_setting('test.company_id')::uuid) <> 0 then
    raise exception 'Removed seller can still read company invoices or quotes';
  end if;
  if (select count(*) from public.stock_movements where company_id=current_setting('test.company_id')::uuid) <> 0 then
    raise exception 'Removed seller can still read company stock movements';
  end if;
  if (select count(*) from public.cash_transactions where company_id=current_setting('test.company_id')::uuid) <> 0 then
    raise exception 'Removed seller can still read company cash transactions';
  end if;
  if (select count(*) from public.generated_files where company_id=current_setting('test.company_id')::uuid) <> 0 then
    raise exception 'Removed seller can still read company generated files';
  end if;
  if (select count(*) from storage.objects where bucket_id='user-documents' and name='22222222-2222-4222-8222-222222222222/test.pdf') <> 0 then
    raise exception 'Removed seller can still read company PDF storage objects';
  end if;
  if (select count(*) from public.notifications where kind='sale') <> 0 then
    raise exception 'Removed seller can still read company sale notifications';
  end if;
  begin
    perform public.record_company_sale(
      current_setting('test.company_id')::uuid,
      '[{"product_id":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","quantity":1}]'::jsonb,
      'removed-seller-sale-01'
    );
    raise exception 'TEST_EXPECTED_REMOVED_SELLER_DENIAL_NOT_RAISED';
  exception when others then
    get stacked diagnostics v_msg = message_text;
    if v_msg = 'TEST_EXPECTED_REMOVED_SELLER_DENIAL_NOT_RAISED' or v_msg <> 'Accès à cet espace refusé' then
      raise exception 'Unexpected removed seller access result: %',v_msg;
    end if;
  end;
end
$body$;
reset role;

set role authenticated;
select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',false);
do $body$
begin
  if (select count(*) from public.company_sales) <> 2 then
    raise exception 'Owner lost historical sales after seller removal';
  end if;
  if (select count(*) from public.invoices where document_type='quote') <> 1 then
    raise exception 'Owner lost historical quotes after seller removal';
  end if;
  if (select count(*) from public.stock_movements where reference='RESTOCK-TEST') <> 1 then
    raise exception 'Owner lost the seller historical stock movement after removal';
  end if;
  if (select count(*) from public.generated_files where company_id=current_setting('test.company_id')::uuid) <> 1 then
    raise exception 'Owner lost historical generated files after seller removal';
  end if;
  if (select count(*) from storage.objects where bucket_id='user-documents' and name='22222222-2222-4222-8222-222222222222/test.pdf') <> 1 then
    raise exception 'Owner cannot access the seller historical company PDF';
  end if;
end
$body$;
reset role;
select 'PASS: seller onboarding policies, product creation, quotes, and full RLS revocation while retaining owner history' as seller_revocation_result;
