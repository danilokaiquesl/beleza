-- Me Mimei: textos das mensagens novas (pedido aceito, recusado, desmarque, mudança
-- de horário e lembrete) e a marca de "Lembrada" de cada horário.
--
-- Só cria duas tabelas novas; nada do que existe muda. Pode rodar antes ou depois
-- de publicar o app: sem elas, os textos e as marcas ficam só no aparelho e sobem
-- sozinhos quando as tabelas existirem. A cliente não vê: nenhuma função pública lê daqui.

create table public.message_templates (
  business_id uuid not null references public.businesses (id) on delete cascade,
  kind text not null check (kind in ('accepted', 'declined', 'cancelled', 'moved', 'reminder')),
  body text not null check (char_length(body) between 1 and 2000),
  primary key (business_id, kind)
);

-- Para qual dia e hora ela abriu o lembrete. Se o horário mudar, a marca deixa de valer.
create table public.appointment_reminders (
  appointment_id uuid primary key references public.appointments (id) on delete cascade,
  business_id uuid not null references public.businesses (id) on delete cascade,
  date date not null,
  start_min int not null
);
create index appointment_reminders_business_idx on public.appointment_reminders (business_id);

alter table public.message_templates enable row level security;
create policy "dona do negócio" on public.message_templates for all
  using (public.is_owner(business_id))
  with check (public.is_owner(business_id));

alter table public.appointment_reminders enable row level security;
create policy "dona do negócio" on public.appointment_reminders for all
  using (public.is_owner(business_id))
  with check (
    public.is_owner(business_id)
    and exists (select 1 from public.appointments a where a.id = appointment_id and a.business_id = appointment_reminders.business_id)
  );

revoke all on public.message_templates, public.appointment_reminders from anon;
grant select, insert, update, delete on public.message_templates, public.appointment_reminders to authenticated;
