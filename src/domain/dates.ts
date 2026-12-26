import type { ISODate, Weekday } from './types';

export function toISODate(d: Date): ISODate {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function fromISODate(iso: ISODate): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function today(): ISODate {
  return toISODate(new Date());
}

export function addDays(iso: ISODate, days: number): ISODate {
  const d = fromISODate(iso);
  d.setDate(d.getDate() + days);
  return toISODate(d);
}

export function daysBetween(a: ISODate, b: ISODate): number {
  const ms = fromISODate(b).getTime() - fromISODate(a).getTime();
  return Math.round(ms / 86_400_000);
}

export function weekday(iso: ISODate): Weekday {
  return fromISODate(iso).getDay() as Weekday;
}

export function hhmm(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function parseHHMM(text: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(text.trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 23 || min > 59) return null;
  return h * 60 + min;
}

export function nowMin(): number {
  const d = new Date();
  return d.getHours() * 60 + d.getMinutes();
}

const WEEKDAYS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const WEEKDAYS_LONG = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const MONTHS_LONG = [
  'janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
  'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro',
];

export function shortWeekday(iso: ISODate): string {
  return WEEKDAYS[weekday(iso)];
}

/** "quarta" */
export function weekdayName(iso: ISODate): string {
  return WEEKDAYS_LONG[weekday(iso)];
}

/** "quarta, 17 de dez" */
export function longDay(iso: ISODate): string {
  const d = fromISODate(iso);
  return `${WEEKDAYS_LONG[d.getDay()]}, ${d.getDate()} de ${MONTHS[d.getMonth()]}`;
}

/** "Sua quarta", "Seu sábado" */
export function dayTitle(iso: ISODate): string {
  const wd = weekday(iso);
  return `${wd === 0 || wd === 6 ? 'Seu' : 'Sua'} ${WEEKDAYS_LONG[wd]}`;
}

/** "45 min", "1h", "1h15" */
export function inMinutes(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (!h) return `${m} min`;
  return m ? `${h}h${String(m).padStart(2, '0')}` : `${h}h`;
}

/** "17/12" */
export function dayMonth(iso: ISODate): string {
  const [, m, d] = iso.split('-');
  return `${d}/${m}`;
}

export function monthKey(iso: ISODate): string {
  return iso.slice(0, 7);
}

export function monthName(key: string): string {
  const [y, m] = key.split('-').map(Number);
  return `${MONTHS_LONG[m - 1]} de ${y}`;
}

export function addMonths(key: string, n: number): string {
  const [y, m] = key.split('-').map(Number);
  const d = new Date(y, m - 1 + n, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

/** Ano usado quando a data não tem ano (ex.: aniversário "04/11"). 1904 é bissexto. */
export const NO_YEAR = 1904;

function validISO(y: number, m: number, d: number): ISODate | undefined {
  const dt = new Date(y, m - 1, d);
  if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) return undefined;
  return toISODate(dt);
}

/**
 * Lê uma data digitada como "04/11", "4/11/90", "04/11/1990" ou "1990-11-04".
 * Sem ano: usa `yearIfMissing` (o padrão marca "sem ano"). Inválida: undefined.
 */
export function parseDateBR(text: string | undefined | null, yearIfMissing = NO_YEAR): ISODate | undefined {
  const t = (text ?? '').trim();
  if (!t) return undefined;
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(t);
  if (m) return validISO(+m[1], +m[2], +m[3]);
  m = /^(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{2}|\d{4}))?$/.exec(t);
  if (!m) return undefined;
  let y = m[3] ? +m[3] : yearIfMissing;
  if (m[3]?.length === 2) {
    const cur = new Date().getFullYear() % 100;
    y += y > cur ? 1900 : 2000;
  }
  return validISO(y, +m[2], +m[1]);
}

/** Data para mostrar num campo: "04/11" (sem ano) ou "04/11/1990". */
export function formatDateBR(iso: ISODate | undefined): string {
  if (!iso) return '';
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return iso; // texto antigo, digitado livre
  return +m[1] === NO_YEAR ? `${m[3]}/${m[2]}` : `${m[3]}/${m[2]}/${m[1]}`;
}
