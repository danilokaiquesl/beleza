import { describe, expect, it } from 'vitest';

import { isReminded, isRequest, nextReminders, reminderDay, reminderKind } from './reminders';
import type { Appointment } from './types';

const appt = (p: Partial<Appointment>): Appointment => ({
  id: 'a', clientId: 'c', serviceIds: [], date: '2026-12-28', startMin: 600, durationMin: 30, place: 'salao', travelMin: 0,
  servicesCents: 0, travelFeeCents: 0, discountCents: 0, depositCents: 0, depositStatus: 'sem_sinal', status: 'agendado', createdAt: '2026-12-20', ...p,
});
const SAT = '2026-12-26';

describe('lembretes do próximo dia com cliente', () => {
  it('pula os dias vazios e ordena pela hora', () => {
    const r = nextReminders(
      [
        appt({ id: 'hoje', date: SAT }),
        appt({ id: 'tarde', startMin: 840 }),
        appt({ id: 'manha', status: 'confirmado' }),
        appt({ id: 'depois', date: '2026-12-29' }),
      ],
      SAT,
    );
    expect(r?.date).toBe('2026-12-28');
    expect(r?.items.map((a) => a.id)).toEqual(['manha', 'tarde']);
  });

  it('não conta desmarcado nem pedido do link ainda sem resposta', () => {
    expect(nextReminders([appt({ status: 'desmarcado' }), appt({ source: 'link' })], SAT)).toBeNull();
    expect(nextReminders([appt({ source: 'link', status: 'confirmado' })], SAT)?.items).toHaveLength(1);
  });

  it('a marca só vale para o dia e a hora em que ela lembrou', () => {
    const a = appt({ remindedFor: { date: '2026-12-28', startMin: 600 } });
    expect(isReminded(a)).toBe(true);
    expect(isReminded({ ...a, startMin: 660 })).toBe(false);
    expect(isReminded(appt({}))).toBe(false);
  });

  it('quem já confirmou recebe o lembrete; quem não, a pergunta', () => {
    expect(reminderKind(appt({ status: 'confirmado' }))).toBe('reminder');
    expect(reminderKind(appt({}))).toBe('confirm');
  });

  it('diz o dia do jeito que ela fala', () => {
    expect(reminderDay('2026-12-27', SAT)).toBe('amanhã');
    expect(reminderDay('2026-12-28', SAT)).toBe('segunda');
    expect(reminderDay('2027-01-04', SAT)).toBe('segunda, 4 de jan');
  });

  it('pedido do link espera resposta até ela aceitar', () => {
    expect(isRequest(appt({ source: 'link' }))).toBe(true);
    expect(isRequest(appt({ source: 'link', status: 'confirmado' }))).toBe(false);
    expect(isRequest(appt({}))).toBe(false);
  });
});
