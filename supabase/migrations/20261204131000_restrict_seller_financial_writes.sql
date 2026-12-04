-- Sellers can create sales and quotes through the validated SECURITY DEFINER
-- RPCs. They must not be able to rewrite invoice, payment, or cash records
-- directly through PostgREST after those records have been created.

DROP POLICY IF EXISTS "Users insert own invoices" ON public.invoices;
CREATE POLICY "Users insert personal or managed company invoices"
ON public.invoices
FOR INSERT
TO authenticated
WITH CHECK (
  user_id = (SELECT auth.uid())
  AND (
    company_id IS NULL
    OR public.company_role(company_id) IN ('owner', 'director')
  )
  AND (
    customer_id IS NULL
    OR EXISTS (
      SELECT 1
      FROM public.customers c
      WHERE c.id = invoices.customer_id
        AND c.user_id = (SELECT auth.uid())
    )
  )
);

DROP POLICY IF EXISTS "Users update own or company invoices" ON public.invoices;
CREATE POLICY "Users update personal or managed company invoices"
ON public.invoices
FOR UPDATE
TO authenticated
USING (
  (company_id IS NULL AND user_id = (SELECT auth.uid()))
  OR (
    company_id IS NOT NULL
    AND public.company_role(company_id) IN ('owner', 'director')
  )
)
WITH CHECK (
  (company_id IS NULL AND user_id = (SELECT auth.uid()))
  OR (
    company_id IS NOT NULL
    AND public.company_role(company_id) IN ('owner', 'director')
  )
);

DROP POLICY IF EXISTS "Users insert own invoice items" ON public.invoice_items;
CREATE POLICY "Users insert personal or managed company invoice items"
ON public.invoice_items
FOR INSERT
TO authenticated
WITH CHECK (
  EXISTS (
    SELECT 1
    FROM public.invoices i
    WHERE i.id = invoice_items.invoice_id
      AND (
        (i.company_id IS NULL AND i.user_id = (SELECT auth.uid()))
        OR (
          i.company_id IS NOT NULL
          AND public.company_role(i.company_id) IN ('owner', 'director')
        )
      )
      AND (
        invoice_items.product_id IS NULL
        OR EXISTS (
          SELECT 1
          FROM public.products p
          WHERE p.id = invoice_items.product_id
            AND (
              (i.company_id IS NULL AND p.user_id = (SELECT auth.uid()) AND p.company_id IS NULL)
              OR (
                i.company_id IS NOT NULL
                AND p.company_id = i.company_id
                AND public.is_company_member(i.company_id)
              )
            )
        )
      )
  )
);

DROP POLICY IF EXISTS "Users update own invoice items" ON public.invoice_items;
CREATE POLICY "Users update personal or managed company invoice items"
ON public.invoice_items
FOR UPDATE
TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.invoices i
    WHERE i.id = invoice_items.invoice_id
      AND (
        (i.company_id IS NULL AND i.user_id = (SELECT auth.uid()))
        OR (
          i.company_id IS NOT NULL
          AND public.company_role(i.company_id) IN ('owner', 'director')
        )
      )
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1
    FROM public.invoices i
    WHERE i.id = invoice_items.invoice_id
      AND (
        (i.company_id IS NULL AND i.user_id = (SELECT auth.uid()))
        OR (
          i.company_id IS NOT NULL
          AND public.company_role(i.company_id) IN ('owner', 'director')
        )
      )
      AND (
        invoice_items.product_id IS NULL
        OR EXISTS (
          SELECT 1
          FROM public.products p
          WHERE p.id = invoice_items.product_id
            AND (
              (i.company_id IS NULL AND p.user_id = (SELECT auth.uid()) AND p.company_id IS NULL)
              OR (
                i.company_id IS NOT NULL
                AND p.company_id = i.company_id
                AND public.is_company_member(i.company_id)
              )
            )
        )
      )
  )
);

DROP POLICY IF EXISTS "Users manage personal or active company cash transactions" ON public.cash_transactions;
CREATE POLICY "Users manage personal or managed company cash transactions"
ON public.cash_transactions
FOR ALL
TO authenticated
USING (
  (company_id IS NULL AND user_id = (SELECT auth.uid()))
  OR (
    company_id IS NOT NULL
    AND public.company_role(company_id) IN ('owner', 'director')
  )
)
WITH CHECK (
  (company_id IS NULL AND user_id = (SELECT auth.uid()))
  OR (
    company_id IS NOT NULL
    AND public.company_role(company_id) IN ('owner', 'director')
  )
);

