-- Smart Expense Tracker — initial schema
create extension if not exists pgcrypto;

create table if not exists public.accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  bank_name text,
  account_last4 text,
  balance numeric(14,2) not null default 0,
  created_at timestamptz not null default now()
);
create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade,
  name text not null,
  kind text not null default 'both' check (kind in ('income','expense','transfer','both')),
  color text not null default '#94a3b8',
  icon text not null default '📦',
  created_at timestamptz not null default now()
);
create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  account_id uuid references public.accounts(id) on delete set null,
  category_id uuid references public.categories(id) on delete set null,
  type text not null check (type in ('income','expense','transfer')),
  amount numeric(14,2) not null check (amount > 0),
  description text not null default '',
  transaction_date date not null,
  transaction_time time,
  sender_name text,
  receiver_name text,
  sender_bank text,
  receiver_bank text,
  reference_no text,
  slip_path text,
  image_hash text,
  created_at timestamptz not null default now()
);
create unique index if not exists transactions_user_reference_unique
  on public.transactions(user_id, reference_no) where reference_no is not null and reference_no <> '';
create unique index if not exists transactions_user_image_hash_unique
  on public.transactions(user_id, image_hash) where image_hash is not null and image_hash <> '';
create index if not exists transactions_user_date_idx on public.transactions(user_id, transaction_date desc);
create table if not exists public.budgets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  month text not null check (month ~ '^\d{4}-\d{2}$'),
  amount numeric(14,2) not null check (amount >= 0),
  created_at timestamptz not null default now(),
  unique(user_id, month)
);
create table if not exists public.slip_images (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  storage_path text not null,
  original_name text not null,
  mime_type text not null,
  size_bytes bigint not null,
  created_at timestamptz not null default now()
);
create table if not exists public.user_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  currency text not null default 'THB',
  timezone text not null default 'Asia/Bangkok',
  ai_consent boolean not null default false,
  auto_save_slips boolean not null default false,
  created_at timestamptz not null default now()
);

alter table public.accounts enable row level security;
alter table public.categories enable row level security;
alter table public.transactions enable row level security;
alter table public.budgets enable row level security;
alter table public.slip_images enable row level security;
alter table public.user_settings enable row level security;

create policy "own accounts" on public.accounts for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "read global or own categories" on public.categories for select using (user_id is null or auth.uid() = user_id);
create policy "manage own categories" on public.categories for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own transactions" on public.transactions for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own budgets" on public.budgets for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own slip images" on public.slip_images for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own settings" on public.user_settings for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('slips', 'slips', false, 10485760, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;
create policy "users upload own slips" on storage.objects for insert to authenticated
with check (bucket_id = 'slips' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "users view own slips" on storage.objects for select to authenticated
using (bucket_id = 'slips' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "users delete own slips" on storage.objects for delete to authenticated
using (bucket_id = 'slips' and (storage.foldername(name))[1] = auth.uid()::text);

-- Default categories are user-owned; create after signup from app or SQL trigger.
create or replace function public.handle_new_user() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.user_settings(user_id) values (new.id) on conflict do nothing;
  insert into public.categories(user_id,name,kind,color,icon) values
    (new.id,'อาหาร','expense','#f59e0b','🍜'),(new.id,'เครื่องดื่ม','expense','#0ea5e9','☕'),
    (new.id,'เดินทาง','expense','#8b5cf6','🚆'),(new.id,'น้ำมัน','expense','#64748b','⛽'),
    (new.id,'ช้อปปิ้ง','expense','#ec4899','🛍️'),(new.id,'ค่าบ้าน','expense','#14b8a6','🏠'),
    (new.id,'ค่าน้ำ','expense','#38bdf8','💧'),(new.id,'ค่าไฟ','expense','#eab308','💡'),
    (new.id,'อินเทอร์เน็ต','expense','#6366f1','🌐'),(new.id,'ผ่อนชำระ','expense','#f97316','🧾'),
    (new.id,'เงินเดือน','income','#10b981','💵'),(new.id,'รายได้เสริม','income','#22c55e','✨'),
    (new.id,'เงินออม','both','#3b82f6','🏦'),(new.id,'อื่น ๆ','both','#94a3b8','📦');
  return new;
end; $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute procedure public.handle_new_user();
