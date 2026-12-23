import { describe, expect, it } from 'vitest';

import { clientMessage, isPast, readFutureDay, readStart, slotWarnings, talkMessage, type SpecialRequest } from './special';
import { SEED_SERVICES, SEED_SETTINGS } from './seed';
import type { Appointment } from './types';

describe('dia e hora sugeridos', () => {
  it('sem ano, usa o próximo que ainda vem', () => {
    expect(readFutureDay('24/12', '2026-12-23')).toBe('2026-12-24');
    expect(readFutureDay('02/01', '2026-12-23')).toBe('2027-01-02');
    expect(readFutureDay('23/12', '2026-12-23')).toBe('2026-12-23');
  });
  it('ano com dois dígitos é deste século', () => {
    expect(readFutureDay('02/01/27', '2026-12-23')).toBe('2027-01-02');
  });
  it('recusa o que não é data nem hora', () => {
    expect(readFutureDay('31/02', '2026-12-23')).toBeUndefined();
    expect(readFutureDay('', '2026-12-23')).toBeUndefined();
    expect(readStart('24')).toBeNull();
    expect(readStart('5h30')).toBe(330);
  });
  it('sabe o que já passou', () => {
    expect(isPast('2026-12-23', 600, '2026-12-23', 600)).toBe(true);
    expect(isPast('2026-12-23', 601, '2026-12-23', 600)).toBe(false);
    expect(isPast('2026-12-22', 900, '2026-12-23', 600)).toBe(true);
  });
});

describe('avisos do horário na agenda', () => {
  const appt = {
    id: 'a', clientId: 'c', serviceIds: [], date: '2026-12-23', startMin: 600, durationMin: 60, place: 'salao',
    travelMin: 0, status: 'confirmado',
  } as unknown as Appointment;
  const base = {
    durationMin: 60, place: 'salao' as const, travelMin: 0, settings: SEED_SETTINGS, appointments: [appt], blocks: [], name: () => 'Ana',
  };
  // 23/12/2026 é quarta (9h às 19h, almoço 12h às 13h); 27/12 é domingo, fechado
  it('livre no expediente não avisa nada', () => {
    expect(slotWarnings({ ...base, date: '2026-12-23', startMin: 11 * 60 })).toEqual([]);
  });
  it('antes de abrir, depois de fechar e dia fechado', () => {
    expect(slotWarnings({ ...base, date: '2026-12-23', startMin: 6 * 60 })).toEqual(['Fora do seu expediente, que é das 09:00 às 19:00.']);
    expect(slotWarnings({ ...base, date: '2026-12-23', startMin: 18 * 60 + 30 })).toHaveLength(1);
    expect(slotWarnings({ ...base, date: '2026-12-27', startMin: 600 })).toEqual(['Dia fechado na sua agenda (domingo).']);
  });
  it('almoço, outra cliente (com deslocamento) e bloqueio', () => {
    expect(slotWarnings({ ...base, date: '2026-12-23', startMin: 11 * 60 + 30 })[0]).toContain('almoço');
    expect(slotWarnings({ ...base, date: '2026-12-23', startMin: 630 })).toEqual(['Bate com Ana, às 10:00.']);
    expect(slotWarnings({ ...base, date: '2026-12-23', startMin: 13 * 60, place: 'domicilio', travelMin: 30 })[0]).toContain('almoço');
    const blocks = [{ id: 'b', date: '2026-12-23', startMin: 900, endMin: 960, reason: 'Médico' }];
    expect(slotWarnings({ ...base, blocks, date: '2026-12-23', startMin: 930 })).toEqual(['Você bloqueou das 15:00 às 16:00 (Médico).']);
    expect(slotWarnings({ ...base, appointments: [{ ...appt, status: 'desmarcado' }], date: '2026-12-23', startMin: 630 })).toEqual([]);
  });
});

it('mensagens prontas do WhatsApp', () => {
  const r = { client_name: 'Ana Souza', service_ids: [SEED_SERVICES[0].id], date: '2027-01-02', start_min: 330 } as SpecialRequest;
  expect(talkMessage(r, SEED_SERVICES, SEED_SETTINGS)).toBe(
    'Oi, Ana! Aqui é Milena, do MIHMAKEUPS. Recebi seu pedido de Design de sobrancelha para sábado, 2 de jan, às 05:30. Vamos combinar?',
  );
  expect(clientMessage('Milena Evelyn', 'Glam', r)).toContain('Oi, Milena!');
});
