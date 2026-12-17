import { hhmm } from './dates';
import type { DayHours, Settings, Weekday } from './types';

// Horário de atendimento por dia da semana, com pausa de almoço por dia.

/** Ordem da tela: segunda primeiro, domingo no fim. */
export const WEEK_ORDER: Weekday[] = [1, 2, 3, 4, 5, 6, 0];
export const DAY_NAMES = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];

/** Problema no horário de um dia, ou null se está tudo certo. */
export function dayProblem(h: DayHours): string | null {
  if (h.openMin >= h.closeMin) return 'abre depois de fechar';
  const ls = h.lunchStartMin;
  const le = h.lunchEndMin;
  if ((ls == null) !== (le == null)) return 'almoço sem início ou fim';
  if (ls != null && le != null) {
    if (ls >= le) return 'almoço termina antes de começar';
    if (ls < h.openMin || le > h.closeMin) return 'almoço fora do expediente';
  }
  return null;
}

/** Todos os problemas da semana, com o nome do dia. */
export function weekProblems(hours: Settings['hours']): string[] {
  const out: string[] = [];
  for (const wd of WEEK_ORDER) {
    const h = hours[wd];
    const p = h && dayProblem(h);
    if (p) out.push(`${DAY_NAMES[wd]}: ${p}`);
  }
  return out;
}

/** "09:00–19:00 · almoço 12:00–13:00" ou "Fechado" */
export function describeDay(h?: DayHours): string {
  if (!h) return 'Fechado';
  const lunch = h.lunchStartMin != null && h.lunchEndMin != null ? ` · almoço ${hhmm(h.lunchStartMin)}–${hhmm(h.lunchEndMin)}` : '';
  return `${hhmm(h.openMin)}–${hhmm(h.closeMin)}${lunch}`;
}

/** Lê "9", "930", "9:30", "09:30", "9h", "9h30". Devolve minutos ou null. */
export function parseTime(text: string): number | null {
  const t = text.trim().toLowerCase().replace('h', ':').replace(/:$/, '');
  let h: number;
  let m = 0;
  const colon = /^(\d{1,2}):(\d{1,2})$/.exec(t);
  if (colon) {
    h = Number(colon[1]);
    m = Number(colon[2]);
  } else if (/^\d{1,2}$/.test(t)) {
    h = Number(t);
  } else if (/^\d{3,4}$/.test(t)) {
    h = Number(t.slice(0, -2));
    m = Number(t.slice(-2));
  } else return null;
  if (h > 24 || m > 59 || (h === 24 && m > 0)) return null;
  return h * 60 + m;
}
