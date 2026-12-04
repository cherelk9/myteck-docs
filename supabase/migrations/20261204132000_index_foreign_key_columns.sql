-- Index foreign-key columns used by joins and referential checks.
CREATE INDEX IF NOT EXISTS customer_debts_customer_id_idx
  ON public.customer_debts (customer_id);
CREATE INDEX IF NOT EXISTS invoice_payments_invoice_id_idx
  ON public.invoice_payments (invoice_id);
CREATE INDEX IF NOT EXISTS invoices_customer_id_idx
  ON public.invoices (customer_id);
CREATE INDEX IF NOT EXISTS notifications_user_id_idx
  ON public.notifications (user_id);
CREATE INDEX IF NOT EXISTS payment_events_payment_id_idx
  ON public.payment_events (payment_id);
CREATE INDEX IF NOT EXISTS payments_document_id_idx
  ON public.payments (document_id);
CREATE INDEX IF NOT EXISTS stock_movements_product_id_idx
  ON public.stock_movements (product_id);
