import { describe, expect, it } from 'vitest';

import { directionsUrl, eventIcs, googleEventUrl } from './calendarEvent';
import { dayTitle, inMinutes } from './dates';
import { loyaltyCard, loyaltyMessage } from './loyalty';
import { needsOnboarding, suggestionsFor, weekHours } from './onboarding';
import { dueNow } from './outcome';
import { monthReport } from './report';
import { blankData, demoData, isUntouchedSeed, SEED_SERVICES } from './seed';
import type { Appointment, Voucher, VoucherUse } from './types';
import { codeInNotes, newVoucherCode, normalizeCode, plusMonths, voucherBalance, voucherCover, voucherState, vouchersToServe } from './vouchers';
import { weekOf, weekSpan } from './week';

const appt = (p: Partial<Appointment>): Appointment => ({
  id: 'a1', clientId: 'c1', serviceIds: ['sv-henna'], date: '2026-12-16', startMin: 600, durationMin: 60, place: 'salao', travelMin: 0,
  servicesCents: 4500, travelFeeCents: 0, discountCents: 0, depositCents: 0, depositStatus: 'sem_sinal', status: 'concluido', createdAt: '2026-12-01', ...p,
});
const voucher = (p: Partial<Voucher>): Voucher => ({
  id: 'v1', code: 'MIMO-7K2F', kind: 'valor', amountCents: 10000, toName: 'Bia', fromName: 'Ana', color: 'vinho', soldAt: '2026-12-01',
  expiresAt: '2027-06-01', method: 'pix', status: 'ativo', ...p,
});

describe('vale-mimo', () => {
  it('código sem letras que confundem e sem repetir', () => {
    const seq = [0, 0, 0, 0, 0.5, 0.5, 0.5, 0.5];
    const code = newVoucherCode(['MIMO-2222'], () => seq.shift()!);
    expect(code).not.toBe('MIMO-2222');
    expect(code).toMatch(/^MIMO-[2-9A-HJKMNP-Z]{4}$/);
  });
  it('entende o código digitado de vários jeitos e o que veio na observação', () => {
    for (const t of ['7k2f', 'mimo 7k2f', 'MIMO-7K2F', ' mimo7k2f ']) expect(normalizeCode(t)).toBe('MIMO-7K2F');
    expect(codeInNotes('Vale-mimo MIMO-7K2F\nchego cedo')).toBe('MIMO-7K2F');
    expect(codeInNotes('é um presente')).toBeUndefined();
  });
  it('validade não pula o fim do mês', () => {
    expect(plusMonths('2026-08-31', 6)).toBe('2027-02-28');
    expect(plusMonths('2026-12-23', 6)).toBe('2027-06-23');
  });
  it('vale de valor paga em partes e guarda o troco', () => {
    const v = voucher({});
    const uses: VoucherUse[] = [];
    const a = appt({ status: 'chegou' });
    const cover = voucherCover(v, a, SEED_SERVICES, [], uses);
    expect(cover).toBe(4500);
    uses.push({ id: 'u1', voucherId: 'v1', appointmentId: 'a1', date: a.date, amountCents: cover });
    expect(voucherBalance(v, uses)).toBe(5500);
    expect(dueNow(a, [], uses)).toBe(0);
    expect(voucherState(v, uses, '2026-12-20')).toBe('ativo');
    expect(vouchersToServe([v], uses, '2026-12-20')).toBe(5500);
    expect(voucherState(v, uses, '2027-06-02')).toBe('vencido');
  });
  it('vale de serviço cobre o serviço mesmo se o preço subiu', () => {
    const v = voucher({ kind: 'servico', serviceId: 'sv-henna', serviceName: 'Design + henna', amountCents: 4000 });
    expect(voucherCover(v, appt({ status: 'chegou' }), SEED_SERVICES, [], [])).toBe(4500);
    // outro serviço: vale só o que foi pago
    expect(voucherCover(v, appt({ status: 'chegou', serviceIds: ['sv-glam'], servicesCents: 17000 }), SEED_SERVICES, [], [])).toBe(4000);
  });
  it('cancelado não tem saldo', () => expect(voucherBalance(voucher({ status: 'cancelado' }), [])).toBe(0));
});

describe('cartão fidelidade', () => {
  const on = { loyaltyOn: true, loyaltyGoal: 3, loyaltyReward: 'um spa', loyaltySince: '2026-12-01' };
  const visits = (n: number) => Array.from({ length: n }, (_, i) => appt({ id: `a${i}` }));
  it('desligado não existe', () => expect(loyaltyCard('c1', { loyaltyOn: false }, visits(2), [])).toBeNull());
  it('só conta concluídos desde que ligou', () => {
    const list = [...visits(2), appt({ id: 'x', status: 'faltou' }), appt({ id: 'y', date: '2026-11-30' })];
    expect(loyaltyCard('c1', on, list, [])).toMatchObject({ stamps: 2, left: 1, ready: false });
  });
  it('entregar o prêmio zera e o que sobra continua', () => {
    expect(loyaltyCard('c1', on, visits(4), [])).toMatchObject({ stamps: 3, ready: true });
    const r = [{ id: 'r', clientId: 'c1', date: '2026-12-20', reward: 'um spa', stamps: 3 }];
    expect(loyaltyCard('c1', on, visits(4), r)).toMatchObject({ stamps: 1, ready: false, delivered: 1 });
  });
  it('mensagem no singular e no plural', () => {
    expect(loyaltyMessage('Ana', loyaltyCard('c1', on, visits(2), [])!)).toContain('Falta 1 visita');
    expect(loyaltyMessage('Ana', loyaltyCard('c1', on, visits(1), [])!)).toContain('Faltam 2 visitas');
  });
});

