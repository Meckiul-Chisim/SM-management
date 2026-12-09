-- MultiPublish billing tables. Safe to run on a new Supabase project; it only ADDS things and
-- never drops or rewrites existing data. Run it in Supabase -> SQL Editor.
--
-- Who writes what:
--   * The Dodo webhook (server, service key) is the ONLY writer of these tables.
--   * Signed-in people can READ their own rows, through row-level security, and nothing else.

create table if not exists public.billing_customers (
  user_id          uuid primary key references auth.users (id) on delete cascade,
  dodo_customer_id text not null unique,
  created_at       timestamptz not null default now()
);

create table if not exists public.subscriptions (
  id                    uuid primary key default gen_random_uuid(),
  user_id               uuid not null references auth.users (id) on delete cascade,
  dodo_subscription_id  text not null unique,
  dodo_customer_id      text,
  product_id            text,
  plan_id               text not null,
  billing_interval      text,
  status                text not null,
  cancel_at_period_end  boolean not null default false,
  current_period_end    timestamptz,
  past_due_ends_at      timestamptz,
  last_event_at         timestamptz,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);
create index if not exists subscriptions_user_idx on public.subscriptions (user_id);

create table if not exists public.payments (
  dodo_payment_id       text primary key,
  user_id               uuid not null references auth.users (id) on delete cascade,
  dodo_subscription_id  text,
  status                text not null,
  amount                bigint,              -- smallest unit of the currency (cents)
  currency              text,
  invoice_url           text,
  failure_message       text,
  dodo_created_at       timestamptz,
  created_at            timestamptz not null default now()
);
create index if not exists payments_user_idx on public.payments (user_id, dodo_created_at desc);

-- One row per webhook delivery. The webhook id is unique, which is what stops an event being
-- applied twice.
create table if not exists public.webhook_events (
  webhook_id    text primary key,
  type          text not null,
  status        text not null default 'received', -- received | processed | ignored | unmatched | failed
  user_id       uuid,
  error         text,
  received_at   timestamptz not null default now(),
  processed_at  timestamptz
);

alter table public.billing_customers enable row level security;
alter table public.subscriptions     enable row level security;
alter table public.payments          enable row level security;
alter table public.webhook_events    enable row level security;

-- A person may read only their own rows. There are no insert, update or delete policies, so the
-- browser cannot change billing data. webhook_events has no policy at all: server only.
drop policy if exists "read own customer" on public.billing_customers;
create policy "read own customer" on public.billing_customers for select using (auth.uid() = user_id);

drop policy if exists "read own subscriptions" on public.subscriptions;
create policy "read own subscriptions" on public.subscriptions for select using (auth.uid() = user_id);

drop policy if exists "read own payments" on public.payments;
create policy "read own payments" on public.payments for select using (auth.uid() = user_id);

-- Finds the account for a CONFIRMED email address. Used only by the webhook as a last resort
-- to attach a payment to the right person. Not callable from the browser.
create or replace function public.user_id_for_confirmed_email(lookup_email text)
returns uuid
language sql
security definer
set search_path = public, auth
as $$
  select id from auth.users
  where lower(email) = lower(lookup_email) and email_confirmed_at is not null
  limit 1;
$$;
revoke all on function public.user_id_for_confirmed_email(text) from public, anon, authenticated;
grant execute on function public.user_id_for_confirmed_email(text) to service_role;
