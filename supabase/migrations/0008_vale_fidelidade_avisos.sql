-- Mimo: Vale-mimo, cartão fidelidade, avisos e a página do horário da cliente.
--
-- Só cria coisas novas: nenhuma tabela, coluna ou função antiga muda. O app
-- funciona sem esta migração (as novidades ficam só no aparelho até ela rodar).
--
-- A cliente continua sem login e sem acesso às tabelas. Ela abre o próprio
-- horário pelo id do atendimento e o presente pelo id do vale: são números
-- aleatórios longos (uuid), que só tem quem recebeu o link.

-- ------------------------------------------------------------ tabelas

-- Preferências novas do negócio (uma linha por negócio, criada pelo app).
create table public.business_extras (
  business_id uuid primary key references public.businesses (id) on delete cascade,
  whatsapp text check (char_length(whatsapp) <= 30), -- aparece nas páginas da cliente
  works_at text check (works_at in ('espaco', 'domicilio', 'ambos')),
  loyalty_on boolean not null default false,
  loyalty_goal int not null default 10 check (loyalty_goal between 2 and 50),
  loyalty_reward text check (char_length(loyalty_reward) <= 120),
  loyalty_since date,
  voucher_months int not null default 6 check (voucher_months between 1 and 36)
);

create table public.gift_vouchers (
  id uuid primary key,
  business_id uuid not null references public.businesses (id) on delete cascade,
  code text not null check (char_length(code) between 4 and 20),
  kind text not null check (kind in ('servico', 'valor')),
  service_id uuid references public.services (id) on delete set null,
  service_name text,
  amount_cents int not null check (amount_cents > 0),
  to_name text not null default '',
  from_name text not null default '',
  message text check (char_length(message) <= 300),
  color text not null default 'vinho' check (color in ('vinho', 'batom', 'noite')),
  sold_at date not null,
  expires_at date not null,
  method text not null check (method in ('pix', 'dinheiro', 'credito', 'debito')),
  status text not null default 'ativo' check (status in ('ativo', 'cancelado')),
  unique (business_id, code)
);

create table public.voucher_uses (
  id uuid primary key,
  business_id uuid not null references public.businesses (id) on delete cascade,
  voucher_id uuid not null references public.gift_vouchers (id) on delete cascade,
  appointment_id uuid references public.appointments (id) on delete set null,
  date date not null,
  amount_cents int not null check (amount_cents > 0)
);
create index voucher_uses_voucher_idx on public.voucher_uses (voucher_id);

