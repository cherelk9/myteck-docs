-- Myteck Docs billing: 3-day trial, four plans, server-verified Fapshi payments.
-- Apply this migration only after reviewing the PR. It does not enable live payments.

create schema if not exists myteck_billing;
revoke all on schema myteck_billing from public, anon, authenticated;
grant usage on schema myteck_billing to authenticated, service_role;

create table if not exists public.user_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  plan_code text not null default 'premium_plus'
    check (plan_code in ('classique','vip','premium','premium_plus')),
  status text not null default 'trialing'
    check (status in ('trialing','active','expired','cancelled')),
  billing_interval text
    check (billing_interval is null or billing_interval in ('day','week','month','quarter','year')),
  trial_started_at timestamptz,
  trial_ends_at timestamptz,
  current_period_start timestamptz,
  current_period_end timestamptz,
  is_comped boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists user_subscriptions_status_end_idx
  on public.user_subscriptions(status, current_period_end, trial_ends_at);
alter table public.user_subscriptions enable row level security;
drop policy if exists user_subscriptions_read_own on public.user_subscriptions;
create policy user_subscriptions_read_own
  on public.user_subscriptions for select to authenticated
  using (user_id = (select auth.uid()));
grant select on public.user_subscriptions to authenticated;
grant all on public.user_subscriptions to service_role;

-- Fapshi is added to the existing payments ledger; invoice payments remain separate.
alter table public.payments drop constraint if exists payments_provider_check;
alter table public.payments add constraint payments_provider_check
  check (provider = any (array['campay'::text,'stripe'::text,'other'::text,'fapshi'::text]));

create unique index if not exists payment_events_provider_event_unique
  on public.payment_events(provider, provider_event_id)
  where provider_event_id is not null;

create or replace function myteck_billing.account_plan_rank(p_user_id uuid)
returns integer
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  v_email text;
  v_rank integer := 0;
begin
  if p_user_id is null then return 0; end if;

  select lower(u.email) into v_email
  from auth.users u
  where u.id = p_user_id;

  if v_email in ('ongouda.cherel.lionel@gmail.com','cherel.elembe@facsciences-uy1.cm') then
    return 4;
  end if;

  select case s.plan_code
    when 'classique' then 1
    when 'vip' then 2
    when 'premium' then 3
    when 'premium_plus' then 4
    else 0
  end
  into v_rank
  from public.user_subscriptions s
  where s.user_id = p_user_id
    and (
      s.is_comped = true
      or (s.status = 'trialing' and s.trial_ends_at > now())
      or (s.status = 'active' and s.current_period_end > now())
    )
  limit 1;

  return coalesce(v_rank, 0);
end;
$function$;

create or replace function myteck_billing.billing_plan_rank()
returns integer
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_rank integer := 0;
begin
  if v_user_id is null then return 0; end if;

  v_rank := myteck_billing.account_plan_rank(v_user_id);
  if v_rank > 0 then return v_rank; end if;

  -- Seller/director accounts inherit the subscription of the company owner.
  select coalesce(max(myteck_billing.account_plan_rank(c.owner_id)), 0)
  into v_rank
  from public.company_memberships m
  join public.companies c on c.id = m.company_id
  where m.user_id = v_user_id
    and m.active = true
    and m.deleted_at is null;

  return coalesce(v_rank, 0);
end;
$function$;

create or replace function myteck_billing.billing_has_access()
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select myteck_billing.billing_plan_rank() >= 1;
$function$;

