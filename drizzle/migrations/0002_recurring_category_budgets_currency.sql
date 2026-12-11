ALTER TABLE public.budgets ADD COLUMN currency text NOT NULL DEFAULT 'EUR'
  CHECK (currency IN ('EUR','USD','GBP','CHF','SEK','NOK','DKK','PLN','CZK','CAD','AUD','JPY','INR','BRL','MXN'));

CREATE TABLE public.category_budgets (
  user_id uuid NOT NULL DEFAULT auth.uid(),
  category text NOT NULL CHECK (category IN ('Food','Transport','Shopping','Bills','Home','Health','Fun','Travel','Other')),
  amount numeric(12,2) NOT NULL CHECK (amount > 0 AND amount <= 10000000),
  PRIMARY KEY (user_id, category)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.category_budgets TO authenticated;
ALTER TABLE public.category_budgets ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own category budgets" ON public.category_budgets FOR ALL TO authenticated
  USING (user_id = (select auth.uid())) WITH CHECK (user_id = (select auth.uid()));

CREATE TABLE public.recurring_expenses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  amount numeric(12,2) NOT NULL CHECK (amount > 0 AND amount <= 1000000),
  category text NOT NULL CHECK (category IN ('Food','Transport','Shopping','Bills','Home','Health','Fun','Travel','Other')),
  note text CHECK (note IS NULL OR char_length(note) <= 200),
  day_of_month int NOT NULL CHECK (day_of_month BETWEEN 1 AND 31),
  next_month date NOT NULL DEFAULT date_trunc('month', current_date)::date,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX recurring_user_idx ON public.recurring_expenses (user_id, created_at);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.recurring_expenses TO authenticated;
ALTER TABLE public.recurring_expenses ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own recurring" ON public.recurring_expenses FOR ALL TO authenticated
  USING (user_id = (select auth.uid())) WITH CHECK (user_id = (select auth.uid()));

CREATE OR REPLACE FUNCTION public.validate_recurring()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF (SELECT count(*) FROM public.recurring_expenses WHERE user_id = NEW.user_id) >= 100 THEN
    RAISE EXCEPTION 'Recurring limit reached';
  END IF;
  RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.validate_recurring() FROM public, anon, authenticated;
CREATE TRIGGER recurring_validate BEFORE INSERT ON public.recurring_expenses
  FOR EACH ROW EXECUTE FUNCTION public.validate_recurring();

-- Adds each due recurring expense for the calling user, catching up missed months.
CREATE OR REPLACE FUNCTION public.apply_recurring_expenses()
RETURNS int LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE r record; m date; d date; n int := 0;
BEGIN
  FOR r IN SELECT * FROM public.recurring_expenses WHERE user_id = auth.uid() ORDER BY created_at FOR UPDATE LOOP
    FOR m IN SELECT g::date FROM generate_series(r.next_month, date_trunc('month', current_date)::date, interval '1 month') g LOOP
      d := least(m + (r.day_of_month - 1), (m + interval '1 month - 1 day')::date);
      EXIT WHEN d > current_date;
      INSERT INTO public.expenses (user_id, amount, category, note, spent_on) VALUES (r.user_id, r.amount, r.category, r.note, d);
      UPDATE public.recurring_expenses SET next_month = (m + interval '1 month')::date WHERE id = r.id;
      n := n + 1;
    END LOOP;
  END LOOP;
  RETURN n;
END $$;
REVOKE EXECUTE ON FUNCTION public.apply_recurring_expenses() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.apply_recurring_expenses() TO authenticated;