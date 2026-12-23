import { weekday } from './dates';
import type { Appointment, Block, ISODate, Settings } from './types';

interface Interval {
  start: number;
  end: number;
}

const BUSY: Appointment['status'][] = ['agendado', 'confirmado', 'chegou', 'concluido'];

/** Intervalo que um atendimento ocupa na agenda, contando ida e volta no domicílio. */
export function occupied(a: Pick<Appointment, 'startMin' | 'durationMin' | 'travelMin' | 'place'>): Interval {
  const travel = a.place === 'domicilio' ? a.travelMin : 0;
  return { start: a.startMin - travel, end: a.startMin + a.durationMin + travel };
}

function overlaps(a: Interval, b: Interval): boolean {
  return a.start < b.end && b.start < a.end;
}

export interface SlotQuery {
  date: ISODate;
  durationMin: number;
  place: 'salao' | 'domicilio';
  travelMin: number;
  settings: Pick<Settings, 'hours' | 'slotStepMin' | 'overtimeMin'>;
  appointments: Appointment[];
  blocks?: Block[];
  /** ignora este atendimento (ao reagendar) */
  ignoreId?: string;
  /** não oferece horários antes disto (ex.: agora, quando a data é hoje) */
  notBeforeMin?: number;
}

/**
 * Horários de início em que o(s) serviço(s) cabem livres na agenda: dentro do
 * expediente, fora do almoço, sem bater em outro atendimento (com o
 * deslocamento dos dois lados) nem em bloqueios. Com tolerância, o último pode
 * terminar um pouco depois de fechar, mas sempre começa antes.
 */
export function freeSlots(q: SlotQuery): number[] {
  const hours = q.settings.hours[weekday(q.date)];
  if (!hours) return [];
  const travel = q.place === 'domicilio' ? q.travelMin : 0;

  const taken: Interval[] = q.appointments
    .filter((a) => a.date === q.date && a.id !== q.ignoreId && BUSY.includes(a.status))
    .map(occupied);
  if (hours.lunchStartMin != null && hours.lunchEndMin != null) {
    taken.push({ start: hours.lunchStartMin, end: hours.lunchEndMin });
  }
  for (const b of q.blocks ?? []) {
    if (b.date === q.date) taken.push({ start: b.startMin, end: b.endMin });
  }

  const out: number[] = [];
  const step = Math.max(5, q.settings.slotStepMin);
  const lastEnd = hours.closeMin + (q.settings.overtimeMin ?? 0);
  for (let start = hours.openMin; start < hours.closeMin && start + q.durationMin <= lastEnd; start += step) {
    if (q.notBeforeMin != null && start < q.notBeforeMin) continue;
    // o deslocamento pode ficar fora do expediente (ela sai de casa antes),
    // mas não pode bater em outro compromisso
    const need = { start: start - travel, end: start + q.durationMin + travel };
    if (!taken.some((t) => overlaps(need, t))) out.push(start);
  }
  return out;
}
