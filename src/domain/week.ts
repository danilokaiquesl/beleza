import { addDays, weekday } from './dates';
import type { Appointment, Block, ISODate, Settings } from './types';

/** Segunda a domingo da semana em que `date` cai. */
export function weekOf(date: ISODate): ISODate[] {
  const back = (weekday(date) + 6) % 7;
  return Array.from({ length: 7 }, (_, i) => addDays(date, i - back));
}

/** Faixa de horas que a grade da semana mostra: o expediente e o que passar dele. */
export function weekSpan(days: ISODate[], hours: Settings['hours'], appts: Appointment[], blocks: Block[]): { from: number; to: number } {
  let from = Infinity;
  let to = -Infinity;
  const grow = (a: number, b: number) => {
    from = Math.min(from, a);
    to = Math.max(to, b);
  };
  for (const d of days) {
    const h = hours[weekday(d)];
    if (h) grow(h.openMin, h.closeMin);
  }
  for (const a of appts) if (days.includes(a.date)) grow(a.startMin, a.startMin + a.durationMin);
  for (const b of blocks) if (days.includes(b.date)) grow(b.startMin, b.endMin);
  if (from > to) return { from: 9 * 60, to: 18 * 60 };
  return { from: Math.floor(from / 60) * 60, to: Math.min(1440, Math.ceil(to / 60) * 60) };
}
