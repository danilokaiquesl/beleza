import { describe, expect, it } from 'vitest';

import { dayProblem, describeDay, parseTime, weekProblems } from './hours';
import { SEED_SERVICES, SEED_STOCK } from './seed';
import { addQty, fmtDelta, isLow, materialCost, materialsFor, parseQty, stockValue, unitCost } from './stock';

describe('horário por dia', () => {
  it('lê horas do jeito que ela digita', () => {
    expect(parseTime('9')).toBe(540);
    expect(parseTime('930')).toBe(570);
    expect(parseTime('09:30')).toBe(570);
    expect(parseTime('9h30')).toBe(570);
    expect(parseTime('12h')).toBe(720);
    expect(parseTime('25:00')).toBeNull();
    expect(parseTime('abc')).toBeNull();
  });

  it('acha horário que não fecha', () => {
    expect(dayProblem({ openMin: 540, closeMin: 1140, lunchStartMin: 720, lunchEndMin: 780 })).toBeNull();
    expect(dayProblem({ openMin: 600, closeMin: 540 })).toMatch(/abre depois/);
    expect(dayProblem({ openMin: 540, closeMin: 1140, lunchStartMin: 780, lunchEndMin: 720 })).toMatch(/almoço termina/);
    expect(dayProblem({ openMin: 780, closeMin: 1140, lunchStartMin: 720, lunchEndMin: 780 })).toMatch(/fora do expediente/);
    expect(weekProblems({ 3: { openMin: 600, closeMin: 540 } })).toEqual(['Quarta: abre depois de fechar']);
  });

  it('descreve o dia', () => {
    expect(describeDay(undefined)).toBe('Fechado');
    expect(describeDay({ openMin: 540, closeMin: 1140, lunchStartMin: 930, lunchEndMin: 960 })).toBe('09:00–19:00 · almoço 15:30–16:00');
  });
});

describe('estoque', () => {
  const henna = SEED_STOCK[0]; // 2 g por R$ 45
  const henaSvc = SEED_SERVICES.find((s) => s.id === 'sv-henna')!;

  it('custo por unidade e por serviço', () => {
    expect(unitCost(henna)).toBe(2250);
    expect(materialCost(SEED_SERVICES, [henaSvc.id], SEED_STOCK)).toBe(225);
  });

  it('soma o material de vários serviços', () => {
    const m = materialsFor(SEED_SERVICES, ['sv-henna', 'sv-henna', 'sv-buco']);
    expect(m.get('st-henna')).toBe(0.2);
    expect(m.get('st-cera')).toBe(1);
  });

  it('não fica negativo e avisa quando está acabando', () => {
    expect(addQty(henna, -5).qty).toBe(0);
    expect(addQty(henna, -0.1).qty).toBe(1.9);
    expect(isLow({ ...henna, qty: 0.5 })).toBe(true);
    expect(isLow(henna)).toBe(false);
  });

  it('valor em estoque e textos', () => {
    expect(stockValue([henna])).toBe(4500);
    expect(fmtDelta({ qty: -1.5 }, 'ml')).toBe('−1,5 ml');
    expect(fmtDelta({ qty: 20 }, 'doses')).toBe('+20 doses');
    expect(parseQty('0,5')).toBe(0.5);
    expect(parseQty('-1')).toBeNull();
  });
});
