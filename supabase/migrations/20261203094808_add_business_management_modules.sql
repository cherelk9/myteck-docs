-- MyTeck Docs — modules de gestion commerciale, comptable et suivi des dettes
-- Ajout uniquement : aucune table ni donnée existante n'est supprimée.

create table if not exists public.customers (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  name text not null, phone text, email text, address text, notes text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.suppliers (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  name text not null, phone text, email text, address text, notes text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.products (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  sku text, name text not null, category text, unit text not null default 'unité',
  purchase_price numeric(14,2) not null default 0 check (purchase_price >= 0),
  sale_price numeric(14,2) not null default 0 check (sale_price >= 0),
  quantity numeric(14,3) not null default 0 check (quantity >= 0),
  min_quantity numeric(14,3) not null default 0 check (min_quantity >= 0),
  active boolean not null default true, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create unique index if not exists products_user_sku_unique on public.products(user_id, sku) where sku is not null and sku <> '';
create table if not exists public.stock_movements (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete restrict,
  movement_type text not null check (movement_type in ('purchase','sale','adjustment','return')),
  quantity numeric(14,3) not null check (quantity > 0), unit_cost numeric(14,2) not null default 0 check (unit_cost >= 0),
  reference text, notes text, occurred_at timestamptz not null default now(), created_at timestamptz not null default now()
);
create table if not exists public.invoices (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  customer_id uuid references public.customers(id) on delete set null, invoice_number text not null,
  document_type text not null default 'invoice' check (document_type in ('quote','invoice','receipt')),
  status text not null default 'draft' check (status in ('draft','sent','partially_paid','paid','overdue','cancelled')),
  issue_date date not null default current_date, due_date date, currency text not null default 'XAF',
  subtotal numeric(14,2) not null default 0 check (subtotal >= 0), tax_total numeric(14,2) not null default 0 check (tax_total >= 0),
  total numeric(14,2) not null default 0 check (total >= 0), paid_amount numeric(14,2) not null default 0 check (paid_amount >= 0 and paid_amount <= total),
  notes text, created_at timestamptz not null default now(), updated_at timestamptz not null default now(), unique(user_id, invoice_number)
);
create table if not exists public.invoice_items (
  id uuid primary key default gen_random_uuid(), invoice_id uuid not null references public.invoices(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null, description text not null,
  quantity numeric(14,3) not null default 1 check (quantity > 0), unit_price numeric(14,2) not null default 0 check (unit_price >= 0),
  tax_rate numeric(6,3) not null default 0 check (tax_rate >= 0), line_total numeric(14,2) not null default 0 check (line_total >= 0),
  created_at timestamptz not null default now()
);
create table if not exists public.invoice_payments (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  invoice_id uuid not null references public.invoices(id) on delete cascade, amount numeric(14,2) not null check (amount > 0),
  payment_method text not null default 'cash', reference text, notes text, paid_at timestamptz not null default now(), created_at timestamptz not null default now()
);
create table if not exists public.cash_transactions (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  transaction_type text not null check (transaction_type in ('income','expense')), category text not null default 'other',
  description text not null, amount numeric(14,2) not null check (amount > 0), currency text not null default 'XAF',
  transaction_date date not null default current_date, reference text, created_at timestamptz not null default now()
);
create table if not exists public.customer_debts (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  customer_id uuid references public.customers(id) on delete set null, customer_name text not null, customer_phone text,
  description text, total_amount numeric(14,2) not null check (total_amount > 0),
  paid_amount numeric(14,2) not null default 0 check (paid_amount >= 0 and paid_amount <= total_amount),
  currency text not null default 'XAF', due_date date not null,
  status text not null default 'open' check (status in ('open','partially_paid','paid','cancelled')),
  notes text, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.debt_reminders (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  debt_id uuid not null references public.customer_debts(id) on delete cascade, reminder_at timestamptz not null,
  status text not null default 'pending' check (status in ('pending','notified','dismissed')),
  notified_at timestamptz, created_at timestamptz not null default now(), unique(debt_id, reminder_at)
);

create index if not exists customers_user_name_idx on public.customers(user_id, name);
create index if not exists suppliers_user_name_idx on public.suppliers(user_id, name);
create index if not exists products_user_name_idx on public.products(user_id, name);
create index if not exists stock_movements_user_date_idx on public.stock_movements(user_id, occurred_at desc);
create index if not exists invoices_user_date_idx on public.invoices(user_id, issue_date desc);
create index if not exists invoice_payments_user_date_idx on public.invoice_payments(user_id, paid_at desc);
create index if not exists cash_transactions_user_date_idx on public.cash_transactions(user_id, transaction_date desc);
create index if not exists customer_debts_user_due_idx on public.customer_debts(user_id, due_date);
create index if not exists debt_reminders_user_time_idx on public.debt_reminders(user_id, reminder_at, status);

alter table public.customers enable row level security;
alter table public.suppliers enable row level security;
alter table public.products enable row level security;
alter table public.stock_movements enable row level security;
alter table public.invoices enable row level security;
alter table public.invoice_items enable row level security;
alter table public.invoice_payments enable row level security;
alter table public.cash_transactions enable row level security;
alter table public.customer_debts enable row level security;
alter table public.debt_reminders enable row level security;

create policy "Users manage own customers" on public.customers for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Users manage own suppliers" on public.suppliers for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Users manage own products" on public.products for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Users manage own stock movements" on public.stock_movements for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Users manage own invoices" on public.invoices for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Users manage own invoice items" on public.invoice_items for all to authenticated
using (exists (select 1 from public.invoices i where i.id = invoice_id and i.user_id = (select auth.uid())))
with check (exists (select 1 from public.invoices i where i.id = invoice_id and i.user_id = (select auth.uid())));
create policy "Users manage own invoice payments" on public.invoice_payments for all to authenticated
using ((select auth.uid()) = user_id and exists (select 1 from public.invoices i where i.id = invoice_id and i.user_id = (select auth.uid())))
with check ((select auth.uid()) = user_id and exists (select 1 from public.invoices i where i.id = invoice_id and i.user_id = (select auth.uid())));
create policy "Users manage own cash transactions" on public.cash_transactions for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Users manage own customer debts" on public.customer_debts for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Users manage own debt reminders" on public.debt_reminders for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

grant select, insert, update, delete on public.customers, public.suppliers, public.products, public.stock_movements, public.invoices, public.invoice_items, public.invoice_payments, public.cash_transactions, public.customer_debts, public.debt_reminders to authenticated;
