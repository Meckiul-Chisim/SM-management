-- 0007: fixes for the Supabase advisor warnings. Non-destructive: no data is touched.
--
--  1. Pin search_path on the three quota helper functions (security lint 0011).
--  2. Wrap auth.uid() in (select ...) inside RLS policies so it is evaluated once
--     per query instead of once per row (performance lint 0003).

alter function public.plan_limit(text, text) set search_path = public;
alter function public.count_posts_this_month(jsonb) set search_path = public;
alter function public.count_brands(jsonb) set search_path = public;

alter policy "read own customer" on public.billing_customers
  using ((select auth.uid()) = user_id);

alter policy "read own subscriptions" on public.subscriptions
  using ((select auth.uid()) = user_id);

alter policy "read own payments" on public.payments
  using ((select auth.uid()) = user_id);

alter policy "read own workspace" on public.workspaces
  using ((select auth.uid()) = user_id);

alter policy "create own workspace" on public.workspaces
  with check ((select auth.uid()) = user_id);

alter policy "update own workspace" on public.workspaces
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
