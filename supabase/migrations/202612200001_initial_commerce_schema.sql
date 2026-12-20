-- TiKL88 commerce foundation
-- Apply only after reviewing against the target Supabase project.
begin;

create extension if not exists pgcrypto;

create sequence if not exists public.order_number_seq;

create or replace function public.set_updated_at()
returns trigger language plpgsql set search_path = public
as $$ begin new.updated_at = now(); return new; end; $$;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  nickname text,
  phone text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.user_roles (
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('admin','fulfilment')),
  created_at timestamptz not null default now(),
  primary key (user_id, role)
);

create table if not exists public.collections (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  description text,
  status text not null default 'draft' check (status in ('draft','active','archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.garment_types (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  collection_id uuid not null references public.collections(id),
  garment_type_id uuid not null references public.garment_types(id),
  slug text not null unique,
  name text not null,
  description text,
  base_colour text not null default 'Royal Blue',
  status text not null default 'draft' check (status in ('draft','active','archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.size_options (
  id uuid primary key default gen_random_uuid(),
  garment_type_id uuid not null references public.garment_types(id) on delete cascade,
  size_code text not null,
  display_name text not null,
  sort_order integer not null default 0,
  measurements jsonb not null default '{}'::jsonb,
  active boolean not null default true,
  unique (garment_type_id, size_code)
);

create table if not exists public.colour_options (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  hex_code text,
  active boolean not null default true
);

create table if not exists public.product_variants (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete restrict,
  size_option_id uuid not null references public.size_options(id) on delete restrict,
  colour_option_id uuid references public.colour_options(id) on delete restrict,
  sku text not null unique,
  price_sen bigint not null check (price_sen >= 0),
  stock_on_hand integer not null default 0 check (stock_on_hand >= 0),
  stock_reserved integer not null default 0 check (stock_reserved >= 0 and stock_reserved <= stock_on_hand),
  active boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (product_id, size_option_id, colour_option_id)
);

create table if not exists public.shipping_rates (
  id uuid primary key default gen_random_uuid(),
  country_code text not null default 'MY',
  state_code text not null,
  fee_sen bigint not null check (fee_sen >= 0),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (country_code, state_code)
);

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  order_number text not null unique,
  user_id uuid references auth.users(id) on delete set null,
  guest_token_hash text,
  customer_name text not null,
  customer_email text not null,
  customer_phone text not null,
  shipping_address1 text not null,
  shipping_address2 text,
  shipping_city text not null,
  shipping_state text not null,
  shipping_postcode text not null,
  shipping_country text not null default 'MY',
  currency text not null default 'MYR' check (currency = 'MYR'),
  subtotal_sen bigint not null check (subtotal_sen >= 0),
  shipping_fee_sen bigint not null check (shipping_fee_sen >= 0),
  discount_sen bigint not null default 0 check (discount_sen >= 0),
  total_sen bigint not null check (total_sen >= 0),
  order_status text not null default 'pending_payment'
    check (order_status in ('pending_payment','paid','processing','shipped','completed','cancelled','expired','refunded')),
  payment_status text not null default 'unpaid'
    check (payment_status in ('unpaid','pending','paid','failed','refunded')),
  reservation_expires_at timestamptz not null default (now() + interval '20 minutes'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((user_id is not null and guest_token_hash is null) or (user_id is null and guest_token_hash is not null))
);

create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  variant_id uuid references public.product_variants(id) on delete set null,
  product_name text not null,
  garment_name text not null,
  sku text not null,
  size_label text not null,
  colour_label text,
  unit_price_sen bigint not null check (unit_price_sen >= 0),
  quantity integer not null check (quantity > 0),
  line_total_sen bigint not null check (line_total_sen >= 0),
  created_at timestamptz not null default now()
);

create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete restrict,
  provider text not null,
  provider_reference text,
  amount_sen bigint not null check (amount_sen >= 0),
  currency text not null default 'MYR' check (currency = 'MYR'),
  status text not null default 'pending'
    check (status in ('pending','succeeded','failed','refunded')),
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (provider, provider_reference)
);

create table if not exists public.inventory_movements (
  id uuid primary key default gen_random_uuid(),
  variant_id uuid not null references public.product_variants(id) on delete restrict,
  order_id uuid references public.orders(id) on delete set null,
  movement_type text not null check (movement_type in ('opening_stock','adjustment','reserved','reservation_released','sale','restock','refund')),
  quantity_change integer not null,
  note text,
  created_at timestamptz not null default now()
);

create index if not exists idx_products_collection_status on public.products(collection_id, status);
create index if not exists idx_variants_product_active on public.product_variants(product_id, active);
create index if not exists idx_orders_user_created on public.orders(user_id, created_at desc);
create index if not exists idx_orders_reservation_expiry on public.orders(reservation_expires_at) where order_status = 'pending_payment';
create index if not exists idx_order_items_order on public.order_items(order_id);
create index if not exists idx_payments_order on public.payments(order_id);
create index if not exists idx_inventory_variant_created on public.inventory_movements(variant_id, created_at desc);

do $$
declare t text;
begin
  foreach t in array array['profiles','collections','garment_types','products','product_variants','orders','payments'] loop
    execute format('drop trigger if exists %I_set_updated_at on public.%I', t, t);
    execute format('create trigger %I_set_updated_at before update on public.%I for each row execute function public.set_updated_at()', t, t);
  end loop;
end $$;

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  insert into public.profiles (id, full_name, nickname)
  values (new.id, new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'nickname')
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created_profile on auth.users;
create trigger on_auth_user_created_profile after insert on auth.users
for each row execute function public.handle_new_user();

-- Called only by the trusted create-checkout Edge Function (service role).
-- Prices and stock are read and locked here; browser-supplied totals are never trusted.
create or replace function public.create_checkout_order(
  p_user_id uuid,
  p_guest_token_hash text,
  p_customer jsonb,
  p_shipping_fee_sen bigint,
  p_items jsonb
) returns table(order_id uuid, order_number text, subtotal_sen bigint, total_sen bigint, reservation_expires_at timestamptz)
language plpgsql security definer set search_path = public
as $$
declare
  v_order_id uuid := gen_random_uuid();
  v_order_number text;
  v_subtotal bigint := 0;
  v_total bigint;
  v_item jsonb;
  v_variant record;
  v_qty integer;
  v_line bigint;
  v_expires timestamptz := now() + interval '20 minutes';
begin
  if (p_user_id is null and coalesce(p_guest_token_hash,'') = '') or
     (p_user_id is not null and p_guest_token_hash is not null) then
    raise exception 'Invalid checkout identity';
  end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Cart is empty';
  end if;
  if p_shipping_fee_sen < 0 then raise exception 'Invalid shipping fee'; end if;

  -- Lock every requested variant in stable UUID order before validating quantities.
  for v_variant in
    select pv.id
    from public.product_variants pv
    where pv.id in (select distinct (x->>'variant_id')::uuid from jsonb_array_elements(p_items) x)
    order by pv.id
    for update
  loop
    null;
  end loop;

  -- Validate availability and calculate totals using database prices.
  -- The Edge Function coalesces duplicate variant IDs before calling this RPC.
  for v_item in select value from jsonb_array_elements(p_items)
  loop
    v_qty := (v_item->>'quantity')::integer;
    if v_qty < 1 or v_qty > 20 then raise exception 'Quantity must be between 1 and 20'; end if;
    select pv.id, pv.sku, pv.price_sen, pv.stock_on_hand, pv.stock_reserved
      into v_variant
    from public.product_variants pv
    join public.products p on p.id = pv.product_id and p.status = 'active'
    join public.garment_types gt on gt.id = p.garment_type_id and gt.active
    join public.size_options so on so.id = pv.size_option_id and so.active
    where pv.id = (v_item->>'variant_id')::uuid and pv.active;
    if not found then raise exception 'A selected item is unavailable'; end if;
    if v_variant.stock_on_hand - v_variant.stock_reserved < v_qty then
      raise exception 'Insufficient stock for SKU %', v_variant.sku;
    end if;
    v_subtotal := v_subtotal + (v_variant.price_sen * v_qty);
  end loop;

  v_total := v_subtotal + p_shipping_fee_sen;
  v_order_number := 'TKL-' || to_char(now(), 'YYMMDD') || '-' || lpad(nextval('public.order_number_seq')::text, 6, '0');

  -- Create the parent row before order_items and inventory_movements (both have FKs to it).
  insert into public.orders(id, order_number, user_id, guest_token_hash,
    customer_name, customer_email, customer_phone, shipping_address1, shipping_address2,
    shipping_city, shipping_state, shipping_postcode, shipping_country,
    subtotal_sen, shipping_fee_sen, total_sen, reservation_expires_at)
  values (v_order_id, v_order_number, p_user_id, p_guest_token_hash,
    trim(p_customer->>'name'), lower(trim(p_customer->>'email')), trim(p_customer->>'phone'),
    trim(p_customer->>'address1'), nullif(trim(p_customer->>'address2'),''),
    trim(p_customer->>'city'), trim(p_customer->>'state'), trim(p_customer->>'postcode'),
    coalesce(nullif(p_customer->>'country',''),'MY'),
    v_subtotal, p_shipping_fee_sen, v_total, v_expires);

  -- All variant rows remain locked for this transaction, so reservation is atomic.
  for v_item in select value from jsonb_array_elements(p_items)
  loop
    v_qty := (v_item->>'quantity')::integer;
    select pv.id, pv.product_id, pv.size_option_id, pv.colour_option_id,
           pv.sku, pv.price_sen, p.name as product_name, gt.name as garment_name,
           so.display_name as size_label, co.name as colour_label
      into v_variant
    from public.product_variants pv
    join public.products p on p.id = pv.product_id
    join public.garment_types gt on gt.id = p.garment_type_id
    join public.size_options so on so.id = pv.size_option_id
    left join public.colour_options co on co.id = pv.colour_option_id
    where pv.id = (v_item->>'variant_id')::uuid;

    update public.product_variants
      set stock_reserved = stock_reserved + v_qty
      where id = v_variant.id;
    v_line := v_variant.price_sen * v_qty;
    insert into public.order_items(order_id, variant_id, product_name, garment_name, sku,
      size_label, colour_label, unit_price_sen, quantity, line_total_sen)
    values (v_order_id, v_variant.id, v_variant.product_name, v_variant.garment_name,
      v_variant.sku, v_variant.size_label, v_variant.colour_label,
      v_variant.price_sen, v_qty, v_line);
    insert into public.inventory_movements(variant_id, order_id, movement_type, quantity_change, note)
    values (v_variant.id, v_order_id, 'reserved', v_qty, 'Checkout stock reservation');
  end loop;

  return query select v_order_id, v_order_number, v_subtotal, v_total, v_expires;
end;
$$;

-- Release reservations for unpaid orders whose 20-minute window elapsed.
-- Invoke from a scheduled trusted job; never expose this RPC to anon/authenticated.
create or replace function public.release_expired_order_reservations()
returns integer language plpgsql security definer set search_path = public
as $$
declare o record; i record; v_count integer := 0;
begin
  for o in select * from public.orders
    where order_status = 'pending_payment' and reservation_expires_at < now()
    for update skip locked
  loop
    for i in select variant_id, quantity from public.order_items
      where order_id = o.id and variant_id is not null
    loop
      update public.product_variants
        set stock_reserved = greatest(0, stock_reserved - i.quantity)
        where id = i.variant_id;
      insert into public.inventory_movements(variant_id, order_id, movement_type, quantity_change, note)
      values (i.variant_id, o.id, 'reservation_released', -i.quantity, 'Expired checkout reservation');
    end loop;
    update public.orders set order_status = 'expired' where id = o.id;
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;

alter table public.profiles enable row level security;
alter table public.user_roles enable row level security;
alter table public.collections enable row level security;
alter table public.garment_types enable row level security;
alter table public.products enable row level security;
alter table public.size_options enable row level security;
alter table public.colour_options enable row level security;
alter table public.product_variants enable row level security;
alter table public.shipping_rates enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.payments enable row level security;
alter table public.inventory_movements enable row level security;

create policy "Users read own profile" on public.profiles for select to authenticated using (id = auth.uid());
create policy "Users update own profile" on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
create policy "Public read active collections" on public.collections for select to anon, authenticated using (status = 'active');
create policy "Public read active garment types" on public.garment_types for select to anon, authenticated using (active);
create policy "Public read active products" on public.products for select to anon, authenticated using (status = 'active');
create policy "Public read active sizes" on public.size_options for select to anon, authenticated using (active);
create policy "Public read active colours" on public.colour_options for select to anon, authenticated using (active);
create policy "Public read active variants" on public.product_variants for select to anon, authenticated using (active);
create policy "Users read own orders" on public.orders for select to authenticated using (user_id = auth.uid());
create policy "Users read own order items" on public.order_items for select to authenticated
  using (exists (select 1 from public.orders o where o.id = order_id and o.user_id = auth.uid()));
create policy "Users read own payment status" on public.payments for select to authenticated
  using (exists (select 1 from public.orders o where o.id = order_id and o.user_id = auth.uid()));

-- No client insert/update/delete policies for orders, payments, inventory, variants, or roles.
-- Guest order access must go through a token-verifying Edge Function.
revoke all on function public.create_checkout_order(uuid,text,jsonb,bigint,jsonb) from public, anon, authenticated;
grant execute on function public.create_checkout_order(uuid,text,jsonb,bigint,jsonb) to service_role;
revoke all on function public.release_expired_order_reservations() from public, anon, authenticated;
grant execute on function public.release_expired_order_reservations() to service_role;

insert into public.collections(slug, name, description, status)
values ('royal-blue-edition', 'Royal Blue Edition', 'TiKL88 first merchandise collection.', 'draft')
on conflict (slug) do nothing;

insert into public.garment_types(slug, name, sort_order)
values ('round-neck-t-shirt','Round-neck T-shirt',10),
       ('polo-shirt','Polo shirt',20),
       ('long-sleeve-shirt','Long-sleeve shirt',30)
on conflict (slug) do nothing;

insert into public.colour_options(name, hex_code)
values ('Royal Blue','#244A9B')
on conflict (name) do nothing;

commit;
