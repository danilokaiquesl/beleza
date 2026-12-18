-- Mimo: modelos das mensagens de WhatsApp (Ajustes > Mensagens).
--
-- A profissional escreve o próprio texto da confirmação do horário e da
-- mensagem de pós-atendimento, com campos como {nome}, {data} e {cuidados}.
-- Vazio (null) = o app usa o texto padrão.

alter table public.businesses add column if not exists msg_confirm text check (char_length(msg_confirm) <= 2000);
alter table public.businesses add column if not exists msg_aftercare text check (char_length(msg_aftercare) <= 2000);
