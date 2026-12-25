import { describe, expect, it } from 'vitest';

import { winBackMessage } from './clients';
import {
  codeTaken,
  couponDiscount,
  couponMessage,
  couponMonth,
  couponProblem,
  couponResult,
  couponRules,
  couponState,
  isValidCouponCode,
  normalizeCoupon,
  winBackCoupon,
} from './coupons';
import type { Appointment, Client, Coupon, CouponUse } from './types';

const DAY = '2026-12-25';
const coupon = (p: Partial<Coupon> = {}): Coupon => ({
  id: 'k1', code: 'VOLTA10', kind: 'percentual', percent: 10, oncePerClient: true, firstVisit: false, winBack: false, active: true, createdAt: '2026-12-01', ...p,
});
const appt = (p: Partial<Appointment> = {}): Appointment => ({
  id: 'a1', clientId: 'c1', serviceIds: [], date: '2026-12-20', startMin: 600, durationMin: 30, place: 'salao', travelMin: 0,
  servicesCents: 10000, travelFeeCents: 2000, discountCents: 1000, depositCents: 0, depositStatus: 'sem_sinal', status: 'concluido', createdAt: '2026-12-01', ...p,
});
const use = (p: Partial<CouponUse> = {}): CouponUse => ({ id: 'u1', couponId: 'k1', appointmentId: 'a1', date: '2026-12-01', amountCents: 1000, ...p });

describe('código', () => {
  it('ignora acento, espaço, hífen e minúscula', () => {
    expect(normalizeCoupon(' volta-10 ')).toBe('VOLTA10');
    expect(normalizeCoupon('Promoção')).toBe('PROMOCAO');
    expect(isValidCouponCode('AB')).toBe(false);
    expect(isValidCouponCode('MIH')).toBe(true);
  });
  it('só conflita com outro cupom que está valendo', () => {
    expect(codeTaken('VOLTA10', [coupon()])).toBe(true);
    expect(codeTaken('VOLTA10', [coupon()], 'k1')).toBe(false);
    expect(codeTaken('VOLTA10', [coupon({ active: false })])).toBe(false);
  });
});

describe('desconto', () => {
  it('porcentagem e valor, sem passar dos serviços', () => {
    expect(couponDiscount(coupon(), 4555)).toBe(456);
    expect(couponDiscount(coupon({ kind: 'valor', amountCents: 1500 }), 4500)).toBe(1500);
    expect(couponDiscount(coupon({ kind: 'valor', amountCents: 9000 }), 4500)).toBe(4500);
  });
});

describe('situação e regras', () => {
  it('pausado, vencido, no último dia e no limite', () => {
    expect(couponState(coupon({ active: false }), [], [], DAY)).toBe('pausado');
    expect(couponState(coupon({ expiresAt: '2026-12-24' }), [], [], DAY)).toBe('vencido');
    expect(couponState(coupon({ expiresAt: DAY }), [], [], DAY)).toBe('ativo');
    expect(couponState(coupon({ maxUses: 1 }), [use()], [appt()], DAY)).toBe('esgotado');
  });
  it('desmarcado e falta devolvem o uso', () => {
    for (const status of ['desmarcado', 'faltou'] as const) {
      expect(couponState(coupon({ maxUses: 1 }), [use()], [appt({ status })], DAY)).toBe('ativo');
      expect(couponProblem(coupon(), 'c1', [use()], [appt({ status })], DAY)).toBeNull();
    }
  });
  it('uma vez por cliente e só na primeira visita', () => {
    expect(couponProblem(coupon(), 'c1', [use()], [appt()], DAY)).toMatch(/já usou/);
    expect(couponProblem(coupon(), 'c2', [use()], [appt()], DAY)).toBeNull();
    const first = coupon({ firstVisit: true });
    expect(couponProblem(first, 'c1', [], [appt()], DAY)).toMatch(/primeira visita/);
    // o próprio horário em que ela vai usar não conta como visita
    expect(couponProblem(first, 'c1', [], [appt()], DAY, 'a1')).toBeNull();
  });
  it('condições em texto', () => {
    expect(couponRules(coupon({ expiresAt: '2027-01-31' }))).toBe('Uma vez por cliente, até 31/01/2027');
    expect(couponRules(coupon({ oncePerClient: false }))).toBe('Sem validade');
  });
});

describe('resultado', () => {
  it('soma só os concluídos', () => {
    const appts = [appt(), appt({ id: 'a2', clientId: 'c2', status: 'agendado', date: '2026-12-30' }), appt({ id: 'a3', status: 'desmarcado' })];
    const uses = [use(), use({ id: 'u2', appointmentId: 'a2' }), use({ id: 'u3', appointmentId: 'a3' })];
    expect(couponResult('k1', uses, appts)).toEqual({ uses: 2, done: 1, discountCents: 1000, broughtCents: 11000 });
    expect(couponMonth('2026-12', [coupon()], uses, appts)).toEqual({ done: 1, discountCents: 1000 });
    expect(couponMonth('2026-11', [coupon()], uses, appts)).toEqual({ done: 0, discountCents: 0 });
  });
});

describe('mensagens', () => {
  const ana: Client = { id: 'c1', name: 'Ana Lima', phone: '1', createdAt: '2026-01-01', active: true };
  it('reconquista leva o cupom só para quem ainda pode usar', () => {
    const k = coupon({ winBack: true });
    expect(winBackCoupon('c1', [k], [], [], DAY)).toBe(k);
    expect(winBackCoupon('c1', [k], [use()], [appt()], DAY)).toBeUndefined();
    expect(winBackCoupon('c1', [coupon()], [], [], DAY)).toBeUndefined();
    expect(winBackMessage(ana, 'MIH', { code: 'VOLTA10', label: '10% de desconto' })).toContain('cupom VOLTA10, com 10% de desconto');
    expect(winBackMessage(ana, 'MIH')).not.toContain('cupom');
  });
  it('divulgação com e sem o link', () => {
    expect(couponMessage(coupon(), 'MIH', 'https://x/agendar/mih?cupom=VOLTA10')).toContain('https://x/agendar/mih?cupom=VOLTA10');
    expect(couponMessage(coupon(), 'MIH')).toContain('uma vez por cliente');
  });
});
