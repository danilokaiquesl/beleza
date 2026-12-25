-- Me Mimei: feedback das profissionais, enviado pelo app (Ajustes > Enviar feedback).
--
-- Quem usa o app só envia. Quem lê é quem está em app_admins, tabela que o app
-- não altera: a pessoa entra nela pelo SQL Editor (veja docs/supabase.md).
--
-- Só cria coisas novas; o app funciona sem esta migração (a opção não aparece).

create table public.app_admins (
  user_id uuid primary key references auth.users (id) on delete cascade
);
alter table public.app_admins enable row level security;
revoke all on public.app_admins from anon, authenticated;

create table public.feedback (
  id uuid primary key,
  -- conta excluída leva junto o que ela enviou
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('ideia', 'problema', 'elogio')),
  message text not null check (char_length(message) between 3 and 2000),
  contact text check (char_length(contact) <= 30), -- só se ela quiser resposta
  device text check (char_length(device) <= 80),
  resolved boolean not null default false,
  created_at timestamptz not null default now()
);
create index feedback_created_idx on public.feedback (created_at desc);
create index feedback_user_idx on public.feedback (user_id, created_at desc);

-- Ninguém fala direto com a tabela: tudo passa pelas funções abaixo.
alter table public.feedback enable row level security;
revoke all on public.feedback from anon, authenticated;

-- O id vem do aparelho: tentar de novo depois de a internet cair não repete o envio.
create function public.send_feedback(p_id uuid, p_kind text, p_message text, p_contact text default null, p_device text default null)
returns void
language plpgsql volatile security definer set search_path = public as $$
declare
  v_message text := trim(coalesce(p_message, ''));
  v_contact text := nullif(trim(coalesce(p_contact, '')), '');
begin
  if auth.uid() is null then raise exception 'sem_login'; end if;
  if p_id is null or p_kind is null or p_kind not in ('ideia', 'problema', 'elogio') then raise exception 'tipo_invalido'; end if;
  if char_length(v_message) not between 3 and 2000 then raise exception 'mensagem_invalida'; end if;
  if char_length(v_contact) > 30 then raise exception 'contato_invalido'; end if;
  if exists (select 1 from feedback where id = p_id and user_id = auth.uid()) then return; end if;

  perform pg_advisory_xact_lock(hashtext('feedback'), hashtext(auth.uid()::text)); -- um envio por vez
  if (select count(*) from feedback where user_id = auth.uid() and created_at > now() - interval '1 day') >= 20 then
    raise exception 'muitos_envios';
  end if;

  insert into feedback (id, user_id, kind, message, contact, device)
  values (p_id, auth.uid(), p_kind, v_message, v_contact, nullif(left(trim(coalesce(p_device, '')), 80), ''))
  on conflict (id) do nothing;
end $$;

-- O que chegou, do mais novo para o mais antigo. null = esta conta não lê feedback.
create function public.feedback_inbox() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not exists (select 1 from app_admins where user_id = auth.uid()) then return null; end if;
  return (
    select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at desc), '[]'::jsonb)
      from (select f.id, f.kind, f.message, f.contact, f.device, f.resolved, f.created_at,
                   b.name as business_name, b.owner_name
              from feedback f left join businesses b on b.owner_id = f.user_id
             order by f.resolved, f.created_at desc limit 300) x);
end $$;

create function public.resolve_feedback(p_id uuid, p_resolved boolean) returns boolean
language plpgsql volatile security definer set search_path = public as $$
begin
  if not exists (select 1 from app_admins where user_id = auth.uid()) then return false; end if;
  update feedback set resolved = coalesce(p_resolved, false) where id = p_id;
  return found;
end $$;

revoke execute on function public.send_feedback(uuid, text, text, text, text), public.feedback_inbox(),
  public.resolve_feedback(uuid, boolean) from public, anon;
grant execute on function public.send_feedback(uuid, text, text, text, text), public.feedback_inbox(),
  public.resolve_feedback(uuid, boolean) to authenticated;
