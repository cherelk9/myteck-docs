-- Defense in depth: anonymous clients only need to read published templates
-- and verify invoices through the deliberately public, token-protected RPC.
-- RLS does not protect TRUNCATE or replace SQL privilege restrictions.

DO $$
DECLARE
  t record;
BEGIN
  FOR t IN
    SELECT schemaname, tablename
    FROM pg_tables
    WHERE schemaname = 'public'
  LOOP
    EXECUTE format(
      'REVOKE ALL PRIVILEGES ON TABLE %I.%I FROM anon',
      t.schemaname,
      t.tablename
    );
  END LOOP;
END
$$;

GRANT SELECT ON TABLE public.document_templates TO anon;

-- Remove anonymous direct function execution, including the implicit
-- PUBLIC execute grant. Keep only the public invoice-verification endpoint.
REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA public FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.verify_company_invoice(uuid) TO anon;

-- Prevent future objects created by the postgres migration owner from
-- inheriting broad anonymous privileges by default.
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE ALL ON TABLES FROM anon;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE ALL ON SEQUENCES FROM anon;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC, anon;
