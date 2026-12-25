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

/** Horários que se cruzam dividem a largura do dia. `of` = quantas faixas, `lane` = qual é a dele. */
export function lanes(items: { id: string; start: number; end: number }[]): Map<string, { lane: number; of: number }> {
  const out = new Map<string, { lane: number; of: number }>();
  let group: string[] = [];
  let ends: number[] = [];
  const close = () => {
    for (const id of group) out.get(id)!.of = ends.length;
    group = [];
    ends = [];
  };
  for (const it of [...items].sort((a, b) => a.start - b.start || b.end - a.end)) {
    if (group.length && it.start >= Math.max(...ends)) close();
    let lane = ends.findIndex((e) => e <= it.start);
    if (lane < 0) lane = ends.length;
    ends[lane] = it.end;
    out.set(it.id, { lane, of: 1 });
    group.push(it.id);
  }
  close();
  return out;
}
