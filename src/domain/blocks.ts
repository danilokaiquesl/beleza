import { hhmm } from './dates';
import { occupied } from './slots';
import type { Appointment, Block, DayHours, ISODate } from './types';

// Bloqueios da agenda: manhã, tarde ou um compromisso pessoal com início e
// fim (médico, curso, buscar o filho...). Tudo vira um intervalo ocupado que
// some do Novo horário e do link de agendamento.

const ACTIVE: Appointment['status'][] = ['agendado', 'confirmado', 'chegou'];

/** Sugestões rápidas para o nome do compromisso. */
export const BLOCK_REASONS = ['Médico', 'Curso', 'Compromisso pessoal', 'Folga'];

/** Nome que aparece na agenda. Manhã e tarde antigas viram "Manhã bloqueada". */
export function blockTitle(b: Pick<Block, 'reason'>): string {
  const r = b.reason?.trim();
  if (!r) return 'Bloqueado';
  if (r === 'manhã') return 'Manhã bloqueada';
  if (r === 'tarde') return 'Tarde bloqueada';
  return r;
}

/** Problema no intervalo digitado, ou null se dá para bloquear. */
export function blockProblem(startMin: number | null, endMin: number | null): string | null {
  if (startMin == null || endMin == null) return 'Horário inválido (use 14:00)';
  if (startMin >= endMin) return 'O fim precisa ser depois do início';
  if (endMin > 24 * 60) return 'O fim precisa ser até 24:00';
  return null;
}

/** Atendimentos ainda de pé que batem com o intervalo (com ida e volta no domicílio). */
export function blockConflicts(appointments: Appointment[], date: ISODate, startMin: number, endMin: number): Appointment[] {
  return appointments.filter((a) => {
    if (a.date !== date || !ACTIVE.includes(a.status)) return false;
    const o = occupied(a);
    return o.start < endMin && startMin < o.end;
  });
}

/** Já existe um bloqueio que cobre esse mesmo intervalo inteiro? */
export function alreadyBlocked(blocks: Block[], date: ISODate, startMin: number, endMin: number): boolean {
  return blocks.some((b) => b.date === date && b.startMin <= startMin && b.endMin >= endMin);
}

/** Atalhos de manhã e tarde a partir do expediente do dia. */
export function periodBlocks(hours: DayHours): { label: string; startMin: number; endMin: number; reason: string }[] {
  const noonA = hours.lunchStartMin ?? 12 * 60;
  const noonB = hours.lunchEndMin ?? 13 * 60;
  const out = [];
  if (hours.openMin < noonA) out.push({ label: 'Manhã', startMin: hours.openMin, endMin: noonA, reason: 'manhã' });
  if (noonB < hours.closeMin) out.push({ label: 'Tarde', startMin: noonB, endMin: hours.closeMin, reason: 'tarde' });
  return out;
}

/** "14:00–16:00" */
export function blockRange(b: Pick<Block, 'startMin' | 'endMin'>): string {
  return `${hhmm(b.startMin)}–${hhmm(b.endMin)}`;
}
