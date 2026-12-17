-- Mimo: estoque editável (materiais, compras, ajustes e baixas) e baixa automática.
-- Rode depois da 0001 e da 0002. Pode rodar mais de uma vez sem problema.

-- Unidade livre: ela conta em doses, folhas, pares, ml, g...
alter table public.stock_items drop constraint if exists stock_items_unit_check;
alter table public.stock_items drop constraint if exists stock_items_unit_len;
alter table public.stock_items add constraint stock_items_unit_len check (char_length(unit) between 1 and 20);

-- "Excluir" material = inativar: as baixas antigas continuam apontando pra ele.
alter table public.stock_items add column if not exists active boolean not null default true;

-- Liga/desliga a baixa automática ao finalizar um atendimento.
alter table public.businesses add column if not exists auto_stock boolean not null default true;

-- Cada entrada ou saída de material: baixa de atendimento, compra ou ajuste manual.
create table if not exists public.stock_moves (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  item_id uuid not null references public.stock_items (id) on delete cascade,
  date date not null,
  kind text not null check (kind in ('baixa', 'compra', 'ajuste')),
  qty numeric not null, -- positivo entra, negativo sai
  reason text, -- motivo do ajuste manual
  cents int check (cents >= 0), -- valor pago na compra
  appointment_id uuid references public.appointments (id)
);
create index if not exists stock_moves_item_idx on public.stock_moves (business_id, item_id, date);

alter table public.stock_moves enable row level security;
drop policy if exists "dona do negócio" on public.stock_moves;
create policy "dona do negócio" on public.stock_moves for all
  using (public.is_owner(business_id)) with check (public.is_owner(business_id));
grant select, insert, update, delete on public.stock_moves to authenticated;
