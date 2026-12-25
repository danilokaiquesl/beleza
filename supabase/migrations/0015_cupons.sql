-- Me Mimei: cupom de desconto.
--
-- A dona cria o cupom (porcentagem ou valor), com validade e limites se quiser.
-- A cliente escreve o código no link, o banco confere e o desconto entra no
-- atendimento (discount_cents, que já existia). O desconto vale para os
-- serviços, nunca para o deslocamento.
--
-- Só cria coisas novas: nenhuma tabela, coluna ou função antiga muda, então
-- pode rodar antes ou depois das outras migrações a partir da 0008. O app
-- funciona sem ela (os cupons ficam no aparelho e o link não mostra o campo).

-- ------------------------------------------------------------ tabelas

create table public.coupons (
  id uuid primary key,
  business_id uuid not null references public.businesses (id) on delete cascade,
  -- sem "unique": dois aparelhos sem internet podem criar o mesmo código, e isso
  -- não pode travar a sincronização. O link usa o ativo mais novo.
  code text not null check (code ~ '^[A-Z0-9]{3,20}$'),
  kind text not null check (kind in ('percentual', 'valor')),
  percent int check (percent between 1 and 100),
  amount_cents int check (amount_cents > 0),
  expires_at date, -- último dia para marcar com ele (null = sem validade)
  max_uses int check (max_uses > 0), -- null = sem limite
  once_per_client boolean not null default true,
  first_visit boolean not null default false, -- só para quem nunca veio
  win_back boolean not null default false, -- vai na mensagem de "quem chamar hoje"
  active boolean not null default true,
  created_at date not null,
  check ((kind = 'percentual' and percent is not null) or (kind = 'valor' and amount_cents is not null))
);
create index coupons_code_idx on public.coupons (business_id, code);

-- Qual cupom deu o desconto de cada atendimento. Horário desmarcado ou falta
-- não conta como uso: a conta olha a situação do atendimento.
create table public.coupon_uses (
  id uuid primary key,
  business_id uuid not null references public.businesses (id) on delete cascade,
  coupon_id uuid not null references public.coupons (id) on delete cascade,
  appointment_id uuid not null references public.appointments (id) on delete cascade,
  date date not null,
  amount_cents int not null check (amount_cents >= 0)
);
create index coupon_uses_coupon_idx on public.coupon_uses (coupon_id);
create index coupon_uses_appointment_idx on public.coupon_uses (appointment_id);

