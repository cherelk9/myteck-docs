-- Defense in depth for all exposed public tables.
-- RLS protects individual rows; SQL privileges define which API roles may touch tables.
-- In particular, TRUNCATE bypasses RLS.

do $$
declare
  t record;
begin
  for t in
    select schemaname, tablename
    from pg_tables
    where schemaname = 'public'
  loop
    execute format('revoke all privileges on table %I.%I from anon', t.schemaname, t.tablename);
    execute format('revoke truncate, references, trigger on table %I.%I from authenticated', t.schemaname, t.tablename);
  end loop;
end
$$;

-- Published templates are the only public table content intentionally readable without login.
grant select on table public.document_templates to anon;

-- Payment processing is not implemented; browser roles must not access these tables.
revoke all privileges on table public.payments from anon, authenticated;
revoke all privileges on table public.payment_events from anon, authenticated;

-- Explicit deny policy is defense in depth and also documents the intended access model.
drop policy if exists "No client access to payment events" on public.payment_events;
create policy "No client access to payment events"
on public.payment_events
for all
to anon, authenticated
using (false)
with check (false);
