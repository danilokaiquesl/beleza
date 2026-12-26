import { describe, expect, it } from 'vitest';

import { buildMessage, DEFAULT_MESSAGES, fillTemplate, isCustom, messageTemplate, saveTemplate, usesVar, type AppointmentMessage, type MessageLinks } from './messages';
import { brl } from './money';
import { SEED_SERVICES, SEED_SETTINGS } from './seed';
import type { Appointment } from './types';

const appt: Appointment = {
  id: 'ag-1', clientId: 'cl-1', serviceIds: ['sv-design'], date: '2026-12-18', startMin: 14 * 60, durationMin: 30,
  place: 'salao', travelMin: 0, servicesCents: 3500, travelFeeCents: 0, discountCents: 0, depositCents: 0,
  depositStatus: 'sem_sinal', status: 'agendado', createdAt: '2026-12-17',
};
const client = { name: 'Ana Paula Souza' };

describe('modelos de mensagem', () => {
  it('sem texto próprio usa o padrão', () => {
    expect(messageTemplate(SEED_SETTINGS, 'confirm')).toBe(DEFAULT_MESSAGES.confirm);
    expect(messageTemplate({ ...SEED_SETTINGS, msgConfirm: '   ' }, 'confirm')).toBe(DEFAULT_MESSAGES.confirm);
    expect(isCustom(SEED_SETTINGS, 'confirm')).toBe(false);
    expect(isCustom({ ...SEED_SETTINGS, msgConfirm: DEFAULT_MESSAGES.confirm }, 'confirm')).toBe(false);
  });

  it('padrão de confirmação, sem o link quando a página ainda não existe', () => {
    const msg = buildMessage('confirm', appt, client, SEED_SERVICES, SEED_SETTINGS);
    expect(msg).toMatch(/^Oi, Ana! Seu horário de Design de sobrancelha é .+, às 14:00\. Posso confirmar\?$/);
  });

  it('com a página da cliente, o link entra no fim', () => {
    const msg = buildMessage('confirm', appt, client, SEED_SERVICES, SEED_SETTINGS, { link: 'https://x/meu-horario/1' });
    expect(msg.endsWith('confirme ou troque por aqui: https://x/meu-horario/1')).toBe(true);
  });

  it('usa o texto dela com os campos trocados', () => {
    const s = { ...SEED_SETTINGS, msgConfirm: 'Oiee {Nome}! {serviços} {hora}, {local}. Valor {valor}. Beijo, {espaco} {xyz}' };
    expect(isCustom(s, 'confirm')).toBe(true);
    expect(buildMessage('confirm', appt, client, SEED_SERVICES, s)).toBe(
      `Oiee Ana! Design de sobrancelha 14:00, no MIHMAKEUPS. Valor ${brl(3500)}. Beijo, MIHMAKEUPS {xyz}`,
    );
  });

  it('domicílio mostra o endereço', () => {
    const s = { ...SEED_SETTINGS, msgConfirm: '{local}' };
    const a = { ...appt, place: 'domicilio' as const, address: 'Rua A, 10' };
    expect(buildMessage('confirm', a, client, SEED_SERVICES, s)).toBe('a domicílio (Rua A, 10)');
  });

  it('pós-atendimento junta os cuidados', () => {
    const s = { ...SEED_SETTINGS, msgAftercare: 'Amei te atender, {nome}!\n{cuidados}' };
    expect(buildMessage('aftercare', appt, client, SEED_SERVICES, s)).toBe(
      'Amei te atender, Ana!\n• Design de sobrancelha: Evite maquiagem e sol direto na região por 24h.',
    );
  });

  it('acha campos no texto', () => {
    expect(usesVar(DEFAULT_MESSAGES.aftercare, 'cuidados')).toBe(true);
    expect(usesVar('Obrigada {nome}', 'cuidados')).toBe(false);
    expect(fillTemplate('{ nome } e {nada}', { nome: 'Bia' })).toBe('Bia e {nada}');
  });
});

describe('mensagens de resposta', () => {
  const links = { link: 'https://x/meu-horario/1', agendar: 'https://x/agendar/mih' };
  const paid = { ...appt, depositCents: 1350, depositStatus: 'pago' as const };
  const say = (kind: AppointmentMessage, a = appt, l: MessageLinks = links) => buildMessage(kind, a, client, SEED_SERVICES, SEED_SETTINGS, l);

  it('pedido aceito leva a página do horário', () => {
    expect(say('accepted')).toBe(
      'Oi, Ana! Seu horário está confirmado: Design de sobrancelha, sexta, 18 de dez, às 14:00. Te espero!\n\nPara ver, trocar ou desmarcar: https://x/meu-horario/1',
    );
  });

  it('recusa com sinal pago fala da devolução', () => {
    expect(say('declined', paid)).toBe(
      `Oi, Ana! Vi seu pedido para sexta, 18 de dez, às 14:00, mas não consigo atender nesse horário. O sinal de ${brl(1350)} vai ser devolvido.\n\nQuer escolher outro? https://x/agendar/mih`,
    );
  });

  it('sem sinal pago, a frase do sinal sai', () => {
    expect(say('cancelled')).toBe(
      'Oi, Ana! Precisei desmarcar seu horário de sexta, 18 de dez, às 14:00. Desculpa pelo transtorno!\n\nVamos achar outro dia? https://x/agendar/mih',
    );
    expect(say('declined', { ...paid, depositStatus: 'aguardando' })).not.toContain('sinal');
  });

  it('sem link, a linha dele sai', () => {
    expect(say('moved', appt, {})).toBe('Oi, Ana! Seu horário mudou: agora é sexta, 18 de dez, às 14:00.');
    expect(say('declined', appt, {})).toBe('Oi, Ana! Vi seu pedido para sexta, 18 de dez, às 14:00, mas não consigo atender nesse horário.');
  });

  it('usa o texto que ela salvou', () => {
    const s = { ...SEED_SETTINGS, messages: { moved: 'Mudou para {hora}!' } };
    expect(isCustom(s, 'moved')).toBe(true);
    expect(isCustom(s, 'accepted')).toBe(false);
    expect(buildMessage('moved', appt, client, SEED_SERVICES, s)).toBe('Mudou para 14:00!');
  });

  it('salvar e voltar ao padrão', () => {
    const own = saveTemplate(SEED_SETTINGS, 'moved', 'Oi');
    expect(own).toEqual({ messages: { moved: 'Oi' } });
    expect(saveTemplate({ ...SEED_SETTINGS, ...own }, 'moved', DEFAULT_MESSAGES.moved)).toEqual({ messages: undefined });
    expect(saveTemplate(SEED_SETTINGS, 'confirm', 'Oi')).toEqual({ msgConfirm: 'Oi' });
  });
});
