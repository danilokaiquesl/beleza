import { describe, expect, it } from 'vitest';

import { SEED_SERVICES, SEED_SETTINGS } from './seed';
import {
  dayName,
  defaultSubtitle,
  mostBookedService,
  priceLines,
  seasonalTheme,
  shortestService,
  slotKey,
  storyHour,
  storyPrice,
  weekSlots,
  withoutHidden,
} from './stories';
import type { Appointment } from './types';

// 2026-12-16 é quarta (9h-19h, almoço 12h-13h no seed); domingo e segunda fechados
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
    servicesCents: 0,
    travelFeeCents: 0,
    discountCents: 0,
    depositCents: 0,
    depositStatus: 'sem_sinal',
    status: 'agendado',
    createdAt: WED,
    ...p,
  };
}

describe('textos do story', () => {
  it('escreve hora e preço como ela escreve', () => {
    expect(storyHour(13 * 60)).toBe('13h');
    expect(storyHour(8 * 60)).toBe('08h');
    expect(storyHour(13 * 60 + 30)).toBe('13h30');
    expect(storyPrice(3500)).toBe('R$ 35');
    expect(storyPrice(1250)).toBe('R$ 12,50');
    expect(storyPrice(150000)).toBe('R$ 1.500');
    expect(dayName('2026-12-19')).toBe('Sábado');
  });
});

describe('horários da semana', () => {
  const base = { days: 7, durationMin: 30, settings: SEED_SETTINGS, appointments: [] as Appointment[] };

  it('pula dias fechados e mostra só horas cheias', () => {
    const week = weekSlots({ ...base, from: WED, hourly: true });
    // qua, qui, sex, sáb, (dom, seg fechados), ter
    expect(week.map((d) => d.date)).toEqual(['2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19', '2026-12-22']);
    // 9h às 18h, sem 12h (almoço)
    expect(week[0].slots.map(storyHour)).toEqual(['09h', '10h', '11h', '13h', '14h', '15h', '16h', '17h', '18h']);
  });

  it('tira horários ocupados e os que já passaram hoje', () => {
    const week = weekSlots({
      ...base,
      from: WED,
      hourly: true,
      appointments: [appt({ startMin: 14 * 60, durationMin: 90 })],
      blocks: [{ id: 'b', date: WED, startMin: 17 * 60, endMin: 19 * 60 }],
      today: WED,
      nowMin: 10 * 60 + 5,
    });
    expect(week[0].slots.map(storyHour)).toEqual(['11h', '13h', '16h']);
  });

  it('meia em meia hora quando não é só hora cheia', () => {
    const week = weekSlots({ ...base, from: WED, days: 1, hourly: false });
    expect(week[0].slots.map(storyHour).slice(0, 3)).toEqual(['09h', '09h30', '10h']);
  });

  it('desmarcar um horário na tela tira do post', () => {
    const week = weekSlots({ ...base, from: WED, days: 1, hourly: true });
    const hidden = new Set(week[0].slots.map((m) => slotKey(WED, m)));
    expect(withoutHidden(week, hidden)).toEqual([]);
  });
});

describe('tabela de preços', () => {
  it('promoção mostra o preço antigo riscado', () => {
    const design = SEED_SERVICES.filter((s) => s.id === 'sv-design');
    expect(priceLines(design)).toEqual([{ name: 'Design de sobrancelha', price: 'R$ 35' }]);
    expect(priceLines(design, 10)).toEqual([{ name: 'Design de sobrancelha', price: 'R$ 31', was: 'R$ 35' }]);
  });

  it('serviço mais curto e tema da época', () => {
    expect(shortestService(SEED_SERVICES)?.name).toBe('Buço (cera fria)');
    expect(seasonalTheme('2026-12-18')).toBe('natal');
    expect(seasonalTheme('2027-05-05')).toBe('maes');
    expect(seasonalTheme('2027-07-01')).toBe('classico');
    expect(defaultSubtitle(SEED_SERVICES)).toBe('Maquiagem e Sobrancelhas');
    expect(mostBookedService(SEED_SERVICES, [appt({ serviceIds: ['sv-henna'] })])?.id).toBe('sv-henna');
  });
});
