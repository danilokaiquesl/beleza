import { describe, expect, it } from 'vitest';

import { amountDue, depositOnCancel, depositPercentOk, noticeText, refundNoticeOk, suggestedDeposit, sumServices, totalCents } from './booking';
import { clientStats, whatsappLink, whoToCall } from './clients';
import { addMonths, hhmm, parseHHMM } from './dates';
import { costPerUse, monthSummary, unpaidFixedCosts } from './finance';
import { brl, parseBRL } from './money';
import { SEED_SERVICES, SEED_SETTINGS } from './seed';
import { freeSlots } from './slots';
import type { Appointment, Client } from './types';

// 2026-12-16 é uma quarta-feira (expediente 9h-19h, almoço 12h-13h no seed)
const WED = '2026-12-16';

function appt(p: Partial<Appointment>): Appointment {
  return {
    id: Math.random().toString(36).slice(2),
    clientId: 'c1',
    serviceIds: [],
    date: WED,
    startMin: 9 * 60,
    durationMin: 60,
    place: 'salao',
    travelMin: 0,
    servicesCents: 10000,
    travelFeeCents: 0,
    discountCents: 0,
    depositCents: 0,
    depositStatus: 'sem_sinal',
    status: 'agendado',
    createdAt: WED,
    ...p,
  };
}

describe('dinheiro', () => {
  it('formata e lê reais', () => {
    expect(brl(123456)).toBe('R$ 1.234,56');
    expect(brl(-500)).toBe('-R$ 5,00');
    expect(parseBRL('35')).toBe(3500);
    expect(parseBRL('1.234,5')).toBe(123450);
    expect(parseBRL('abc')).toBeNull();
  });
});

describe('datas', () => {
  it('horas e meses', () => {
    expect(hhmm(545)).toBe('09:05');
    expect(parseHHMM('9:30')).toBe(570);
    expect(parseHHMM('25:00')).toBeNull();
    expect(addMonths('2026-12', 1)).toBe('2027-01');
  });
});

describe('horários livres', () => {
  const base = { date: WED, settings: SEED_SETTINGS, appointments: [] as Appointment[], place: 'salao' as const, travelMin: 0 };

  it('respeita expediente e almoço', () => {
    const s = freeSlots({ ...base, durationMin: 60 });
    expect(s[0]).toBe(9 * 60);
    expect(s).toContain(11 * 60); // 11h-12h cabe
    expect(s).not.toContain(11 * 60 + 30); // invadiria o almoço
    expect(s).not.toContain(12 * 60);
    expect(s).toContain(13 * 60);
    expect(s[s.length - 1]).toBe(18 * 60); // termina às 19h
  });

  it('dia fechado não tem horário', () => {
    expect(freeSlots({ ...base, date: '2026-12-14', durationMin: 30 })).toEqual([]); // segunda
  });

  it('não bate em outro atendimento', () => {
    const s = freeSlots({ ...base, durationMin: 60, appointments: [appt({ startMin: 14 * 60, durationMin: 60 })] });
    expect(s).not.toContain(13 * 60 + 30);
    expect(s).not.toContain(14 * 60);
    expect(s).toContain(13 * 60);
    expect(s).toContain(15 * 60);
  });

  it('atendimento desmarcado libera o horário', () => {
    const s = freeSlots({ ...base, durationMin: 60, appointments: [appt({ startMin: 14 * 60, status: 'desmarcado' })] });
    expect(s).toContain(14 * 60);
  });

  it('domicílio reserva ida e volta', () => {
    const s = freeSlots({
      ...base,
      durationMin: 60,
      place: 'domicilio',
      travelMin: 30,
      appointments: [appt({ startMin: 15 * 60, durationMin: 60 })],
    });
    // 13h30 + 60 + 30 de volta = 15h → ok; 14h terminaria a volta às 15h30 → bate
    expect(s).toContain(13 * 60 + 30);
    expect(s).not.toContain(14 * 60);
    // depois: o outro acaba 16h; ida de 30 → começa 16h30
    expect(s).not.toContain(16 * 60);
    expect(s).toContain(16 * 60 + 30);
  });

  it('respeita bloqueios e "não antes de"', () => {
    const s = freeSlots({
      ...base,
      durationMin: 30,
      blocks: [{ id: 'b', date: WED, startMin: 9 * 60, endMin: 10 * 60 }],
      notBeforeMin: 9 * 60 + 15,
    });
    expect(s[0]).toBe(10 * 60);
  });
});

