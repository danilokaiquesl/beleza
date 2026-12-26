import { describe, expect, it } from 'vitest';

import { askDepositMessage, openDeposits, waitingText } from './deposits';
import type { Appointment } from './types';

const appt = (p: Partial<Appointment>): Appointment => ({
  id: 'a', clientId: 'c', serviceIds: [], date: '2026-12-28', startMin: 600, durationMin: 30, place: 'salao', travelMin: 0,
  servicesCents: 0, travelFeeCents: 0, discountCents: 0, depositCents: 1350, depositStatus: 'aguardando', status: 'agendado', createdAt: '2026-12-24', ...p,
});
const SAT = '2026-12-26';

describe('sinais em aberto', () => {
  it('quem avisou que pagou vem primeiro, depois pela data', () => {
    const list = [appt({ id: 'depois', date: '2026-12-30' }), appt({ id: 'antes' }), appt({ id: 'avisou', date: '2026-12-31', depositClaimedAt: '2026-12-26T12:00:00Z' })];
    expect(openDeposits(list, SAT, 600).map((a) => a.id)).toEqual(['avisou', 'antes', 'depois']);
  });

  it('não conta pago, desmarcado nem horário que já passou', () => {
    const list = [appt({ depositStatus: 'pago' }), appt({ status: 'desmarcado' }), appt({ date: '2026-12-25' }), appt({ date: SAT, startMin: 540 }), appt({ depositCents: 0 })];
    expect(openDeposits(list, SAT, 600)).toEqual([]);
  });

  it('conta os dias desde que o horário foi marcado', () => {
    expect(waitingText(appt({}), SAT)).toBe('Sem sinal há 2 dias');
    expect(waitingText(appt({ createdAt: '2026-12-25T15:00:00+00:00' }), SAT)).toBe('Sem sinal há 1 dia');
    expect(waitingText(appt({ createdAt: SAT }), SAT)).toBe('Marcado hoje, sem sinal');
  });

  it('a cobrança tira a linha do Pix se ela não tem chave', () => {
    expect(askDepositMessage(appt({}), { name: 'Renata Dias' }, { pixKey: '119' }, 'x.dev/1')).toBe(
      'Oi, Renata! Para garantir seu horário de segunda, 28 de dez, às 10:00, falta o sinal de R$ 13,50.\n\nChave Pix: 119\n\nDepois de pagar, me avise por aqui: x.dev/1',
    );
    expect(askDepositMessage(appt({}), { name: 'Renata' }, {})).not.toContain('Chave');
  });
});
