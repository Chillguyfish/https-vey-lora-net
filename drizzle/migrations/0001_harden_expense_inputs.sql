ALTER TABLE public.expenses
  ADD CONSTRAINT expenses_note_len CHECK (note IS NULL OR char_length(note) <= 200),
  ADD CONSTRAINT expenses_amount_max CHECK (amount <= 1000000),
  ADD CONSTRAINT expenses_category_allowed CHECK (category IN ('Food','Transport','Shopping','Bills','Home','Health','Fun','Travel','Other'));
ALTER TABLE public.budgets
  ADD CONSTRAINT budgets_amount_max CHECK (monthly_amount <= 10000000);

CREATE OR REPLACE FUNCTION public.validate_expense()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.spent_on < DATE '2000-01-01' OR NEW.spent_on > current_date + 366 THEN
    RAISE EXCEPTION 'Expense date is out of range';
  END IF;
  IF TG_OP = 'INSERT' AND (SELECT count(*) FROM public.expenses WHERE user_id = NEW.user_id) >= 20000 THEN
    RAISE EXCEPTION 'Expense limit reached';
  END IF;
  RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.validate_expense() FROM public, anon, authenticated;
CREATE TRIGGER expenses_validate BEFORE INSERT OR UPDATE ON public.expenses
  FOR EACH ROW EXECUTE FUNCTION public.validate_expense();