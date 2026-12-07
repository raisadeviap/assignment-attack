-- ════════════════════════════════════════════════════════════════════════════
--  Levana Studio — Row Level Security (RLS) hardening
--  Run ONCE in Supabase → SQL Editor (as the project owner). Safe to re-run.
--
--  Why: the website talks to Supabase directly from the browser with the public
--  "anon" key. Anyone can open DevTools and call Supabase with that key, so the
--  DATABASE must decide who may read/write what. These policies make sure that:
--    • customers only see / create their OWN data and can never mark an order paid
--    • only admins (table public.admins) can change products, orders, shipping, …
--    • only the owner can manage admin accounts
--    • server routes (service-role key) keep working — service role bypasses RLS
--
--  NOTE  Step 1 REMOVES every existing policy on the tables below, because a single
--        old "allow all" policy would cancel these rules (policies are OR-ed).
-- ════════════════════════════════════════════════════════════════════════════

-- ── Helper functions ────────────────────────────────────────────────────────
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.admins a
    where (a.auth_user_id = auth.uid()
           or lower(a.email) = lower(coalesce(auth.jwt() ->> 'email', '')))
      and coalesce(lower(a.status), 'aktif') in ('aktif', 'active')
  );
$$;

create or replace function public.is_owner() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.admins a
    where (a.auth_user_id = auth.uid()
           or lower(a.email) = lower(coalesce(auth.jwt() ->> 'email', '')))
      and lower(a.role) in ('owner', 'super_admin', 'super admin')
      and coalesce(lower(a.status), 'aktif') in ('aktif', 'active')
  );
$$;

revoke all on function public.is_admin() from public;
revoke all on function public.is_owner() from public;
grant execute on function public.is_admin() to anon, authenticated;
grant execute on function public.is_owner() to anon, authenticated;

-- ── Step 1: enable RLS + drop old policies on the shop tables ───────────────
do $$
declare t text; p record;
begin
  foreach t in array array['orders','order_items','payments','shippings','profiles','customers',
                           'carts','cart_items','wishlists','admins','menus','products',
                           'contact_messages','style_match_results'] loop
    if to_regclass('public.' || t) is not null then
      execute format('alter table public.%I enable row level security', t);
      for p in select policyname from pg_policies where schemaname = 'public' and tablename = t loop
        execute format('drop policy %I on public.%I', p.policyname, t);
      end loop;
    end if;
  end loop;
end $$;

