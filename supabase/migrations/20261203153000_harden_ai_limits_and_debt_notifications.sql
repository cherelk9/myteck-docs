-- Harden AI usage and keep due-debt notifications server-controlled.
-- The private counter is writable only by the SECURITY DEFINER function.

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table if not exists private.ai_request_limits (
  user_id uuid primary key,
  window_started_at timestamptz not null,
  request_count integer not null check (request_count >= 0)
);
revoke all on table private.ai_request_limits from public, anon, authenticated;

create or replace function public.consume_ai_request_limit()
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_count integer;
begin
  if v_user_id is null then
    return false;
  end if;

  insert into private.ai_request_limits(user_id, window_started_at, request_count)
  values (v_user_id, pg_catalog.now(), 1)
  on conflict (user_id) do update
  set
    window_started_at = case
      when private.ai_request_limits.window_started_at <= pg_catalog.now() - interval '10 minutes'
        then pg_catalog.now()
      else private.ai_request_limits.window_started_at
    end,
    request_count = case
      when private.ai_request_limits.window_started_at <= pg_catalog.now() - interval '10 minutes'
        then 1
      else private.ai_request_limits.request_count + 1
    end
  returning request_count into v_count;

  return v_count <= 10;
end;
$function$;

revoke all on function public.consume_ai_request_limit() from public, anon;
grant execute on function public.consume_ai_request_limit() to authenticated;

create or replace function public.create_due_debt_notification(p_reminder_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_reminder public.debt_reminders%rowtype;
  v_debt public.customer_debts%rowtype;
  v_balance numeric;
  v_phone text;
begin
  if v_user_id is null then
    return false;
  end if;

  select * into v_reminder
  from public.debt_reminders
  where id = p_reminder_id
    and user_id = v_user_id
    and status = 'pending'
    and reminder_at <= pg_catalog.now()
  for update;

  if not found then
    return false;
  end if;

  select * into v_debt
  from public.customer_debts
  where id = v_reminder.debt_id
    and user_id = v_user_id;

  if not found then
    return false;
  end if;

  if v_debt.status in ('paid', 'cancelled') then
    update public.debt_reminders
    set status = 'dismissed'
    where id = v_reminder.id and user_id = v_user_id;
    return true;
  end if;

  v_balance := greatest(0, coalesce(v_debt.total_amount, 0) - coalesce(v_debt.paid_amount, 0));
  v_phone := case
    when nullif(v_debt.customer_phone, '') is not null
      then ' Téléphone : ' || v_debt.customer_phone || '.'
    else ' Aucun numéro de téléphone renseigné.'
  end;

  update public.debt_reminders
  set status = 'notified', notified_at = pg_catalog.now()
  where id = v_reminder.id and user_id = v_user_id;

  insert into public.notifications(user_id, title, message, kind, metadata)
  values (
    v_user_id,
    'Échéance de dette aujourd’hui',
    v_debt.customer_name || ' doit ' ||
      pg_catalog.to_char(v_balance, 'FM999999999999990') || ' FCFA.' || v_phone,
    'debt_due',
    pg_catalog.jsonb_build_object('debt_id', v_debt.id)
  );

  return true;
end;
$function$;

revoke all on function public.create_due_debt_notification(uuid) from public, anon;
grant execute on function public.create_due_debt_notification(uuid) to authenticated;
