-- Me Mimei: "Já paguei o sinal" na página da cliente e aviso no celular da
-- profissional com o app fechado (web push).
--
-- Só cria coisas novas e aceita mais um tipo de aviso. Pode rodar antes ou depois
-- de publicar o app: sem ela, o botão da cliente e a chave de avisos não aparecem.
-- Para os avisos funcionarem falta ainda a chave (push_key): veja docs/supabase.md.

create extension if not exists pg_net;

-- ------------------------------------------------------------ sinal avisado

-- A cliente disse que pagou. Não muda o sinal: quem marca como pago é a dona.
create table public.deposit_claims (
  appointment_id uuid primary key references public.appointments (id) on delete cascade,
  business_id uuid not null references public.businesses (id) on delete cascade,
  claimed_at timestamptz not null default now()
);
create index deposit_claims_business_idx on public.deposit_claims (business_id);

alter table public.deposit_claims enable row level security;
create policy "dona do negócio" on public.deposit_claims for all
  using (public.is_owner(business_id))
  with check (
    public.is_owner(business_id)
    and exists (select 1 from public.appointments a where a.id = appointment_id and a.business_id = deposit_claims.business_id)
  );
revoke all on public.deposit_claims from anon;
grant select, insert, update, delete on public.deposit_claims to authenticated;

alter table public.client_notices drop constraint client_notices_kind_check;
alter table public.client_notices add constraint client_notices_kind_check
  check (kind in ('pedido', 'confirmou', 'remarcou', 'desmarcou', 'especial', 'pagou'));

-- p_paid: null só consulta, true avisa que pagou, false desfaz.
create function public.deposit_claim(p_id uuid, p_paid boolean default null) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare
  a appointments;
  l booking_links;
begin
  select * into a from appointments where id = p_id;
  if not found then return null; end if;
  if p_paid then
    select * into l from booking_links where business_id = a.business_id;
    if not found or a.deposit_status <> 'aguardando' or a.deposit_cents <= 0 or not mimo_can_change(a, l) then
      raise exception 'sinal_fechado';
    end if;
    insert into deposit_claims (appointment_id, business_id) values (a.id, a.business_id) on conflict do nothing;
    -- contra abuso: no máximo 3 avisos do mesmo horário por dia
    if found and (select count(*) from client_notices
                   where appointment_id = a.id and kind = 'pagou' and created_at > now() - interval '1 day') < 3 then
      insert into client_notices (business_id, appointment_id, kind, client_name, date, start_min)
      select a.business_id, a.id, 'pagou', c.name, a.date, a.start_min from clients c where c.id = a.client_id;
    end if;
  elsif p_paid is false then
    delete from deposit_claims where appointment_id = a.id;
  end if;
  return jsonb_build_object('claimed_at', (select claimed_at from deposit_claims where appointment_id = a.id));
end $$;

-- ------------------------------------------------------------ avisos com o app fechado

-- Par de chaves que identifica o Me Mimei nos serviços de aviso. Uma linha só, posta
-- à mão no SQL Editor. Ninguém lê pela API: a parte privada nunca vai para o código.
create table public.push_key (
  id boolean primary key default true check (id),
  public_key text not null,
  private_key text not null
);

-- Aparelhos em que a dona ligou os avisos.
create table public.push_devices (
  endpoint text primary key,
  business_id uuid not null references public.businesses (id) on delete cascade,
  p256dh text not null,
  auth text not null,
  site text not null, -- endereço em que ela ligou: é ele que envia
  created_at timestamptz not null default now()
);
create index push_devices_business_idx on public.push_devices (business_id);

-- Avisos a enviar. O banco chama o site só com este código, que vale uma vez.
create table public.push_queue (
  token uuid primary key default gen_random_uuid(),
  notice_id uuid not null references public.client_notices (id) on delete cascade,
  site text not null,
  created_at timestamptz not null default now()
);

alter table public.push_key enable row level security;
alter table public.push_devices enable row level security;
alter table public.push_queue enable row level security;
revoke all on public.push_key, public.push_devices, public.push_queue from anon, authenticated;

