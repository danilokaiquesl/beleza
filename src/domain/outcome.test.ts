import { describe, expect, it } from 'vitest';

import { dueNow, isRescheduled, LOST_DAY, needsOutcome, pastProblem, receivedFor, rescheduleNote } from './outcome';
import type { Appointment, Transaction } from './types';

const DAY = '2026-12-22';
const appt = (p: Partial<Appointment> = {}): Appointment => ({
  id: 'a1', clientId: 'c1', serviceIds: [], date: DAY, startMin: 600, durationMin: 60, place: 'salao', travelMin: 0,
  servicesCents: 10000, travelFeeCents: 0, discountCents: 0, depositCents: 0, depositStatus: 'sem_sinal',
  status: 'agendado', createdAt: DAY, ...p,
});
const tx = (p: Partial<Transaction> = {}): Transaction => ({
  id: 't', date: DAY, kind: 'entrada', category: LOST_DAY, description: '', amountCents: 3500, appointmentId: 'a1', ...p,
});

describe('como foi?', () => {
  it('pergunta só depois que o horário marcado acabou', () => {
    expect(needsOutcome(appt(), DAY, 659)).toBe(false);
    expect(needsOutcome(appt(), DAY, 660)).toBe(true);
    expect(needsOutcome(appt({ date: '2026-12-21' }), DAY, 0)).toBe(true);
    expect(needsOutcome(appt({ date: '2026-12-23' }), DAY, 1400)).toBe(false);
  });

  it('não pergunta de quem já foi resolvido nem de quem está em atendimento hoje', () => {
    expect(needsOutcome(appt({ status: 'concluido' }), DAY, 1000)).toBe(false);
    expect(needsOutcome(appt({ status: 'faltou' }), DAY, 1000)).toBe(false);
    expect(needsOutcome(appt({ status: 'chegou' }), DAY, 1000)).toBe(false);
    expect(needsOutcome(appt({ status: 'chegou', date: '2026-12-21' }), DAY, 0)).toBe(true);
  });
});

describe('horário de algo que já aconteceu', () => {
  const at = (p: object) => pastProblem({ date: DAY, arrivedAtMin: 600, finishedAtMin: 660, today: DAY, now: 700, ...p });
  it('aceita o que já passou', () => {
    expect(at({})).toBeNull();
    expect(at({ date: '2026-12-20', now: 0 })).toBeNull();
  });
  it('recusa futuro, término antes da chegada e campo inválido', () => {
    expect(at({ date: '2026-12-23' })).toMatch(/futuro/);
    expect(at({ finishedAtMin: 710 })).toMatch(/ainda não chegou/);
    expect(at({ finishedAtMin: 600 })).toMatch(/depois/);
    expect(at({ arrivedAtMin: null })).toMatch(/hora/i);
    expect(at({ date: undefined })).toMatch(/dia/i);
  });
});

describe('quanto falta receber', () => {
  it('desconta sinal pago, sinal retido e o que já pagou pelo dia', () => {
    expect(dueNow(appt({ depositCents: 3000, depositStatus: 'pago' }), [])).toBe(7000);
    expect(dueNow(appt({ depositCents: 3000, depositStatus: 'retido' }), [])).toBe(7000);
    expect(dueNow(appt({ depositCents: 3000, depositStatus: 'devolvido' }), [])).toBe(10000);
    expect(dueNow(appt(), [tx()])).toBe(6500);
    expect(dueNow(appt(), [tx({ appointmentId: 'outro' })])).toBe(10000);
  });
  it('soma o que entrou e saiu de um atendimento', () => {
    expect(receivedFor('a1', [tx(), tx({ category: 'sinal', amountCents: 1000 }), tx({ kind: 'saida', amountCents: 1000 }), tx({ appointmentId: 'x' })])).toBe(3500);
  });
});

describe('remarcado', () => {
  it('é um desmarcado com a anotação do novo horário', () => {
    const notes = rescheduleNote('unha quebrada', { date: '2026-12-29', startMin: 870 });
    expect(notes).toBe('Remarcou para 29/12 às 14:30\nunha quebrada');
    expect(isRescheduled(appt({ status: 'desmarcado', notes }))).toBe(true);
    expect(isRescheduled(appt({ status: 'desmarcado', notes: rescheduleNote(undefined) }))).toBe(true);
    expect(isRescheduled(appt({ status: 'desmarcado', notes: 'viajou' }))).toBe(false);
    expect(isRescheduled(appt({ status: 'agendado', notes }))).toBe(false);
  });
});
