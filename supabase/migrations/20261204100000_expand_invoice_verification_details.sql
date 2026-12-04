-- Le même code de vérification couvre les factures de vente partagée et les factures personnelles.
create or replace function public.verify_company_invoice(p_token uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'valid', true,
    'invoice_number', i.invoice_number,
    'issue_date', i.issue_date,
    'created_at', coalesce(s.created_at,i.created_at),
    'total', i.total,
    'currency', i.currency,
    'status', i.status,
    'company', coalesce(c.name,'MyTeck Docs'),
    'customer', coalesce(s.customer_name,cust.name,'Client non renseigné'),
    'created_by', coalesce((select p.full_name from public.profiles p where p.id=coalesce(s.seller_id,i.user_id)), 'Utilisateur MyTeck Docs'),
    'items', case
      when s.id is not null then coalesce((
        select jsonb_agg(jsonb_build_object('description',si.description,'quantity',si.quantity,'unit_price',si.unit_price,'line_total',si.line_total) order by si.created_at)
        from public.company_sale_items si where si.sale_id=s.id
      ),'[]'::jsonb)
      else coalesce((
        select jsonb_agg(jsonb_build_object('description',ii.description,'quantity',ii.quantity,'unit_price',ii.unit_price,'line_total',ii.line_total) order by ii.created_at)
        from public.invoice_items ii where ii.invoice_id=i.id
      ),'[]'::jsonb)
    end
  )
  from public.invoices i
  left join public.company_sales s on s.invoice_id=i.id
  left join public.companies c on c.id=s.company_id
  left join public.customers cust on cust.id=i.customer_id
  where i.verification_token=p_token
  limit 1
$$;
revoke all on function public.verify_company_invoice(uuid) from public;
grant execute on function public.verify_company_invoice(uuid) to anon, authenticated;