DROP POLICY IF EXISTS "Users manage own invoice payments" ON public.invoice_payments;
CREATE POLICY "Users manage personal or managed company invoice payments"
ON public.invoice_payments
FOR ALL
TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.invoices i
    WHERE i.id = invoice_payments.invoice_id
      AND (
        (
          i.company_id IS NULL
          AND i.user_id = (SELECT auth.uid())
          AND invoice_payments.user_id = (SELECT auth.uid())
        )
        OR (
          i.company_id IS NOT NULL
          AND public.company_role(i.company_id) IN ('owner', 'director')
        )
      )
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1
    FROM public.invoices i
    WHERE i.id = invoice_payments.invoice_id
      AND (
        (
          i.company_id IS NULL
          AND i.user_id = (SELECT auth.uid())
          AND invoice_payments.user_id = (SELECT auth.uid())
        )
        OR (
          i.company_id IS NOT NULL
          AND public.company_role(i.company_id) IN ('owner', 'director')
        )
      )
  )
);

DROP POLICY IF EXISTS "Create personal or company member products" ON public.products;
CREATE POLICY "Create personal or authorized company products"
ON public.products
FOR INSERT
TO authenticated
WITH CHECK (
  user_id = (SELECT auth.uid())
  AND (
    company_id IS NULL
    OR public.company_role(company_id) IN ('owner', 'director')
    OR (
      public.company_role(company_id) = 'seller'
      AND purchase_price = 0
      AND min_quantity = 0
    )
  )
);

-- Database-level financial invariants. Existing data was checked and has
-- no rows violating these constraints.
ALTER TABLE public.products
  ADD CONSTRAINT products_quantity_nonnegative CHECK (quantity >= 0),
  ADD CONSTRAINT products_purchase_price_nonnegative CHECK (purchase_price >= 0),
  ADD CONSTRAINT products_sale_price_nonnegative CHECK (sale_price >= 0),
  ADD CONSTRAINT products_min_quantity_nonnegative CHECK (min_quantity >= 0);

ALTER TABLE public.invoices
  ADD CONSTRAINT invoices_subtotal_nonnegative CHECK (subtotal >= 0),
  ADD CONSTRAINT invoices_tax_total_nonnegative CHECK (tax_total >= 0),
  ADD CONSTRAINT invoices_total_nonnegative CHECK (total >= 0),
  ADD CONSTRAINT invoices_paid_amount_valid CHECK (paid_amount >= 0 AND paid_amount <= total);

ALTER TABLE public.invoice_items
  ADD CONSTRAINT invoice_items_quantity_positive CHECK (quantity > 0),
  ADD CONSTRAINT invoice_items_unit_price_nonnegative CHECK (unit_price >= 0),
  ADD CONSTRAINT invoice_items_tax_rate_valid CHECK (tax_rate >= 0 AND tax_rate <= 100),
  ADD CONSTRAINT invoice_items_line_total_nonnegative CHECK (line_total >= 0);

ALTER TABLE public.company_sales
  ADD CONSTRAINT company_sales_total_nonnegative CHECK (total >= 0);

ALTER TABLE public.company_sale_items
  ADD CONSTRAINT company_sale_items_quantity_positive CHECK (quantity > 0),
  ADD CONSTRAINT company_sale_items_unit_price_nonnegative CHECK (unit_price >= 0),
  ADD CONSTRAINT company_sale_items_line_total_nonnegative CHECK (line_total >= 0);

ALTER TABLE public.cash_transactions
  ADD CONSTRAINT cash_transactions_amount_positive CHECK (amount > 0);

ALTER TABLE public.invoice_payments
  ADD CONSTRAINT invoice_payments_amount_positive CHECK (amount > 0);

ALTER TABLE public.customer_debts
  ADD CONSTRAINT customer_debts_amounts_valid
  CHECK (total_amount > 0 AND paid_amount >= 0 AND paid_amount <= total_amount);

ALTER TABLE public.stock_movements
  ADD CONSTRAINT stock_movements_amounts_valid
  CHECK (quantity > 0 AND (unit_cost IS NULL OR unit_cost >= 0) AND (sale_price IS NULL OR sale_price >= 0));
