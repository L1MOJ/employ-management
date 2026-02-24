-- Piecework bookkeeping schema
-- Run in Supabase SQL editor

create extension if not exists pgcrypto;

create table if not exists public.employees (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint employees_name_unique unique (name)
);

create table if not exists public.styles (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  unit_price numeric(10,2),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint styles_name_unique unique (name),
  constraint styles_unit_price_non_negative check (unit_price is null or unit_price >= 0)
);

create table if not exists public.piecework_entries (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.employees(id),
  style_id uuid not null references public.styles(id),
  quantity integer not null,
  work_date date not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint piecework_entries_quantity_positive check (quantity > 0)
);

create index if not exists idx_piecework_entries_employee_date
  on public.piecework_entries (employee_id, work_date);
create index if not exists idx_piecework_entries_style
  on public.piecework_entries (style_id);

create or replace function public.set_updated_at()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

drop trigger if exists trg_employees_updated_at on public.employees;
create trigger trg_employees_updated_at
before update on public.employees
for each row execute procedure public.set_updated_at();

drop trigger if exists trg_styles_updated_at on public.styles;
create trigger trg_styles_updated_at
before update on public.styles
for each row execute procedure public.set_updated_at();

drop trigger if exists trg_entries_updated_at on public.piecework_entries;
create trigger trg_entries_updated_at
before update on public.piecework_entries
for each row execute procedure public.set_updated_at();

-- Optional view for query/export; total_wage auto-recomputes from latest style.unit_price
create or replace view public.v_piecework_details as
select
  p.id,
  p.work_date,
  p.quantity,
  e.id as employee_id,
  e.name as employee_name,
  s.id as style_id,
  s.name as style_name,
  s.unit_price,
  case when s.unit_price is null then null else round((p.quantity::numeric * s.unit_price), 2) end as total_wage,
  p.created_at,
  p.updated_at
from public.piecework_entries p
join public.employees e on e.id = p.employee_id
join public.styles s on s.id = p.style_id;

-- For no-login single-user mode, allow anon read/write.
-- IMPORTANT: This is simple but not high-security. If exposed publicly, use a private app URL.
alter table public.employees enable row level security;
alter table public.styles enable row level security;
alter table public.piecework_entries enable row level security;

-- Recreate policies to avoid duplicates during re-run.
drop policy if exists anon_all_employees on public.employees;
create policy anon_all_employees on public.employees
for all to anon using (true) with check (true);

drop policy if exists anon_all_styles on public.styles;
create policy anon_all_styles on public.styles
for all to anon using (true) with check (true);

drop policy if exists anon_all_entries on public.piecework_entries;
create policy anon_all_entries on public.piecework_entries
for all to anon using (true) with check (true);
