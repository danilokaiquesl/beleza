import { describe, expect, it } from 'vitest';

import { returnMessage, sinceText, varsFor } from './messages';
import { clientReturns, lateClients, nextCall, openCall, returnDays, whoToCall } from './returns';
import { SEED_SERVICES, SEED_SETTINGS } from './seed';
import type { Appointment, Client, Service } from './types';

const DAY = '2026-12-26';
let n = 0;
const appt = (clientId: string, date: string, serviceIds: string[], p: Partial<Appointment> = {}): Appointment => ({
  id: `a${n++}`, clientId, serviceIds, date, startMin: 600, durationMin: 30, place: 'salao', travelMin: 0, servicesCents: 3500, travelFeeCents: 0,
  discountCents: 0, depositCents: 0, depositStatus: 'sem_sinal', status: 'concluido', createdAt: date, ...p,
});
const client = (id: string, p: Partial<Client> = {}): Client => ({ id, name: `${id} Lima`, phone: '1', createdAt: '2026-01-01', active: true, ...p });
const ana = client('ana');
const call = (clients: Client[], appts: Appointment[], services: Service[] = SEED_SERVICES, day = DAY) => whoToCall(clients, appts, services, day);
const ids = (list: { client: Client }[]) => list.map((c) => c.client.id);

describe('prazo do serviço', () => {
  it('sugestão da categoria até ela escolher, e "não chamar" é escolha', () => {
    expect(returnDays({ category: 'sobrancelha' })).toBe(20);
    expect(returnDays({ category: 'maquiagem' })).toBeNull();
    expect(returnDays({ category: 'maquiagem', returnDays: 90 })).toBe(90);
    expect(returnDays({ category: 'sobrancelha', returnDays: null })).toBeNull();
  });

  it('sobrancelha vence em 20 dias; maquiagem de festa não chama', () => {
    expect(call([ana], [appt('ana', '2026-12-07', ['sv-design'])])).toEqual([]); // 19 dias
    expect(ids(call([ana], [appt('ana', '2026-12-06', ['sv-design'])]))).toEqual(['ana']); // 20
    expect(call([ana], [appt('ana', '2026-06-01', ['sv-mk-social'])])).toEqual([]);
  });
});

describe('ritmo da cliente', () => {
  const visits = [appt('ana', '2026-10-01', ['sv-henna']), appt('ana', '2026-11-15', ['sv-henna'])];

  it('da segunda vez no mesmo serviço em diante, vale o dela', () => {
    expect(clientReturns('ana', visits, SEED_SERVICES)).toMatchObject([{ days: 45, own: true, due: '2026-12-30' }]);
    expect(call([ana], visits)).toEqual([]);
    expect(ids(call([ana], visits, SEED_SERVICES, '2026-12-30'))).toEqual(['ana']);
  });

  it('"não chamar" vale mesmo com ritmo', () => {
    expect(clientReturns('ana', visits, SEED_SERVICES.map((s) => ({ ...s, returnDays: null })))).toEqual([]);
  });

  it('serviços diferentes não se misturam na conta', () => {
    const r = clientReturns('ana', [appt('ana', '2026-11-01', ['sv-mk-social']), appt('ana', '2026-12-01', ['sv-design'])], SEED_SERVICES);
    expect(r).toMatchObject([{ days: 20, own: false }]);
  });

  it('fez henna e depois só o design: a sobrancelha está em dia', () => {
    const appts = [appt('ana', '2026-10-01', ['sv-henna']), appt('ana', '2026-12-10', ['sv-design'])];
    expect(clientReturns('ana', appts, SEED_SERVICES).map((r) => r.service.id)).toEqual(['sv-design']);
    expect(call([ana], appts)).toEqual([]);
  });
});

describe('quem não aparece', () => {
  const late = appt('ana', '2026-11-20', ['sv-design']);

  it('marcada, na cadeira ou ainda sem dizer como foi', () => {
    for (const [date, status] of [['2027-01-10', 'agendado'], [DAY, 'chegou'], ['2026-12-24', 'confirmado']] as const) {
      expect(call([ana], [late, appt('ana', date, ['sv-design'], { status })])).toEqual([]);
    }
    expect(ids(call([ana], [late, appt('ana', '2026-12-24', ['sv-design'], { status: 'desmarcado' })]))).toEqual(['ana']);
  });

  it('inativa, recusou promoções ou veio há pouco por outro serviço', () => {
    expect(call([client('ana', { active: false })], [late])).toEqual([]);
    expect(call([client('ana', { consentAt: '2026-11-01', marketingOptIn: false })], [late])).toEqual([]);
    expect(call([ana], [late, appt('ana', '2026-12-22', ['sv-mk-social'])])).toEqual([]);
    expect(ids(call([ana], [late, appt('ana', '2026-12-10', ['sv-mk-social'])]))).toEqual(['ana']);
  });
});