describe('relatório do mês', () => {
  it('faltas, retorno e origem', () => {
    const r = monthReport(
      [
        appt({ id: '1', date: '2026-11-10' }),
        appt({ id: '2', source: 'link' }),
        appt({ id: '3', clientId: 'c2' }),
        appt({ id: '4', clientId: 'c3', status: 'faltou' }),
      ],
      '2026-12',
    );
    expect(r).toMatchObject({ done: 2, clients: 2, returning: 1, returningPercent: 50, missed: 1, missedCents: 4500, missedPercent: 33, fromLink: 1, byHand: 2, fromLinkPercent: 33 });
  });
  it('mês vazio não divide por zero', () => expect(monthReport([], '2026-12')).toMatchObject({ done: 0, returningPercent: 0, missedPercent: 0 }));
});

describe('semana', () => {
  it('vai de segunda a domingo, também no domingo', () => {
    expect(weekOf('2026-12-20')[0]).toBe('2026-12-14');
    expect(weekOf('2026-12-14')[6]).toBe('2026-12-20');
  });
  it('a grade cresce com atendimento fora do expediente', () => {
    const days = weekOf('2026-12-16');
    const hours = { 3: { openMin: 540, closeMin: 1080 } } as const;
    expect(weekSpan(days, hours, [], [])).toEqual({ from: 540, to: 1080 });
    expect(weekSpan(days, hours, [appt({ startMin: 1090, durationMin: 60 })], [])).toEqual({ from: 540, to: 1200 });
    expect(weekSpan(days, {}, [], [])).toEqual({ from: 540, to: 1080 });
  });
});

describe('agenda do celular da cliente', () => {
  const e = { id: 'x', title: 'Design, henna em Studio', date: '2026-12-31', startMin: 1410, durationMin: 60, timezone: 'America/Sao_Paulo', location: 'Rua A; 10' };
  it('vira o dia certo e leva o fuso do espaço', () => {
    const u = new URL(googleEventUrl(e));
    expect(u.searchParams.get('dates')).toBe('20261231T233000/20270101T003000');
    expect(u.searchParams.get('ctz')).toBe('America/Sao_Paulo');
  });
  it('.ics escapa vírgula e ponto e vírgula', () => {
    const ics = eventIcs(e, new Date('2026-12-23T12:00:00Z'));
    expect(ics).toContain('SUMMARY:Design\\, henna em Studio');
    expect(ics).toContain('LOCATION:Rua A\\; 10');
    expect(ics).toContain('DTSTAMP:20261223T120000Z');
  });
  it('como chegar', () => expect(directionsUrl('Rua A, 10')).toContain('Rua%20A%2C%2010'));
});

describe('conta nova', () => {
  it('começa em branco e pede os primeiros passos', () => {
    const d = blankData();
    expect([d.services.length, d.clients.length, d.stock.length]).toEqual([0, 0, 0]);
    expect(needsOnboarding(d.settings)).toBe(true);
    let n = 0;
    expect(needsOnboarding(demoData(() => `id-${++n}`).settings)).toBe(false);
  });
  it('reconhece o exemplo antigo que ninguém mexeu', () => {
    let n = 0;
    const d = demoData(() => `id-${++n}`);
    expect(isUntouchedSeed(d)).toBe(true);
    expect(isUntouchedSeed({ ...d, clients: [{ id: 'c', name: 'Ana', phone: '1', createdAt: '2026-12-01', active: true }] })).toBe(false);
  });
  it('sugere só o que ela faz e abre só os dias marcados', () => {
    expect(new Set(suggestionsFor(['unhas']).map((s) => s.category))).toEqual(new Set(['unhas']));
    expect(suggestionsFor(['unhas', 'cabelo']).length).toBeGreaterThan(suggestionsFor(['unhas']).length);
    expect(Object.keys(weekHours([2, 5], { openMin: 540, closeMin: 1080 }))).toEqual(['2', '5']);
  });
});

describe('textos de data', () => {
  it('sua quarta, seu sábado', () => {
    expect([dayTitle('2026-12-23'), dayTitle('2026-12-26'), dayTitle('2026-12-27')]).toEqual(['Sua quarta', 'Seu sábado', 'Seu domingo']);
    expect([inMinutes(45), inMinutes(60), inMinutes(75)]).toEqual(['45 min', '1h', '1h15']);
  });
});
