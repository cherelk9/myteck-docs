-- Données de vérification lisibles depuis le code-barres imprimé sur la facture.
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
    'created_at', s.created_at,
    'total', i.total,
    'currency', i.currency,
    'status', i.status,
    'company', c.name,
    'customer', coalesce(s.customer_name,'Client non renseigné'),
    'created_by', coalesce((select p.full_name from public.profiles p where p.id=s.seller_id), 'Utilisateur MyTeck Docs'),
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
        'description', si.description,
        'quantity', si.quantity,
        'unit_price', si.unit_price,
        'line_total', si.line_total
      ) order by si.created_at)
      from public.company_sale_items si where si.sale_id=s.id
    ), '[]'::jsonb)
  )
  from public.invoices i
  join public.company_sales s on s.invoice_id=i.id
  join public.companies c on c.id=s.company_id
  where i.verification_token=p_token
  limit 1
$$;
revoke all on function public.verify_company_invoice(uuid) from public;
grant execute on function public.verify_company_invoice(uuid) to anon, authenticated;
