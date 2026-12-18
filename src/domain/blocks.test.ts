import { describe, expect, it } from 'vitest';

import { alreadyBlocked, blockConflicts, blockProblem, blockTitle, periodBlocks } from './blocks';
import { SEED_SETTINGS } from './seed';
import { freeSlots } from './slots';
import type { Appointment } from './types';

// 2026-12-16 é uma quarta-feira (expediente 9h-19h, almoço 12h-13h no seed)
const WED = '2026-12-16';

function appt(p: Partial<Appointment>): Appointment {
  return {
    id: 'a1',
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

describe('compromisso pessoal na agenda', () => {
  it('tira só o intervalo do compromisso dos horários livres', () => {
    const blocks = [{ id: 'b', date: WED, startMin: 15 * 60, endMin: 16 * 60 + 30, reason: 'Dentista' }];
    const s = freeSlots({ date: WED, durationMin: 60, place: 'salao', travelMin: 0, settings: SEED_SETTINGS, appointments: [], blocks });
    expect(s).toContain(14 * 60); // 14h–15h cabe antes
    expect(s).not.toContain(14 * 60 + 30);
    expect(s).not.toContain(16 * 60);
    expect(s).toContain(16 * 60 + 30); // logo depois volta a abrir
    expect(s).toContain(10 * 60); // manhã continua livre
  });

  it('valida início e fim', () => {
    expect(blockProblem(null, 600)).toMatch(/inválido/);
    expect(blockProblem(600, 600)).toMatch(/depois/);
    expect(blockProblem(14 * 60, 15 * 60)).toBeNull();
  });

  it('avisa quando bate com atendimento, contando ida e volta', () => {
    const list = [
      appt({ id: 'x', startMin: 14 * 60 }),
      appt({ id: 'y', startMin: 17 * 60, place: 'domicilio', travelMin: 30 }),
      appt({ id: 'z', startMin: 15 * 60, status: 'desmarcado' }),
    ];
    expect(blockConflicts(list, WED, 15 * 60, 16 * 60 + 45).map((a) => a.id)).toEqual(['y']);
    expect(blockConflicts(list, WED, 13 * 60, 14 * 60)).toEqual([]);
  });

  it('não duplica bloqueio igual', () => {
    const b = [{ id: 'b', date: WED, startMin: 9 * 60, endMin: 12 * 60 }];
    expect(alreadyBlocked(b, WED, 10 * 60, 11 * 60)).toBe(true);
    expect(alreadyBlocked(b, WED, 11 * 60, 13 * 60)).toBe(false);
  });

  it('nomes e atalhos de período', () => {
    expect(blockTitle({ reason: 'manhã' })).toBe('Manhã bloqueada');
    expect(blockTitle({})).toBe('Bloqueado');
    expect(blockTitle({ reason: 'Curso' })).toBe('Curso');
    const p = periodBlocks({ openMin: 9 * 60, closeMin: 19 * 60, lunchStartMin: 12 * 60, lunchEndMin: 13 * 60 });
    expect(p.map((x) => [x.startMin, x.endMin])).toEqual([[540, 720], [780, 1140]]);
  });
});
