-- Mimo: ajustes para o login e a sincronização do app (src/sync).

-- Uma conta = um negócio (por enquanto). Evita criar dois se o app abrir em
-- dois aparelhos ao mesmo tempo no primeiro login.
create unique index if not exists businesses_owner_idx on public.businesses (owner_id);

-- O app fala direto com as tabelas pela API do Supabase, como usuária logada.
-- Quem decide o que cada uma vê é a RLS (0001); aqui só liberamos a API.
grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
-- Visitantes sem login não acessam nada.
revoke all on all tables in schema public from anon;