describe('agendamento e sinal', () => {
  it('soma serviços', () => {
    const r = sumServices(SEED_SERVICES.filter((s) => s.id === 'sv-henna' || s.id === 'sv-buco'));
    expect(r).toEqual({ priceCents: 5700, durationMin: 60 });
  });

  it('sinal de 30% descontado no final', () => {
    const a = appt({ servicesCents: 14000, travelFeeCents: 3000, discountCents: 1000 });
    expect(totalCents(a)).toBe(16000);
    const dep = suggestedDeposit(totalCents(a), SEED_SETTINGS);
    expect(dep).toBe(4800);
    expect(amountDue({ ...a, depositCents: dep, depositStatus: 'aguardando' })).toBe(16000);
    expect(amountDue({ ...a, depositCents: dep, depositStatus: 'pago' })).toBe(11200);
  });

  it('desmarcar com 48h devolve o sinal, em cima da hora retém', () => {
    const a = appt({ date: '2026-12-18', startMin: 10 * 60, depositCents: 3000, depositStatus: 'pago' });
    expect(depositOnCancel(a, '2026-12-16', 10 * 60, SEED_SETTINGS)).toBe('devolvido');
    expect(depositOnCancel(a, '2026-12-16', 10 * 60 + 1, SEED_SETTINGS)).toBe('retido');
    expect(depositOnCancel({ ...a, depositStatus: 'sem_sinal' }, '2026-12-01', 0, SEED_SETTINGS)).toBeNull();
  });

  it('se quem desmarca é a profissional, o sinal volta em qualquer prazo', () => {
    const a = appt({ date: '2026-12-18', startMin: 10 * 60, depositCents: 3000, depositStatus: 'pago' });
    expect(depositOnCancel(a, '2026-12-18', 10 * 60 - 1, SEED_SETTINGS, 'dona')).toBe('devolvido');
    expect(depositOnCancel({ ...a, depositStatus: 'aguardando' }, '2026-12-18', 0, SEED_SETTINGS, 'dona')).toBeNull();
  });

  it('segue a regra que ela configurou', () => {
    const a = appt({ date: '2026-12-18', startMin: 10 * 60, depositCents: 3000, depositStatus: 'pago' });
    expect(suggestedDeposit(10000, { depositPercent: 45 })).toBe(4500);
    expect(depositOnCancel(a, '2026-12-17', 10 * 60, { refundNoticeHours: 24 })).toBe('devolvido');
    expect(depositOnCancel(a, '2026-12-17', 10 * 60 + 1, { refundNoticeHours: 24 })).toBe('retido');
    // 0 = sempre devolve, desde que avise antes da hora
    expect(depositOnCancel(a, '2026-12-18', 10 * 60 - 1, { refundNoticeHours: 0 })).toBe('devolvido');
    expect(depositOnCancel(a, '2026-12-18', 10 * 60 + 1, { refundNoticeHours: 0 })).toBe('retido');
    expect([noticeText(0), noticeText(12)]).toEqual(['até a hora marcada', 'com 12h de antecedência']);
    expect([0, 1, 100, 101].map(depositPercentOk)).toEqual([false, true, true, false]);
    expect([0, 168, 169].map(refundNoticeOk)).toEqual([true, true, false]);
  });
});

describe('clientes', () => {
  const ana: Client = { id: 'c1', name: 'Ana Souza', phone: '(11) 98888-7777', createdAt: '2026-01-01', active: true };
  const bia: Client = { id: 'c2', name: 'Bia', phone: '11977776666', createdAt: '2026-01-01', active: true };
  const inativa: Client = { ...bia, id: 'c3', active: false };

  const hist = [
    appt({ clientId: 'c1', date: '2026-09-01', status: 'concluido', servicesCents: 3500 }),
    appt({ clientId: 'c1', date: '2026-10-01', status: 'concluido', servicesCents: 4500 }),
    appt({ clientId: 'c1', date: '2026-10-31', status: 'concluido', servicesCents: 3500 }),
    appt({ clientId: 'c1', date: '2026-11-15', status: 'faltou' }),
    appt({ clientId: 'c2', date: '2026-12-10', status: 'concluido', servicesCents: 17000 }),
    appt({ clientId: 'c3', date: '2026-06-10', status: 'concluido', servicesCents: 17000 }),
  ];

  it('calcula LTV, ticket e ritmo', () => {
    const st = clientStats('c1', hist, WED);
    expect(st.visits).toBe(3);
    expect(st.ltvCents).toBe(11500);
    expect(st.ticketCents).toBe(3833);
    expect(st.avgIntervalDays).toBe(30);
    expect(st.noShows).toBe(1);
  });

  it('quem chamar hoje: passou do ritmo, sem horário marcado, só ativas', () => {
    const list = whoToCall([ana, bia, inativa], hist, WED);
    expect(list.map((s) => s.client.id)).toEqual(['c1']);
    const comHorario = [...hist, appt({ clientId: 'c1', date: '2026-12-20' })];
    expect(whoToCall([ana], comHorario, WED)).toEqual([]);
  });

  it('link do WhatsApp com DDI', () => {
    expect(whatsappLink(ana.phone, 'oi')).toBe('https://api.whatsapp.com/send?phone=5511988887777&text=oi');
  });
});

describe('financeiro', () => {
  it('resume o mês', () => {
    const s = monthSummary(
      [
        { id: '1', date: '2026-12-02', kind: 'entrada', category: 'atendimento', description: '', amountCents: 10000 },
        { id: '2', date: '2026-12-03', kind: 'saida', category: 'material', description: '', amountCents: 2500 },
        { id: '3', date: '2026-11-30', kind: 'entrada', category: 'atendimento', description: '', amountCents: 99999 },
      ],
      '2026-12',
    );
    expect(s).toMatchObject({ inCents: 10000, outCents: 2500, profitCents: 7500 });
  });

  it('custos fixos pendentes e custo por uso', () => {
    const costs = [
      { id: 'a', name: 'DAS do MEI', amountCents: 7600, dueDay: 20, remind: true },
      { id: 'b', name: 'Internet', amountCents: 10000, dueDay: 10, remind: true },
    ];
    const tx = [{ id: 't', date: '2026-12-10', kind: 'saida' as const, category: 'custo fixo', description: 'Internet', amountCents: 10000 }];
    expect(unpaidFixedCosts(costs, tx, '2026-12').map((c) => c.name)).toEqual(['DAS do MEI']);
    expect(costPerUse({ id: 'h', name: 'Henna', unit: 'g', packQty: 2, packPriceCents: 4500, qty: 2, minQty: 0 }, 0.1)).toBe(225);
  });
});