-- null = os avisos ainda não foram configurados
create function public.push_public_key() returns text
language sql stable security definer set search_path = public as $$
  select public_key from push_key;
$$;

create function public.save_push(p_endpoint text, p_p256dh text, p_auth text, p_site text) returns void
language plpgsql volatile security definer set search_path = public as $$
declare
  v_business uuid;
begin
  select id into v_business from businesses where owner_id = auth.uid() limit 1;
  if v_business is null then raise exception 'sem_negocio'; end if;
  if p_endpoint !~ '^https://' or char_length(p_endpoint) > 1000
     or p_p256dh !~ '^[A-Za-z0-9_-]{87}$' or p_auth !~ '^[A-Za-z0-9_-]{22}$'
     or p_site !~ '^https://([a-z0-9-]+\.)?mimo-beleza\.pages\.dev$' then
    raise exception 'aparelho_invalido';
  end if;
  -- o mesmo aparelho pode trocar de conta: vale a última
  insert into push_devices (endpoint, business_id, p256dh, auth, site)
  values (p_endpoint, v_business, p_p256dh, p_auth, p_site)
  on conflict (endpoint) do update set business_id = excluded.business_id, p256dh = excluded.p256dh,
    auth = excluded.auth, site = excluded.site, created_at = now();
  delete from push_devices where business_id = v_business and endpoint not in (
    select endpoint from push_devices where business_id = v_business order by created_at desc limit 10);
end $$;

-- Quem tem o endereço do aparelho (ele mesmo, ou o site ao saber que não existe mais) tira da lista.
create function public.drop_push(p_endpoint text) returns void
language sql volatile security definer set search_path = public as $$
  delete from push_devices where endpoint = p_endpoint;
$$;

-- O site troca o código pelo aviso e pelos aparelhos. Código errado ou já usado: null.
create function public.take_push(p_token uuid) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare
  q push_queue;
begin
  delete from push_queue where token = p_token returning * into q;
  if not found or q.created_at < now() - interval '1 hour' then return null; end if;
  return (
    select jsonb_build_object(
      'public_key', k.public_key,
      'private_key', k.private_key,
      'notice', jsonb_build_object(
        'id', n.id, 'kind', n.kind, 'client_name', mimo_first_name(n.client_name), 'date', n.date, 'start_min', n.start_min,
        'old_date', n.old_date, 'old_start_min', n.old_start_min,
        'appointment_id', n.appointment_id, 'special_request_id', n.special_request_id),
      'devices', (select coalesce(jsonb_agg(jsonb_build_object('endpoint', d.endpoint, 'p256dh', d.p256dh, 'auth', d.auth)), '[]'::jsonb)
                    from push_devices d where d.business_id = n.business_id and d.site = q.site))
      from client_notices n, push_key k
     where n.id = q.notice_id);
end $$;

create function public.mimo_push_notice() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_site text;
  v_token uuid;
begin
  if not exists (select 1 from push_key) then return new; end if;
  delete from push_queue where created_at < now() - interval '1 day';
  for v_site in select distinct site from push_devices where business_id = new.business_id loop
    insert into push_queue (notice_id, site) values (new.id, v_site) returning token into v_token;
    perform net.http_post(url := v_site || '/push', body := jsonb_build_object('token', v_token));
  end loop;
  return new;
exception when others then
  return new; -- o aviso no celular nunca pode impedir o pedido da cliente
end $$;

-- quem só confirmou presença aparece na lista, sem tocar o celular
create trigger client_notices_push after insert on public.client_notices
  for each row when (new.kind <> 'confirmou') execute function public.mimo_push_notice();

-- ------------------------------------------------------------ permissões

revoke execute on function public.mimo_push_notice() from public, anon, authenticated;
revoke execute on function public.deposit_claim(uuid, boolean), public.push_public_key(),
  public.save_push(text, text, text, text), public.drop_push(text), public.take_push(uuid) from public, anon;
grant execute on function public.push_public_key(), public.save_push(text, text, text, text) to authenticated;
grant execute on function public.deposit_claim(uuid, boolean), public.drop_push(text), public.take_push(uuid) to anon, authenticated;
