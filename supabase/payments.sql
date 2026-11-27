-- Vibe Store upgrade: run once in Supabase > SQL Editor

-- 1. Payment settings (single row, id = 1)
create table if not exists public.payment_settings (
  id int primary key default 1 check (id = 1),
  sham_cash_enabled boolean not null default true,
  cod_enabled boolean not null default true,
  sham_cash_qr_url text,
  sham_cash_account text,
  sham_cash_note_ar text,
  sham_cash_note_en text,
  updated_at timestamptz not null default now()
);
insert into public.payment_settings (id) values (1) on conflict (id) do nothing;

alter table public.payment_settings enable row level security;
drop policy if exists "public read payment settings" on public.payment_settings;
drop policy if exists "admin write payment settings" on public.payment_settings;
create policy "public read payment settings" on public.payment_settings
  for select to anon, authenticated using (true);
create policy "admin write payment settings" on public.payment_settings
  for all to authenticated using (true) with check (true);

-- 2. Orders: payment method + optional Sham Cash transfer reference
alter table public.orders
  add column if not exists payment_method text not null default 'cod'
    check (payment_method in ('sham_cash', 'cod')),
  add column if not exists payment_reference text;

-- 3. Server-side check: same price trigger as before, plus the chosen payment method must be enabled
create or replace function public.price_order() returns trigger
language plpgsql as $$
declare v_fee numeric; v_sub numeric;
begin
  select fee into v_fee from public.delivery_zones where city_name = new.city;
  if v_fee is null then raise exception 'Unknown city'; end if;
  if jsonb_typeof(new.items) <> 'array' or jsonb_array_length(new.items) = 0
     or exists (
       select 1 from jsonb_array_elements(new.items) i
       left join public.products p on p.id = (i->>'id')::uuid
       where p.id is null or not p.in_stock
     ) then raise exception 'Invalid items'; end if;
  if not exists (
    select 1 from public.payment_settings
    where id = 1 and ((new.payment_method = 'cod' and cod_enabled)
                   or (new.payment_method = 'sham_cash' and sham_cash_enabled))
  ) then raise exception 'Payment method unavailable'; end if;
  select sum(p.price * least(greatest((i->>'qty')::int, 1), 10)) into v_sub
    from jsonb_array_elements(new.items) i
    join public.products p on p.id = (i->>'id')::uuid;
  new.delivery_fee := v_fee;
  new.total_price := v_sub + v_fee;
  new.status := 'pending';
  return new;
end $$;

-- 4. Storage: public bucket for the QR image, only the admin can write
insert into storage.buckets (id, name, public) values ('payment-assets', 'payment-assets', true)
  on conflict (id) do nothing;
drop policy if exists "admin upload payment assets" on storage.objects;
drop policy if exists "admin update payment assets" on storage.objects;
drop policy if exists "admin delete payment assets" on storage.objects;
create policy "admin upload payment assets" on storage.objects
  for insert to authenticated with check (bucket_id = 'payment-assets');
create policy "admin update payment assets" on storage.objects
  for update to authenticated using (bucket_id = 'payment-assets') with check (bucket_id = 'payment-assets');
create policy "admin delete payment assets" on storage.objects
  for delete to authenticated using (bucket_id = 'payment-assets');