create or replace function myteck_billing.billing_plan_at_least(p_min_plan text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select myteck_billing.billing_plan_rank() >= case p_min_plan
    when 'classique' then 1
    when 'vip' then 2
    when 'premium' then 3
    when 'premium_plus' then 4
    else 999
  end;
$function$;

revoke all on function myteck_billing.account_plan_rank(uuid) from public, anon, authenticated;
revoke all on function myteck_billing.billing_plan_rank() from public, anon, authenticated;
revoke all on function myteck_billing.billing_has_access() from public, anon;
revoke all on function myteck_billing.billing_plan_at_least(text) from public, anon;
grant execute on function myteck_billing.billing_has_access() to authenticated;
grant execute on function myteck_billing.billing_plan_at_least(text) to authenticated;

-- A small public wrapper is used by authenticated server routes to check a feature tier.
create or replace function public.billing_plan_at_least(p_min_plan text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select myteck_billing.billing_plan_at_least(p_min_plan);
$function$;
revoke all on function public.billing_plan_at_least(text) from public, anon;
grant execute on function public.billing_plan_at_least(text) to authenticated, service_role;

-- Restrictive policies add the billing condition without weakening existing ownership/RLS rules.
do $function$
declare
  v_table text;
begin
  foreach v_table in array array[
    'documents','generated_files','notifications',
    'companies','company_sales','company_sale_items',
    'products','stock_movements','customers','suppliers',
    'cash_transactions','customer_debts','debt_reminders',
    'invoices','invoice_items','invoice_payments'
  ] loop
    execute format('alter table public.%I enable row level security', v_table);
    execute format('drop policy if exists billing_subscription_required on public.%I', v_table);
    execute format(
      'create policy billing_subscription_required on public.%I as restrictive for all to authenticated using (myteck_billing.billing_has_access()) with check (myteck_billing.billing_has_access())',
      v_table
    );
  end loop;
end;
$function$;

-- Commercial inventory and sales start at VIP.
do $function$
declare
  v_table text;
begin
  foreach v_table in array array[
    'companies','company_sales','company_sale_items',
    'products','stock_movements','customers','suppliers'
  ] loop
    execute format('drop policy if exists billing_vip_required on public.%I', v_table);
    execute format(
      'create policy billing_vip_required on public.%I as restrictive for all to authenticated using (myteck_billing.billing_plan_at_least(''vip'')) with check (myteck_billing.billing_plan_at_least(''vip''))',
      v_table
    );
  end loop;
end;
$function$;

-- Storage objects must follow the same subscription checks as their database records.
alter table storage.objects enable row level security;
drop policy if exists billing_documents_storage_required on storage.objects;
create policy billing_documents_storage_required
  on storage.objects as restrictive for all to authenticated
  using (bucket_id <> 'user-documents' or myteck_billing.billing_has_access())
  with check (bucket_id <> 'user-documents' or myteck_billing.billing_has_access());

drop policy if exists billing_product_images_vip_required on storage.objects;
create policy billing_product_images_vip_required
  on storage.objects as restrictive for all to authenticated
  using (bucket_id not in ('product-images','company-product-images') or myteck_billing.billing_plan_at_least('vip'))
  with check (bucket_id not in ('product-images','company-product-images') or myteck_billing.billing_plan_at_least('vip'));

-- Invoices, debts and cash management start at Premium.
do $function$
declare
  v_table text;
begin
  foreach v_table in array array[
    'cash_transactions','customer_debts','debt_reminders',
    'invoices','invoice_items','invoice_payments'
  ] loop
    execute format('drop policy if exists billing_premium_required on public.%I', v_table);
    execute format(
      'create policy billing_premium_required on public.%I as restrictive for all to authenticated using (myteck_billing.billing_plan_at_least(''premium'')) with check (myteck_billing.billing_plan_at_least(''premium''))',
      v_table
    );
  end loop;
end;
$function$;

-- Keep the existing profile creation trigger and add a full-access 3-day Premium Plus trial.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_comped boolean := lower(coalesce(new.email,'')) in (
    'ongouda.cherel.lionel@gmail.com',
    'cherel.elembe@facsciences-uy1.cm'
  );
begin
  insert into public.profiles (id, full_name)
  values (new.id, new.raw_user_meta_data ->> 'full_name')
  on conflict (id) do nothing;

  if coalesce(new.raw_user_meta_data ->> 'account_type','') <> 'company_seller' then
  insert into public.user_subscriptions (
    user_id, plan_code, status, trial_started_at, trial_ends_at, is_comped
  ) values (
    new.id,
    'premium_plus',
    case when v_comped then 'active' else 'trialing' end,
    case when v_comped then null else now() end,
    case when v_comped then null else now() + interval '3 days' end,
    v_comped
  )
  on conflict (user_id) do nothing;
  end if;

  return new;
end;
$function$;

-- Existing accounts receive a one-time 3-day launch trial from migration time.
insert into public.user_subscriptions (
  user_id, plan_code, status, trial_started_at, trial_ends_at, is_comped
)
select
  u.id,
  'premium_plus',
  case when lower(coalesce(u.email,'')) in (
    'ongouda.cherel.lionel@gmail.com',
    'cherel.elembe@facsciences-uy1.cm'
  ) then 'active' else 'trialing' end,
  case when lower(coalesce(u.email,'')) in (
    'ongouda.cherel.lionel@gmail.com',
    'cherel.elembe@facsciences-uy1.cm'
  ) then null else now() end,
  case when lower(coalesce(u.email,'')) in (
    'ongouda.cherel.lionel@gmail.com',
    'cherel.elembe@facsciences-uy1.cm'
  ) then null else now() + interval '3 days' end,
  lower(coalesce(u.email,'')) in (
    'ongouda.cherel.lionel@gmail.com',
    'cherel.elembe@facsciences-uy1.cm'
  )
from auth.users u
where coalesce(u.raw_user_meta_data ->> 'account_type','') <> 'company_seller'
on conflict (user_id) do nothing;

-- Backfill the two owner accounts as permanently comped, including pre-existing rows.
update public.user_subscriptions s
set plan_code = 'premium_plus',
    status = 'active',
    billing_interval = null,
    trial_started_at = null,
    trial_ends_at = null,
    current_period_start = null,
    current_period_end = null,
    is_comped = true,
    updated_at = now()
from auth.users u
where u.id = s.user_id
  and lower(coalesce(u.email,'')) in (
    'ongouda.cherel.lionel@gmail.com',
    'cherel.elembe@facsciences-uy1.cm'
  );

-- Apply one provider-confirmed subscription payment exactly once.
create or replace function public.apply_fapshi_subscription_payment(
  p_trans_id text,
  p_external_id text,
  p_amount integer,
  p_status text,
  p_payload jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_payment public.payments%rowtype;
  v_plan text;
  v_interval text;
  v_days integer;
  v_start timestamptz;
  v_end timestamptz;
  v_new_status text;
begin
  if p_trans_id is null or length(p_trans_id) < 4
     or p_external_id is null
     or p_amount is null or p_amount < 100
     or p_status is null or p_status not in ('SUCCESSFUL','FAILED','EXPIRED','PENDING','CREATED') then
    raise exception 'Invalid Fapshi payment payload';
  end if;

  select * into v_payment
  from public.payments
  where id::text = p_external_id
    and provider = 'fapshi'
    and metadata ->> 'purpose' = 'subscription'
  for update;

  if not found then raise exception 'Subscription payment not found'; end if;
  if v_payment.amount <> p_amount then raise exception 'Payment amount mismatch'; end if;
  if v_payment.provider_reference is not null and v_payment.provider_reference <> p_trans_id then
    raise exception 'Fapshi transaction reference mismatch';
  end if;

  insert into public.payment_events(payment_id,provider,event_type,provider_event_id,payload)
  values (
    v_payment.id,
    'fapshi',
    'subscription_payment_' || lower(p_status),
    p_trans_id || ':' || lower(p_status),
    coalesce(p_payload,'{}'::jsonb)
  )
  on conflict (provider,provider_event_id) where provider_event_id is not null do nothing;

  if v_payment.status = 'successful' then
    return jsonb_build_object('ok',true,'already_applied',true);
  end if;

  if p_status = 'SUCCESSFUL' then
    v_plan := v_payment.metadata ->> 'plan_code';
    v_interval := v_payment.metadata ->> 'billing_interval';
    v_days := nullif(v_payment.metadata ->> 'duration_days','')::integer;

    if v_plan is null or v_plan not in ('classique','vip','premium','premium_plus')
       or v_interval is null or v_interval not in ('day','week','month','quarter','year')
       or v_days is null or v_days not in (1,7,30,90,365) then
      raise exception 'Subscription plan metadata is invalid';
    end if;

    update public.payments
    set status = 'successful',
        provider_reference = p_trans_id,
        updated_at = now(),
        metadata = metadata || jsonb_build_object('provider_status',p_status,'confirmed_at',now())
    where id = v_payment.id;

    select case
      when s.status = 'active' and s.current_period_end > now() then s.current_period_end
      else now()
    end
    into v_start
    from public.user_subscriptions s
    where s.user_id = v_payment.user_id;

    v_start := coalesce(v_start,now());
    v_end := v_start + make_interval(days => v_days);

    insert into public.user_subscriptions (
      user_id,plan_code,status,billing_interval,current_period_start,current_period_end,
      trial_started_at,trial_ends_at,is_comped,updated_at
    ) values (
      v_payment.user_id,v_plan,'active',v_interval,v_start,v_end,null,null,false,now()
    )
    on conflict (user_id) do update
    set plan_code = excluded.plan_code,
        status = 'active',
        billing_interval = excluded.billing_interval,
        current_period_start = excluded.current_period_start,
        current_period_end = excluded.current_period_end,
        trial_started_at = null,
        trial_ends_at = null,
        is_comped = false,
        updated_at = now();

    return jsonb_build_object('ok',true,'activated',true,'plan_code',v_plan,'current_period_end',v_end);
  end if;

  v_new_status := case
    when p_status = 'FAILED' then 'failed'
    when p_status = 'EXPIRED' then 'cancelled'
    else 'processing'
  end;

  update public.payments
  set status = v_new_status,
      provider_reference = p_trans_id,
      updated_at = now(),
      metadata = metadata || jsonb_build_object('provider_status',p_status)
  where id = v_payment.id;

  return jsonb_build_object('ok',true,'activated',false,'payment_status',v_new_status);
end;
$function$;

revoke all on function public.apply_fapshi_subscription_payment(text,text,integer,text,jsonb) from public, anon, authenticated;
grant execute on function public.apply_fapshi_subscription_payment(text,text,integer,text,jsonb) to service_role;