describe('já chamada', () => {
  const late = appt('ana', '2026-11-01', ['sv-design']);
  const on = (called: Client['called'], day = DAY) => call([client('ana', { called })], [late], SEED_SERVICES, day);

  it('fica marcada no dia, some por 15 dias e volta uma vez', () => {
    const called = { date: '2026-12-01', times: 1 };
    expect(on(called, '2026-12-01')[0].calledAgo).toBe(0);
    expect(on(called, '2026-12-02')).toEqual([]);
    expect(on(called, '2026-12-15')).toEqual([]);
    expect(on(called, '2026-12-16')[0].calledAgo).toBe(15);
  });

  it('chamada duas vezes, aparece marcada no dia e depois só em Sumidas', () => {
    const called = { date: '2026-12-16', times: 2 };
    expect(on(called, '2026-12-16')).toHaveLength(1);
    expect(on(called, '2027-02-01')).toEqual([]);
    expect(lateClients([client('ana', { called })], [late], SEED_SERVICES, '2027-02-01')).toHaveLength(1);
  });

  it('conta as chamadas seguidas e recomeça quando ela é atendida', () => {
    expect(nextCall(ana, [late], DAY)).toEqual({ date: DAY, times: 1 });
    const again = { ...ana, called: { date: '2026-12-01', times: 1 } };
    expect(nextCall(again, [late], DAY)).toEqual({ date: DAY, times: 2 });
    expect(nextCall({ ...ana, called: { date: DAY, times: 1 } }, [late], DAY).times).toBe(1);
    const back = [late, appt('ana', '2026-12-05', ['sv-design'])];
    expect(openCall(again, back)).toBeUndefined();
    expect(nextCall(again, back, DAY).times).toBe(1);
  });
});

describe('a lista', () => {
  it('junta os serviços do mesmo dia e põe quem mais gastou primeiro', () => {
    const list = call(
      [client('bia'), ana],
      [appt('bia', '2026-12-01', ['sv-design']), appt('ana', '2026-12-04', ['sv-design', 'sv-buco'], { servicesCents: 4700 })],
    );
    expect(ids(list)).toEqual(['ana', 'bia']);
    expect(list[0].items.map((r) => r.service.id)).toEqual(['sv-design', 'sv-buco']);
    expect(list[0].daysSince).toBe(22);
  });
});

describe('mensagem de retorno', () => {
  const late = call([client('ana', { name: 'Ana Lima' })], [appt('ana', '2026-12-01', ['sv-henna'])])[0];

  it('fala do serviço; cupom e link só quando existem', () => {
    expect(returnMessage(late, late.client, SEED_SETTINGS)).toBe(
      'Oi, Ana! Aqui é do MIHMAKEUPS. Já faz 25 dias que você fez Design + henna. Quer que eu veja um horário para você essa semana?',
    );
    const full = returnMessage(late, late.client, SEED_SETTINGS, { coupon: { code: 'VOLTA10', label: '10% de desconto' }, agendar: 'https://x/agendar/mih' });
    expect(full).toContain('essa semana?\n\nSeparei para você o cupom VOLTA10, com 10% de desconto.\n\nSe preferir, escolha por aqui: https://x/agendar/mih');
  });

  it('usa o texto dela e só oferece campos que valem aqui', () => {
    expect(returnMessage(late, late.client, { ...SEED_SETTINGS, msgWinback: 'Volta, {nome}! Tem o cupom {cupom}. Beijo' })).toBe('Volta, Ana! Beijo');
    expect(varsFor('winback').map((v) => v.key)).toEqual(['nome', 'servicos', 'espaco', 'agendar', 'tempo', 'cupom']);
    expect(varsFor('confirm').map((v) => v.key)).not.toContain('tempo');
    expect([1, 59, 130].map(sinceText)).toEqual(['1 dia', '59 dias', '4 meses']);
  });
});
