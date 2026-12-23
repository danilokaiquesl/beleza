import { describe, expect, it } from 'vitest';

import { publicSlots, type SlotSource } from './publicBooking';
import { SEED_SETTINGS } from './seed';
import { freeSlots } from './slots';
import { slotWarnings } from './special';

// 23/12/2026 é quarta: das 9h às 19h, almoço das 12h às 13h
const date = '2026-12-23';
const q = (overtimeMin: number | undefined, durationMin = 45, blocks = [] as { id: string; date: string; startMin: number; endMin: number }[]) =>
  freeSlots({ date, durationMin, place: 'salao', travelMin: 0, settings: { ...SEED_SETTINGS, overtimeMin }, appointments: [], blocks });
const HALF_PAST_SIX = 18 * 60 + 30;

describe('tolerância no fechamento', () => {
  it('45 min cabem faltando 30 para fechar só com 15 de tolerância', () => {
    expect(q(undefined)).not.toContain(HALF_PAST_SIX);
    expect(q(14)).not.toContain(HALF_PAST_SIX);
    expect(q(15).at(-1)).toBe(HALF_PAST_SIX);
  });
  it('nunca começa depois de fechar', () => {
    expect(q(120, 30).at(-1)).toBe(HALF_PAST_SIX);
  });
  it('não invade almoço nem bloqueio', () => {
    expect(q(60)).not.toContain(11 * 60 + 30);
    expect(q(60, 45, [{ id: 'b', date, startMin: 19 * 60, endMin: 20 * 60 }])).not.toContain(HALF_PAST_SIX);
  });
  it('o link faz a mesma conta', () => {
    const page: SlotSource = {
      earliest_date: date, earliest_min: 0, last_date: date, slot_step_min: 30, busy: [],
      hours: [{ weekday: 3, open_min: 540, close_min: 1140, lunch_start_min: 720, lunch_end_min: 780 }],
    };
    expect(publicSlots({ ...page, overtime_min: 15 }, date, 45, 0)).toEqual(q(15));
    expect(publicSlots(page, date, 45, 0)).toEqual(q(0));
  });
  it('dentro da tolerância não avisa que é fora do expediente', () => {
    const w = { date, startMin: HALF_PAST_SIX, durationMin: 45, place: 'salao' as const, travelMin: 0, appointments: [], blocks: [], name: () => '' };
    expect(slotWarnings({ ...w, settings: { ...SEED_SETTINGS, overtimeMin: 15 } })).toEqual([]);
    expect(slotWarnings({ ...w, settings: SEED_SETTINGS })).toHaveLength(1);
  });
});
