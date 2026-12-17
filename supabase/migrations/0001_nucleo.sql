-- Mimo: esquema do núcleo (negócio, serviços, clientes, agenda, financeiro, estoque).
-- Mesmo formato dos tipos em src/domain/types.ts. Dinheiro em centavos,
-- horários em minutos desde a meia-noite. Cada linha pertence a um negócio,
-- e a RLS só deixa a dona do negócio ler e escrever.

create table public.businesses (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  owner_name text not null default '',
  pix_key text,
  slot_step_min int not null default 30 check (slot_step_min between 5 and 120),
  deposit_percent int not null default 30 check (deposit_percent between 0 and 100),
  refund_notice_hours int not null default 48 check (refund_notice_hours >= 0),
  created_at timestamptz not null default now()
);

create table public.business_hours (
  business_id uuid not null references public.businesses (id) on delete cascade,
  weekday smallint not null check (weekday between 0 and 6),
  open_min int not null,
  close_min int not null,
  lunch_start_min int,
  lunch_end_min int,
  primary key (business_id, weekday),
  check (open_min < close_min)
);

create table public.stock_items (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  name text not null,
  unit text not null check (unit in ('ml', 'g', 'un')),
  pack_qty numeric not null check (pack_qty > 0),
  pack_price_cents int not null check (pack_price_cents >= 0),
  qty numeric not null default 0,
  min_qty numeric not null default 0
);

create table public.services (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  name text not null,
  category text not null default 'outro',
  price_cents int not null check (price_cents >= 0),
  duration_min int not null check (duration_min > 0),
  aftercare text,
  active boolean not null default true -- "excluir" = inativar, o histórico continua
);

create table public.service_materials (
  service_id uuid not null references public.services (id) on delete cascade,
  item_id uuid not null references public.stock_items (id) on delete cascade,
  qty_per_use numeric not null check (qty_per_use > 0),
  primary key (service_id, item_id)
);

-- Clientes nunca são apagadas: sem DELETE na política, só inativação.
create table public.clients (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  name text not null,
  phone text not null,
  instagram text,
  birthday date,
  notes text,
  allergies text, -- dado sensível (LGPD)
  is_minor boolean not null default false,
  guardian_name text,
  active boolean not null default true,
  inactivated_at date,
  inactivation_reason text,
  created_at date not null default current_date
);
create index clients_business_idx on public.clients (business_id, active);

create table public.appointments (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  client_id uuid not null references public.clients (id),
  date date not null,
  start_min int not null check (start_min between 0 and 1439),
  duration_min int not null check (duration_min > 0),
  place text not null check (place in ('salao', 'domicilio')),
  address text,
  travel_min int not null default 0,
  services_cents int not null,
  travel_fee_cents int not null default 0,
  discount_cents int not null default 0,
  deposit_cents int not null default 0,
  deposit_status text not null default 'sem_sinal'
    check (deposit_status in ('sem_sinal', 'aguardando', 'pago', 'devolvido', 'retido')),
  status text not null default 'agendado'
    check (status in ('agendado', 'confirmado', 'chegou', 'concluido', 'desmarcado', 'faltou')),
  arrived_at_min int,
  finished_at_min int,
  notes text,
  created_at date not null default current_date
);
create index appointments_day_idx on public.appointments (business_id, date);
create index appointments_client_idx on public.appointments (client_id);

create table public.appointment_services (
  appointment_id uuid not null references public.appointments (id) on delete cascade,
  service_id uuid not null references public.services (id),
  position smallint not null default 0,
  primary key (appointment_id, service_id)
);

create table public.blocks (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  date date not null,
  start_min int not null,
  end_min int not null,
  reason text,
  check (start_min < end_min)
);

create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  date date not null,
  kind text not null check (kind in ('entrada', 'saida')),
  category text not null,
  description text not null default '',
  amount_cents int not null check (amount_cents > 0),
  method text check (method in ('pix', 'dinheiro', 'credito', 'debito')),
  appointment_id uuid references public.appointments (id)
);
create index transactions_month_idx on public.transactions (business_id, date);

create table public.fixed_costs (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  name text not null, -- aluguel, internet, DAS do MEI...
  amount_cents int not null check (amount_cents > 0),
  due_day smallint not null check (due_day between 1 and 31),
  remind boolean not null default true
);

-- ---------------------------------------------------------------- RLS

create or replace function public.is_owner(b uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from businesses where id = b and owner_id = auth.uid());
$$;

alter table public.businesses enable row level security;
create policy "dona lê e edita o próprio negócio" on public.businesses
  for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());

do $$
declare t text;
begin
  foreach t in array array['business_hours', 'stock_items', 'services', 'appointments', 'blocks', 'transactions', 'fixed_costs']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "dona do negócio" on public.%I for all using (public.is_owner(business_id)) with check (public.is_owner(business_id))', t);
  end loop;
end $$;

-- clientes: lê, cria e edita, mas não apaga
alter table public.clients enable row level security;
create policy "dona lê clientes" on public.clients for select using (public.is_owner(business_id));
create policy "dona cria clientes" on public.clients for insert with check (public.is_owner(business_id));
create policy "dona edita clientes" on public.clients for update using (public.is_owner(business_id)) with check (public.is_owner(business_id));

alter table public.service_materials enable row level security;
create policy "dona do negócio" on public.service_materials for all
  using (exists (select 1 from services s where s.id = service_id and public.is_owner(s.business_id)))
  with check (exists (select 1 from services s where s.id = service_id and public.is_owner(s.business_id)));

alter table public.appointment_services enable row level security;
create policy "dona do negócio" on public.appointment_services for all
  using (exists (select 1 from appointments a where a.id = appointment_id and public.is_owner(a.business_id)))
  with check (exists (select 1 from appointments a where a.id = appointment_id and public.is_owner(a.business_id)));
