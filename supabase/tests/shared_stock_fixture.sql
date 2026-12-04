\set ON_ERROR_STOP on
create role anon nologin;
create role authenticated nologin;
create schema auth;
create schema storage;
create table storage.buckets (
  id text primary key,
  name text not null,
  public boolean not null default false,
  file_size_limit bigint,
  allowed_mime_types text[]
);
create table storage.objects (
  id uuid primary key default gen_random_uuid(),
  bucket_id text not null references storage.buckets(id),
  name text not null,
  owner_id uuid
);
create function storage.foldername(name text) returns text[]
language sql immutable
as $body$ select (string_to_array(name, '/'))[1:greatest(array_length(string_to_array(name, '/'),1)-1,0)] $body$;
alter table storage.objects enable row level security;

grant usage on schema storage to authenticated;
grant select,insert,update,delete on storage.objects to authenticated;
create table auth.users(id uuid primary key);
create function auth.uid() returns uuid
language sql stable
as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
create function auth.jwt() returns jsonb
language sql stable
as $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
insert into storage.buckets(id,name,public)
values ('user-documents','user-documents',false)
on conflict (id) do nothing;
create policy "Users upload own document files"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'user-documents'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);
grant usage on schema auth to authenticated;
grant execute on function auth.uid() to authenticated;

insert into auth.users(id) values
('11111111-1111-4111-8111-111111111111'),
('22222222-2222-4222-8222-222222222222'),
('33333333-3333-4333-8333-333333333333'),
('44444444-4444-4444-8444-444444444444'),
('55555555-5555-4555-8555-555555555555');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text
);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  sku text,
  name text not null,
  category text,
  unit text not null default 'unité',
  purchase_price numeric not null default 0 check (purchase_price >= 0),
  sale_price numeric not null default 0 check (sale_price >= 0),
  quantity numeric not null default 0 check (quantity >= 0),
  min_quantity numeric not null default 0 check (min_quantity >= 0),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.stock_movements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete restrict,
  movement_type text not null check (movement_type in ('purchase','sale','adjustment','return')),
  quantity numeric not null check (quantity > 0),
  unit_cost numeric not null default 0 check (unit_cost >= 0),
  reference text,
  notes text,
  occurred_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

alter table public.products enable row level security;
alter table public.stock_movements enable row level security;
create policy "Users manage own products" on public.products for all to authenticated
using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()));
create policy "Users manage own stock movements" on public.stock_movements for all to authenticated
using (
  user_id = (select auth.uid())
  and exists (select 1 from public.products p where p.id=product_id and p.user_id=(select auth.uid()))
)
with check (
  user_id = (select auth.uid())
  and exists (select 1 from public.products p where p.id=product_id and p.user_id=(select auth.uid()))
);
grant select,insert,update,delete on public.products, public.stock_movements to authenticated;

create table public.customers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null
);
alter table public.customers enable row level security;
create policy "Users read own customers" on public.customers for select to authenticated
using (user_id = (select auth.uid()));
grant select on public.customers to authenticated;

create table public.invoices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  customer_id uuid,
  invoice_number text not null,
  document_type text not null default 'invoice',
  status text not null default 'draft',
  issue_date date not null default current_date,
  due_date date,
  currency text not null default 'XAF',
  subtotal numeric not null default 0,
  tax_total numeric not null default 0,
  total numeric not null default 0,
  paid_amount numeric not null default 0,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.invoice_items (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.invoices(id) on delete cascade,
  product_id uuid,
  description text not null,
  quantity numeric not null default 1,
  unit_price numeric not null default 0,
  tax_rate numeric not null default 0,
  line_total numeric not null default 0,
  created_at timestamptz not null default now()
);
create table public.cash_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  transaction_type text not null,
  category text not null,
  description text not null,
  amount numeric not null,
  transaction_date date not null default current_date,
  reference text,
  created_at timestamptz not null default now()
);
grant select,insert on public.cash_transactions to authenticated;
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  message text not null default '',
  kind text not null default 'info',
  read_at timestamptz,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
alter table public.invoices enable row level security;
alter table public.invoice_items enable row level security;
alter table public.notifications enable row level security;
create policy "Users manage own invoices" on public.invoices for all to authenticated
using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "Users manage own invoice items" on public.invoice_items for all to authenticated
using (exists(select 1 from public.invoices i where i.id=invoice_id and i.user_id=(select auth.uid())))
with check (exists(select 1 from public.invoices i where i.id=invoice_id and i.user_id=(select auth.uid())));
create policy "Users read own notifications" on public.notifications for select to authenticated
using (user_id = (select auth.uid()));
grant select,insert,update,delete on public.invoices,public.invoice_items,public.notifications to authenticated;

insert into public.products(id,user_id,sku,name,purchase_price,sale_price,quantity)
values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','11111111-1111-4111-8111-111111111111','SKU-1','Produit test',50,100,10);
insert into public.stock_movements(user_id,product_id,movement_type,quantity,unit_cost,reference)
values ('11111111-1111-4111-8111-111111111111','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','purchase',10,50,'INIT');