do $$
declare t text;
begin
  foreach t in array array['coupons', 'coupon_uses'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "dona do negócio" on public.%I for all using (public.is_owner(business_id)) with check (public.is_owner(business_id))', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end $$;

-- ------------------------------------------------------------ regras

-- Quantas vezes o cupom já foi usado (sem desmarcados e faltas).
create function public.mimo_coupon_count(p_coupon uuid) returns int
language sql stable set search_path = public as $$
  select count(*)::int
    from coupon_uses u join appointments a on a.id = u.appointment_id
   where u.coupon_id = p_coupon and a.status not in ('desmarcado', 'faltou');
$$;

-- O cupom desse código, se ainda vale; senão, o erro certo.
create function public.mimo_coupon(l public.booking_links, p_code text) returns public.coupons
language plpgsql stable set search_path = public as $$
declare
  k coupons;
begin
  select * into k from coupons
   where business_id = l.business_id and active
     and code = upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'))
   order by created_at desc, id limit 1;
  if not found then raise exception 'cupom_invalido'; end if;
  if k.expires_at < (now() at time zone l.timezone)::date then raise exception 'cupom_vencido'; end if;
  if k.max_uses is not null and mimo_coupon_count(k.id) >= k.max_uses then raise exception 'cupom_esgotado'; end if;
  return k;
end $$;

-- ------------------------------------------------------------ link

-- O link mostra o campo de cupom? Só quando há algum que ainda vale.
create function public.coupon_open(p_slug text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from booking_links l join coupons k on k.business_id = l.business_id
     where l.slug = lower(trim(p_slug)) and l.enabled and k.active
       and (k.expires_at is null or k.expires_at >= (now() at time zone l.timezone)::date)
       and (k.max_uses is null or mimo_coupon_count(k.id) < k.max_uses));
$$;

-- A cliente digitou um código: quanto ele dá de desconto e quais as condições.
create function public.coupon_check(p_slug text, p_code text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  l booking_links;
  k coupons;
begin
  select * into l from booking_links where slug = lower(trim(p_slug));
  if not found or not l.enabled then raise exception 'link_indisponivel'; end if;
  k := mimo_coupon(l, p_code);
  return jsonb_build_object(
    'code', k.code,
    'kind', k.kind,
    'percent', k.percent,
    'amount_cents', k.amount_cents,
    'expires_at', k.expires_at,
    'once_per_client', k.once_per_client,
    'first_visit', k.first_visit);
end $$;

-- Pedido com cupom: faz o pedido normal (request_booking, com todas as regras
-- dele) e põe o desconto em cima. Se o cupom não valer, nada fica gravado.
create function public.request_booking_coupon(p_coupon text, p_booking jsonb) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare
  l booking_links;
  b businesses;
  k coupons;
  a appointments;
  r jsonb;
  v_key text := mimo_phone_key(p_booking ->> 'p_phone');
  v_ids uuid[];
  v_off int;
  v_total int;
  v_deposit int;
begin
  select array_agg(x::uuid) into v_ids from jsonb_array_elements_text(p_booking -> 'p_service_ids') x;
  -- trava a agenda (como o request_booking): dois pedidos não gastam o último uso
  select * into l from booking_links where slug = lower(trim(p_booking ->> 'p_slug')) for update;
  if not found or not l.enabled then raise exception 'link_indisponivel'; end if;
  k := mimo_coupon(l, p_coupon);

  r := request_booking(
    p_slug => p_booking ->> 'p_slug',
    p_service_ids => v_ids,
    p_date => (p_booking ->> 'p_date')::date,
    p_start_min => (p_booking ->> 'p_start_min')::int,
    p_place => p_booking ->> 'p_place',
    p_zone_id => (p_booking ->> 'p_zone_id')::uuid,
    p_address => p_booking ->> 'p_address',
    p_name => p_booking ->> 'p_name',
    p_phone => p_booking ->> 'p_phone',
    p_marketing => (p_booking ->> 'p_marketing')::boolean,
    p_photos => (p_booking ->> 'p_photos')::boolean,
    p_health => p_booking ->> 'p_health',
    p_notes => p_booking ->> 'p_notes',
    p_lat => (p_booking ->> 'p_lat')::double precision,
    p_lng => (p_booking ->> 'p_lng')::double precision,
    p_km => (p_booking ->> 'p_km')::numeric);

  select * into a from appointments where id = (r ->> 'id')::uuid;
  select * into b from businesses where id = a.business_id;

  -- a mesma pessoa é o mesmo telefone, ainda que o cadastro esteja repetido
  if k.once_per_client and exists (
    select 1 from coupon_uses u
      join appointments x on x.id = u.appointment_id
      join clients c on c.id = x.client_id
     where u.coupon_id = k.id and x.status not in ('desmarcado', 'faltou') and mimo_phone_key(c.phone) = v_key) then
    raise exception 'cupom_ja_usado';
  end if;
  if k.first_visit and exists (
    select 1 from appointments x join clients c on c.id = x.client_id
     where x.business_id = b.id and x.id <> a.id and x.status not in ('desmarcado', 'faltou')
       and mimo_phone_key(c.phone) = v_key) then
    raise exception 'cupom_primeira_visita';
  end if;

  v_off := least(a.services_cents, case when k.kind = 'percentual' then round(a.services_cents * k.percent / 100.0)::int else k.amount_cents end);
  v_total := a.services_cents + a.travel_fee_cents - v_off;
  v_deposit := case when a.deposit_cents > 0 then round(v_total * b.deposit_percent / 100.0)::int else 0 end;

  update appointments set
    discount_cents = v_off,
    deposit_cents = v_deposit,
    deposit_status = case when v_deposit > 0 then 'aguardando' else 'sem_sinal' end
   where id = a.id;
  insert into coupon_uses (id, business_id, coupon_id, appointment_id, date, amount_cents)
  values (gen_random_uuid(), b.id, k.id, a.id, a.created_at, v_off);

  return r || jsonb_build_object(
    'total_cents', v_total,
    'discount_cents', v_off,
    'deposit_cents', v_deposit,
    'pix_key', case when v_deposit > 0 then b.pix_key end);
end $$;

-- ------------------------------------------------------------ permissões

revoke execute on function public.mimo_coupon_count(uuid),
  public.mimo_coupon(public.booking_links, text)
  from public, anon, authenticated;
revoke execute on function public.coupon_open(text), public.coupon_check(text, text),
  public.request_booking_coupon(text, jsonb) from public;
grant execute on function public.coupon_open(text), public.coupon_check(text, text),
  public.request_booking_coupon(text, jsonb) to anon, authenticated;
