-- Me Mimei: pedido de horário especial pelo link de agendamento.
--
-- A cliente sugere um dia e uma hora fora do que o link oferece (antes de
-- abrir, depois de fechar, dia fechado, data mais longe). O pedido NÃO entra na
-- agenda nem ocupa horário: fica nesta tabela até a dona combinar pelo WhatsApp
-- e marcar, ou recusar. A dona decide se a opção aparece (começa desligada).
--
-- Só cria coisas novas; o app funciona sem esta migração (a opção não aparece).

alter table public.booking_links add column accept_special boolean not null default false;

create table public.special_requests (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  client_name text not null,
  phone text not null,
  service_ids uuid[] not null,
  date date not null,
  start_min int not null check (start_min between 0 and 1439),
  place text not null check (place in ('salao', 'domicilio')),
  address text,
  notes text,
  status text not null default 'aberto' check (status in ('aberto', 'marcado', 'recusado')),
  created_at timestamptz not null default now()
);
create index special_requests_business_idx on public.special_requests (business_id, created_at desc);

-- Só o banco cria o pedido; a dona lê e muda a situação.
alter table public.special_requests enable row level security;
create policy "dona lê os pedidos" on public.special_requests for select using (public.is_owner(business_id));
create policy "dona resolve os pedidos" on public.special_requests for update
  using (public.is_owner(business_id)) with check (public.is_owner(business_id));
revoke all on public.special_requests from anon, authenticated;
grant select on public.special_requests to authenticated;
grant update (status) on public.special_requests to authenticated;

-- O pedido também vira aviso no sino.
alter table public.client_notices drop constraint client_notices_kind_check;
alter table public.client_notices add constraint client_notices_kind_check
  check (kind in ('pedido', 'confirmou', 'remarcou', 'desmarcou', 'especial'));
alter table public.client_notices
  add column special_request_id uuid references public.special_requests (id) on delete cascade;

-- O link mostra a opção?
create function public.special_open(p_slug text) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select l.enabled and l.accept_special from booking_links l where l.slug = lower(trim(p_slug))), false);
$$;

-- A cliente manda a sugestão. Volta o WhatsApp da dona, para ela já chamar.
create function public.request_special(
  p_slug text,
  p_service_ids uuid[],
  p_date date,
  p_start_min int,
  p_place text,
  p_address text,
  p_name text,
  p_phone text,
  p_notes text default null
) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare
  l booking_links;
  b businesses;
  v_name text := trim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g'));
  v_phone text := trim(coalesce(p_phone, ''));
  v_key text := mimo_phone_key(p_phone);
  v_notes text := nullif(trim(coalesce(p_notes, '')), '');
  v_address text := nullif(trim(coalesce(p_address, '')), '');
  v_ids uuid[];
  v_now timestamp;
  v_id uuid;
begin
  select * into l from booking_links where slug = lower(trim(p_slug)) for update; -- um pedido por vez
  if not found or not l.enabled then raise exception 'link_indisponivel'; end if;
  if not l.accept_special then raise exception 'especial_fechado'; end if;
  select * into b from businesses where id = l.business_id;
  v_now := now() at time zone l.timezone;

  if char_length(v_name) < 2 or char_length(v_name) > 80 then raise exception 'nome_invalido'; end if;
  if length(v_key) not in (10, 11) or char_length(v_phone) > 30 then raise exception 'telefone_invalido'; end if;
  if char_length(coalesce(v_notes, '')) > 500 or char_length(coalesce(v_address, '')) > 250 then
    raise exception 'texto_longo';
  end if;

  -- sem repetir, na ordem em que ela escolheu
  select array_agg(x order by o) into v_ids
    from (select x, min(o) as o from unnest(p_service_ids) with ordinality u(x, o) group by x) s;
  if v_ids is null or cardinality(v_ids) > 10
     or (select count(*) from services where id = any (v_ids) and business_id = b.id and active) <> cardinality(v_ids) then
    raise exception 'servico_invalido';
  end if;

  if p_place is null or p_place not in ('salao', 'domicilio') then raise exception 'local_invalido'; end if;
  if p_place = 'domicilio' and not l.home_service then raise exception 'sem_domicilio'; end if;

  -- qualquer dia e hora daqui para a frente, até um ano
  if p_date is null or p_start_min is null or p_start_min not between 0 and 1439
     or p_date > v_now::date + 366
     or p_date + make_interval(mins => p_start_min) <= v_now then
    raise exception 'sugestao_invalida';
  end if;

  -- contra abuso: por hora no negócio e em aberto por telefone
  if (select count(*) from special_requests
       where business_id = b.id and created_at > now() - interval '1 hour') >= 20
     or (select count(*) from special_requests
          where business_id = b.id and status = 'aberto' and date >= v_now::date
            and mimo_phone_key(phone) = v_key) >= 3 then
    raise exception 'muitos_pedidos';
  end if;

  insert into special_requests (business_id, client_name, phone, service_ids, date, start_min, place, address, notes)
  values (b.id, v_name, v_phone, v_ids, p_date, p_start_min, p_place,
          case when p_place = 'domicilio' then v_address end, v_notes)
  returning id into v_id;
  insert into client_notices (business_id, special_request_id, kind, client_name, date, start_min)
  values (b.id, v_id, 'especial', v_name, p_date, p_start_min);

  return jsonb_build_object('whatsapp', (select x.whatsapp from business_extras x where x.business_id = b.id));
end $$;

revoke execute on function public.special_open(text),
  public.request_special(text, uuid[], date, int, text, text, text, text, text) from public;
grant execute on function public.special_open(text),
  public.request_special(text, uuid[], date, int, text, text, text, text, text) to anon, authenticated;
