CREATE TABLE public.payment_orders (
 order_id text PRIMARY KEY,
 user_id uuid NOT NULL,
 capture_id text UNIQUE,
 fulfilled_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.payment_orders TO authenticated;
GRANT ALL ON public.payment_orders TO service_role;
ALTER TABLE public.payment_orders ENABLE ROW LEVEL SECURITY;
CREATE POLICY "read own payment orders" ON public.payment_orders FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));
CREATE INDEX payment_orders_user_idx ON public.payment_orders(user_id);
CREATE OR REPLACE FUNCTION public.fulfill_pro_payment(p_order_id text, p_user_id uuid, p_capture_id text)
RETURNS timestamptz LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE o public.payment_orders; current_end timestamptz; next_end timestamptz;
BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended(p_user_id::text, 0));
 SELECT * INTO o FROM public.payment_orders WHERE order_id = p_order_id AND user_id = p_user_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Unknown payment order'; END IF;
 SELECT pro_until INTO current_end FROM public.subscriptions WHERE user_id = p_user_id;
 IF o.fulfilled_at IS NOT NULL THEN RETURN current_end; END IF;
 IF EXISTS (SELECT 1 FROM public.subscriptions WHERE last_paypal_capture_id = p_capture_id) THEN
  UPDATE public.payment_orders SET capture_id = p_capture_id, fulfilled_at = now() WHERE order_id = p_order_id;
  RETURN current_end;
 END IF;
 next_end := greatest(coalesce(current_end, now()), now()) + interval '1 month';
 UPDATE public.payment_orders SET capture_id = p_capture_id, fulfilled_at = now() WHERE order_id = p_order_id;
 INSERT INTO public.subscriptions(user_id, plan, pro_until, last_paypal_capture_id, updated_at)
 VALUES(p_user_id, 'pro', next_end, p_capture_id, now())
 ON CONFLICT(user_id) DO UPDATE SET plan = 'pro', pro_until = next_end, last_paypal_capture_id = p_capture_id, updated_at = now();
 RETURN next_end;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.fulfill_pro_payment(text,uuid,text) FROM public,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.fulfill_pro_payment(text,uuid,text) TO service_role;