create table public.loyalty_rewards (
  id uuid primary key,
  business_id uuid not null references public.businesses (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  date date not null,
  stamps int not null check (stamps > 0),
  reward text not null default ''
);

-- O que a cliente fez sozinha (pediu, confirmou, trocou, desmarcou). Só o
-- banco escreve; a dona lê e marca como visto.
create table public.client_notices (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  appointment_id uuid references public.appointments (id) on delete cascade,
  kind text not null check (kind in ('pedido', 'confirmou', 'remarcou', 'desmarcou')),
  client_name text not null,
  date date not null, -- horário que ficou valendo (ou o que foi desmarcado)
  start_min int not null,
  old_date date, -- horário de antes, quando ela troca
  old_start_min int,
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index client_notices_business_idx on public.client_notices (business_id, created_at desc);

-- ------------------------------------------------------------ RLS (dona)

do $$
declare t text;
begin
  foreach t in array array['business_extras', 'gift_vouchers', 'voucher_uses', 'loyalty_rewards'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "dona do negócio" on public.%I for all using (public.is_owner(business_id)) with check (public.is_owner(business_id))', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end $$;

alter table public.client_notices enable row level security;
create policy "dona lê os avisos" on public.client_notices for select using (public.is_owner(business_id));
create policy "dona marca como visto" on public.client_notices for update
  using (public.is_owner(business_id)) with check (public.is_owner(business_id));
revoke all on public.client_notices from anon, authenticated;
grant select on public.client_notices to authenticated;
grant update (read_at) on public.client_notices to authenticated;

-- ------------------------------------------------------------ avisos

create or replace function public.mimo_first_name(n text) returns text
language sql immutable set search_path = public as $$
  select split_part(trim(coalesce(n, '')), ' ', 1);
$$;

-- Pedido novo pelo link (0004/0007) vira aviso, sem mexer no request_booking.
create or replace function public.mimo_link_request_notice() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into client_notices (business_id, appointment_id, kind, client_name, date, start_min)
  select new.business_id, new.id, 'pedido', c.name, new.date, new.start_min
    from clients c where c.id = new.client_id;
  return new;
end $$;

create trigger appointments_link_notice after insert on public.appointments
  for each row when (new.source = 'link') execute function public.mimo_link_request_notice();

-- ------------------------------------------------------------ meu horário

-- A cliente ainda pode mexer? Só em horário marcado e que não começou.
create or replace function public.mimo_can_change(a public.appointments, l public.booking_links) returns boolean
language sql stable set search_path = public as $$
  select a.status in ('agendado', 'confirmado')
     and a.date + make_interval(mins => a.start_min) > (now() at time zone l.timezone);
$$;

-- Faltam menos horas do que o combinado para devolver o sinal?
create or replace function public.mimo_late_notice(a public.appointments, l public.booking_links, b public.businesses) returns boolean
language sql stable set search_path = public as $$
  select a.date + make_interval(mins => a.start_min) - make_interval(hours => b.refund_notice_hours)
         < (now() at time zone l.timezone);
$$;

-- Pedido ou troca que a cliente fez e a dona ainda não aceitou: quem confirma é a dona.
create or replace function public.mimo_awaits_owner(a public.appointments) returns boolean
language sql stable set search_path = public as $$
  select a.status = 'agendado'
     and exists (select 1 from client_notices n where n.appointment_id = a.id and n.kind in ('pedido', 'remarcou'));
$$;

-- O horário da cliente, do jeito que ela pode ver. null = link não existe.
create or replace function public.my_booking(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  a appointments;
  b businesses;
  l booking_links;
  c clients;
  x business_extras;
  e record;
  v_can boolean;
begin
  select * into a from appointments where id = p_id;
  if not found then return null; end if;
  select * into b from businesses where id = a.business_id;
  select * into l from booking_links where business_id = b.id;
  if not found then return null; end if;
  select * into c from clients where id = a.client_id;
  select * into x from business_extras where business_id = b.id;
  select * into e from mimo_earliest(l);
  v_can := mimo_can_change(a, l);

  return jsonb_build_object(
    'id', a.id,
    'business', b.name,
    'owner_name', b.owner_name,
    'whatsapp', x.whatsapp,
    'slug', case when l.enabled then l.slug end,
    'timezone', l.timezone,
    'client', mimo_first_name(c.name),
    'date', a.date,
    'start_min', a.start_min,
    'duration_min', a.duration_min,
    'place', a.place,
    'travel_min', a.travel_min,
    -- o endereço da casa dela não aparece: quem tiver o link não precisa saber
    'address', case when a.place = 'salao' then l.address end,
    'services', coalesce((
      select jsonb_agg(s.name order by k.position)
        from appointment_services k join services s on s.id = k.service_id
       where k.appointment_id = a.id), '[]'::jsonb),
    'total_cents', greatest(0, a.services_cents + a.travel_fee_cents - a.discount_cents),
    'deposit_cents', a.deposit_cents,
    'deposit_status', a.deposit_status,
    'pix_key', case when a.deposit_status = 'aguardando' then b.pix_key end,
    'refund_notice_hours', b.refund_notice_hours,
    'status', a.status,
    'can_change', v_can,
    'awaits_owner', mimo_awaits_owner(a),
    'late_notice', mimo_late_notice(a, l, b),
    -- para trocar: os mesmos dados do link, sem contar o próprio horário como ocupado
    'today', e.today,
    'earliest_date', e.earliest_date,
    'earliest_min', e.earliest_min,
    'last_date', e.today + l.days_ahead,
    'slot_step_min', b.slot_step_min,
    'hours', case when v_can then coalesce((
      select jsonb_agg(jsonb_build_object('weekday', h.weekday, 'open_min', h.open_min, 'close_min', h.close_min,
                                          'lunch_start_min', h.lunch_start_min, 'lunch_end_min', h.lunch_end_min))
        from business_hours h where h.business_id = b.id), '[]'::jsonb) else '[]'::jsonb end,
    'busy', case when v_can then coalesce((
      select jsonb_agg(jsonb_build_object('date', y.date, 'start_min', y.start_min, 'end_min', y.end_min))
        from mimo_busy_except(b.id, a.id, e.today, e.today + l.days_ahead) y), '[]'::jsonb) else '[]'::jsonb end
  );
end $$;

-- Como mimo_busy (0004), mas ignora um atendimento (o que está sendo trocado).
create or replace function public.mimo_busy_except(b uuid, skip uuid, d1 date, d2 date)
returns table (date date, start_min int, end_min int)
language sql stable set search_path = public as $$
  select a.date,
         a.start_min - case when a.place = 'domicilio' then a.travel_min else 0 end,
         a.start_min + a.duration_min + case when a.place = 'domicilio' then a.travel_min else 0 end
    from appointments a
   where a.business_id = b and a.id <> skip and a.date between d1 and d2
     and a.status in ('agendado', 'confirmado', 'chegou', 'concluido')
  union all
  select k.date, k.start_min, k.end_min
    from blocks k
   where k.business_id = b and k.date between d1 and d2;
$$;

create or replace function public.confirm_my_booking(p_id uuid) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare
  a appointments;
  l booking_links;
begin
  select * into a from appointments where id = p_id for update;
  if not found then raise exception 'horario_nao_encontrado'; end if;
  select * into l from booking_links where business_id = a.business_id;
  if not mimo_can_change(a, l) then raise exception 'horario_fechado'; end if;
  if mimo_awaits_owner(a) then raise exception 'falta_a_dona'; end if;
  if a.status = 'agendado' then
    update appointments set status = 'confirmado' where id = a.id;
    insert into client_notices (business_id, appointment_id, kind, client_name, date, start_min)
    select a.business_id, a.id, 'confirmou', c.name, a.date, a.start_min from clients c where c.id = a.client_id;
  end if;
  return my_booking(p_id);
end $$;

create or replace function public.cancel_my_booking(p_id uuid) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare
  a appointments;
  b businesses;
  l booking_links;
  e record;
begin
  select * into a from appointments where id = p_id for update;
  if not found then raise exception 'horario_nao_encontrado'; end if;
  select * into b from businesses where id = a.business_id;
  select * into l from booking_links where business_id = a.business_id;
  if not mimo_can_change(a, l) then raise exception 'horario_fechado'; end if;
  select * into e from mimo_earliest(l);

  -- Sinal: pago dentro do prazo continua "pago" até a dona devolver o Pix e
  -- marcar no app; fora do prazo fica retido, como combinado no agendamento.
  update appointments set
    status = 'desmarcado',
    deposit_status = case
      when a.deposit_status = 'aguardando' then 'sem_sinal'
      when a.deposit_status = 'pago' and mimo_late_notice(a, l, b) then 'retido'
      else a.deposit_status end,
    notes = concat_ws(E'\n', nullif(a.notes, ''), 'Desmarcado pela cliente em ' || to_char(e.today, 'DD/MM'))
   where id = a.id;
  -- vale usado neste horário: o saldo volta
  delete from voucher_uses where appointment_id = a.id;
  insert into client_notices (business_id, appointment_id, kind, client_name, date, start_min)
  select a.business_id, a.id, 'desmarcou', c.name, a.date, a.start_min from clients c where c.id = a.client_id;
  return my_booking(p_id);
end $$;

-- Troca o dia e a hora, com as mesmas regras de um pedido novo.
create or replace function public.move_my_booking(p_id uuid, p_date date, p_start_min int) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare
  a appointments;
  b businesses;
  l booking_links;
  h business_hours;
  e record;
  v_travel int;
begin
  select * into a from appointments where id = p_id;
  if not found then raise exception 'horario_nao_encontrado'; end if;
  -- mesma trava do request_booking: um pedido por vez em cada agenda
  select * into l from booking_links where business_id = a.business_id for update;
  select * into a from appointments where id = p_id for update;
  select * into b from businesses where id = a.business_id;
  if not mimo_can_change(a, l) then raise exception 'horario_fechado'; end if;
  if a.deposit_status = 'pago' and mimo_late_notice(a, l, b) then raise exception 'fora_do_prazo'; end if;
  select * into e from mimo_earliest(l);
  v_travel := case when a.place = 'domicilio' then a.travel_min else 0 end;

  if p_date is null or p_start_min is null or p_date < e.earliest_date or p_date > e.today + l.days_ahead
     or (p_date = e.earliest_date and p_start_min < e.earliest_min) then
    raise exception 'horario_indisponivel';
  end if;
  if p_date = a.date and p_start_min = a.start_min then return my_booking(p_id); end if;
  select * into h from business_hours where business_id = b.id and weekday = extract(dow from p_date);
  if not found or p_start_min < h.open_min or p_start_min + a.duration_min > h.close_min
     or (p_start_min - h.open_min) % greatest(5, b.slot_step_min) <> 0 then
    raise exception 'horario_indisponivel';
  end if;
  if h.lunch_start_min is not null and h.lunch_end_min is not null
     and p_start_min - v_travel < h.lunch_end_min and h.lunch_start_min < p_start_min + a.duration_min + v_travel then
    raise exception 'horario_ocupado';
  end if;
  if exists (select 1 from mimo_busy_except(b.id, a.id, p_date, p_date) x
              where p_start_min - v_travel < x.end_min and x.start_min < p_start_min + a.duration_min + v_travel) then
    raise exception 'horario_ocupado';
  end if;
  -- contra abuso: no máximo 5 trocas do mesmo horário por dia
  if (select count(*) from client_notices
       where appointment_id = a.id and kind = 'remarcou' and created_at > now() - interval '1 day') >= 5 then
    raise exception 'muitas_trocas';
  end if;

  update appointments set date = p_date, start_min = p_start_min, status = 'agendado' where id = a.id;
  insert into client_notices (business_id, appointment_id, kind, client_name, date, start_min, old_date, old_start_min)
  select a.business_id, a.id, 'remarcou', c.name, p_date, p_start_min, a.date, a.start_min
    from clients c where c.id = a.client_id;
  return my_booking(p_id);
end $$;

-- ------------------------------------------------------------ o presente

create or replace function public.gift_page(p_id uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'code', v.code,
    'kind', v.kind,
    'service_name', v.service_name,
    'service_id', (select s.id from services s where s.id = v.service_id and s.active),
    'amount_cents', v.amount_cents,
    'balance_cents', greatest(0, v.amount_cents - coalesce((select sum(u.amount_cents) from voucher_uses u where u.voucher_id = v.id), 0)),
    'to_name', v.to_name,
    'from_name', v.from_name,
    'message', v.message,
    'color', v.color,
    'expires_at', v.expires_at,
    'status', v.status,
    'today', (now() at time zone l.timezone)::date,
    'business', b.name,
    'owner_name', b.owner_name,
    'address', l.address,
    'whatsapp', x.whatsapp,
    'slug', case when l.enabled then l.slug end)
    from gift_vouchers v
    join businesses b on b.id = v.business_id
    join booking_links l on l.business_id = b.id
    left join business_extras x on x.business_id = b.id
   where v.id = p_id;
$$;

-- ------------------------------------------------------------ permissões

revoke execute on function public.mimo_first_name(text),
  public.mimo_link_request_notice(),
  public.mimo_can_change(public.appointments, public.booking_links),
  public.mimo_awaits_owner(public.appointments),
  public.mimo_late_notice(public.appointments, public.booking_links, public.businesses),
  public.mimo_busy_except(uuid, uuid, date, date)
  from public, anon, authenticated;

revoke execute on function public.my_booking(uuid), public.confirm_my_booking(uuid),
  public.cancel_my_booking(uuid), public.move_my_booking(uuid, date, int), public.gift_page(uuid) from public;
grant execute on function public.my_booking(uuid), public.confirm_my_booking(uuid),
  public.cancel_my_booking(uuid), public.move_my_booking(uuid, date, int), public.gift_page(uuid)
  to anon, authenticated;
