-- Defense in depth for every exposed public table.
-- RLS remains responsible for row-level ownership checks.
-- Table-level TRUNCATE is not filtered by RLS and must never be granted to API roles.

do $$
declare
  t record;
begin
  for t in
    select schemaname, tablename
    from pg_tables
    where schemaname = 'public'
  loop
    execute format(
      'revoke truncate, references, trigger on table %I.%I from anon, authenticated',
      t.schemaname,
      t.tablename
    );
  end loop;
end
$$;

-- Subscription/payment processing is intentionally not exposed to browser clients.
revoke all privileges on table public.payments from anon, authenticated;
revoke all privileges on table public.payment_events from anon, authenticated;
