-- Me Mimei: a profissional exclui a própria conta pelo app (Ajustes > Conta).
--
-- Apaga tudo de uma vez: o negócio (clientes, agenda, financeiro, link, vales e
-- o resto, pelo "on delete cascade") e o login. É a única forma de apagar
-- clientes: no dia a dia elas continuam só podendo ser inativadas.
--
-- As imagens ficam no Storage, que só deixa apagar pela API dele. Por isso são
-- dois passos: o app pergunta quais são os arquivos (my_account_files), apaga, e
-- só então chama delete_my_account, que se recusa a seguir se sobrou algum. Sem
-- essa conferência, a foto continuaria pública e ninguém mais conseguiria tirar.

-- Tabela nova daqui para a frente: business_id com "on delete cascade" e, se ela
-- apontar para clientes, serviços ou atendimentos, "cascade" ou "set null" também.

-- Todos os arquivos na pasta do negócio, em qualquer bucket.
create or replace function public.my_account_files() returns table (bucket text, path text)
language sql stable security definer set search_path = '' as $$
  select o.bucket_id::text, o.name::text
    from storage.objects o
   where split_part(o.name, '/', 1) in (select b.id::text from public.businesses b where b.owner_id = auth.uid());
$$;
revoke execute on function public.my_account_files() from public, anon;
grant execute on function public.my_account_files() to authenticated;

-- Não recebe nada: só dá para excluir a conta de quem está logada. Repetir a
-- chamada (a resposta se perdeu no caminho) não faz mal.
create or replace function public.delete_my_account() returns void
language plpgsql volatile security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
begin
  if me is null then
    raise exception 'sem_login' using errcode = '42501';
  end if;
  if exists (select 1 from public.my_account_files()) then
    raise exception 'arquivos_pendentes';
  end if;
  -- estas apontam para atendimentos, clientes e serviços sem cascata: saem antes,
  -- senão o banco recusa. O resto vai junto com o negócio.
  delete from public.transactions t using public.businesses b where b.id = t.business_id and b.owner_id = me;
  delete from public.stock_moves m using public.businesses b where b.id = m.business_id and b.owner_id = me;
  delete from public.appointments a using public.businesses b where b.id = a.business_id and b.owner_id = me;
  delete from public.businesses where owner_id = me;
  delete from auth.users where id = me;
end;
$$;
revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