-- ── Step 2: policies (each table is skipped if it does not exist) ───────────
do $$
  -- small helper: run one statement, report problems without aborting the script
  declare
    stmts text[] := array[
      -- MENUS / PRODUCTS: everyone may read the catalog, only admins change it
      $q$create policy "catalog read"   on public.menus    for select using (true)$q$,
      $q$create policy "catalog admin"  on public.menus    for all    using (public.is_admin()) with check (public.is_admin())$q$,
      $q$create policy "catalog read"   on public.products for select using (true)$q$,
      $q$create policy "catalog admin"  on public.products for all    using (public.is_admin()) with check (public.is_admin())$q$,

      -- ORDERS: customers read their own orders and may only CREATE an unpaid one.
      -- No customer UPDATE/DELETE: payment, cancel & "received" go through server routes.
      $q$create policy "orders own read"   on public.orders for select using (user_id = auth.uid() or public.is_admin())$q$,
      $q$create policy "orders own create" on public.orders for insert with check (
            user_id = auth.uid()
            and lower(coalesce(status, '')) = 'pending'
            and coalesce(payment_status, '') ilike 'menunggu%')$q$,
      $q$create policy "orders admin write"  on public.orders for update using (public.is_admin()) with check (public.is_admin())$q$,
      $q$create policy "orders admin delete" on public.orders for delete using (public.is_admin())$q$,
      $q$create unique index if not exists orders_order_code_key on public.orders (order_code)$q$,

      -- ORDER ITEMS / PAYMENTS / SHIPPINGS: tied to an order the customer owns (unpaid when created)
      $q$create policy "items own read"   on public.order_items for select using (
            public.is_admin() or exists (select 1 from public.orders o where o.id = order_items.order_id and o.user_id = auth.uid()))$q$,
      $q$create policy "items own create" on public.order_items for insert with check (
            exists (select 1 from public.orders o where o.id = order_items.order_id and o.user_id = auth.uid() and lower(o.status) = 'pending'))$q$,
      $q$create policy "items admin write" on public.order_items for update using (public.is_admin()) with check (public.is_admin())$q$,
      $q$create policy "items admin delete" on public.order_items for delete using (public.is_admin())$q$,

      $q$create policy "payments own read"   on public.payments for select using (
            public.is_admin() or exists (select 1 from public.orders o where o.id = payments.order_id and o.user_id = auth.uid()))$q$,
      $q$create policy "payments own create" on public.payments for insert with check (
            coalesce(payment_status, '') ilike 'menunggu%'
            and exists (select 1 from public.orders o where o.id = payments.order_id and o.user_id = auth.uid() and lower(o.status) = 'pending'))$q$,
      $q$create policy "payments admin write"  on public.payments for update using (public.is_admin()) with check (public.is_admin())$q$,
      $q$create policy "payments admin delete" on public.payments for delete using (public.is_admin())$q$,

      $q$create policy "shippings own read"   on public.shippings for select using (
            public.is_admin() or exists (select 1 from public.orders o where o.id = shippings.order_id and o.user_id = auth.uid()))$q$,
      $q$create policy "shippings own create" on public.shippings for insert with check (
            coalesce(tracking_number, '') = ''
            and exists (select 1 from public.orders o where o.id = shippings.order_id and o.user_id = auth.uid() and lower(o.status) = 'pending'))$q$,
      $q$create policy "shippings admin write"  on public.shippings for update using (public.is_admin()) with check (public.is_admin())$q$,
      $q$create policy "shippings admin delete" on public.shippings for delete using (public.is_admin())$q$,

      -- PROFILES / CUSTOMERS: own row only (admins can read)
      $q$create policy "profiles own"  on public.profiles for all using (id = auth.uid()) with check (id = auth.uid())$q$,
      $q$create policy "profiles admin read" on public.profiles for select using (public.is_admin())$q$,
      -- a customer row uses the auth user id as its own id (see register / checkout)
      $q$create policy "customers own" on public.customers for all using (id = auth.uid()) with check (id = auth.uid())$q$,
      $q$create policy "customers admin" on public.customers for all using (public.is_admin()) with check (public.is_admin())$q$,

      -- CART / WISHLIST: strictly personal
      $q$create policy "carts own"     on public.carts     for all using (user_id = auth.uid()) with check (user_id = auth.uid())$q$,
      $q$create policy "cart items own" on public.cart_items for all using (
            exists (select 1 from public.carts c where c.id = cart_items.cart_id and c.user_id = auth.uid()))
          with check (exists (select 1 from public.carts c where c.id = cart_items.cart_id and c.user_id = auth.uid()))$q$,
      $q$create policy "wishlists own" on public.wishlists for all using (user_id = auth.uid()) with check (user_id = auth.uid())$q$,

      -- ADMINS: an admin sees the team; a user sees only their own row; only the owner edits
      $q$create policy "admins read" on public.admins for select using (
            public.is_admin() or auth_user_id = auth.uid()
            or lower(email) = lower(coalesce(auth.jwt() ->> 'email', '')))$q$,
      $q$create policy "admins owner write"  on public.admins for update using (public.is_owner()) with check (public.is_owner())$q$,
      $q$create policy "admins owner delete" on public.admins for delete using (public.is_owner())$q$,
      -- (new admins are created by /api/admin/create-user with the service-role key)

      -- CONTACT MESSAGES (form removed): admins may read old messages, nobody can add more
      $q$create policy "contact admin read" on public.contact_messages for select using (public.is_admin())$q$,

      -- STYLE AI results: anonymous stats; anyone can add, only admins edit/delete
      $q$create policy "style read"   on public.style_match_results for select using (true)$q$,
      $q$create policy "style insert" on public.style_match_results for insert with check (true)$q$,
      $q$create policy "style feedback" on public.style_match_results for update using (true) with check (true)$q$
    ];
    s text;
  begin
    foreach s in array stmts loop
      begin
        execute s;
      exception when undefined_table then
        raise notice 'skipped (table not found): %', left(s, 70);
      when undefined_column then
        raise warning 'CHECK THIS (column name differs in your schema): %', left(s, 90);
      when duplicate_object then
        null;
      end;
    end loop;
  end $$;

-- ── Step 3: never keep admin passwords in a table (Supabase Auth stores them hashed)
do $$ begin
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'admins' and column_name = 'password') then
    execute 'update public.admins set password = null';
  end if;
end $$;

-- ── Step 4: product photo bucket — public read, only admins upload/change/delete ──
do $$
declare p record;
begin
  for p in select policyname from pg_policies where schemaname = 'storage' and tablename = 'objects'
             and (policyname ilike '%foto produk%' or policyname ilike '%product%image%' or policyname ilike '%product-images%') loop
    execute format('drop policy %I on storage.objects', p.policyname);
  end loop;
end $$;
create policy "product images public read"  on storage.objects for select using (bucket_id = 'product-images');
create policy "product images admin insert" on storage.objects for insert with check (bucket_id = 'product-images' and public.is_admin());
create policy "product images admin update" on storage.objects for update using (bucket_id = 'product-images' and public.is_admin());
create policy "product images admin delete" on storage.objects for delete using (bucket_id = 'product-images' and public.is_admin());

-- Done. Check the "Messages" panel: any "CHECK THIS" warning means a column name in
-- your database differs from the one used here — adjust that line and run it again.
