-- Vibe Store: paste all of this into Supabase > SQL Editor > Run

-- 1. TABLES
create table public.products (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text,
  price numeric(12,2) not null check (price >= 0),
  currency text not null default 'SYP',
  sizes text[] not null default '{}',
  image_url text,
  in_stock boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.delivery_zones (
  id uuid primary key default gen_random_uuid(),
  city_name text not null unique,
  fee numeric(12,2) not null default 0 check (fee >= 0)
);

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  customer_name text not null,
  phone text not null,
  city text not null,
  address_notes text,
  items jsonb not null,
  delivery_fee numeric(12,2) not null default 0,
  total_price numeric(12,2) not null default 0,
  status text not null default 'pending'
    check (status in ('pending','confirmed','delivered','cancelled')),
  created_at timestamptz not null default now()
);

-- 2. ANTI-TAMPERING: the server recalculates prices on every new order,
-- so customers can't edit prices or delivery fees from the browser.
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
  select sum(p.price * least(greatest((i->>'qty')::int, 1), 10)) into v_sub
    from jsonb_array_elements(new.items) i
    join public.products p on p.id = (i->>'id')::uuid;
  new.delivery_fee := v_fee;
  new.total_price := v_sub + v_fee;
  new.status := 'pending';
  return new;
end $$;

create trigger orders_price before insert on public.orders
  for each row execute function public.price_order();

-- 3. ROW LEVEL SECURITY
alter table public.products enable row level security;
alter table public.delivery_zones enable row level security;
alter table public.orders enable row level security;

create policy "public read products" on public.products for select using (true);
create policy "admin write products" on public.products for all to authenticated using (true) with check (true);

create policy "public read zones" on public.delivery_zones for select using (true);
create policy "admin write zones" on public.delivery_zones for all to authenticated using (true) with check (true);

create policy "anyone can order" on public.orders for insert to anon, authenticated with check (status = 'pending');
create policy "admin read orders" on public.orders for select to authenticated using (true);
create policy "admin update orders" on public.orders for update to authenticated using (true) with check (true);

-- 4. STORAGE: public bucket, only the admin can upload/delete
insert into storage.buckets (id, name, public) values ('product-images', 'product-images', true)
  on conflict (id) do nothing;

create policy "admin upload images" on storage.objects for insert to authenticated
  with check (bucket_id = 'product-images');
create policy "admin delete images" on storage.objects for delete to authenticated
  using (bucket_id = 'product-images');
