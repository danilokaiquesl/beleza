import { daysBetween } from './dates';
import { totalCents } from './booking';
import type { Appointment, Cents, ISODate } from './types';

export interface ClientStats {
  visits: number;
  ltvCents: Cents; // quanto a cliente já gastou (atendimentos concluídos)
  ticketCents: Cents;
  firstVisit?: ISODate;
  lastVisit?: ISODate;
  avgIntervalDays?: number; // intervalo médio entre visitas
  noShows: number;
  next?: Appointment;
}

export function clientStats(clientId: string, appts: Appointment[], todayISO: ISODate): ClientStats {
  const mine = appts.filter((a) => a.clientId === clientId);
  const done = mine
    .filter((a) => a.status === 'concluido')
    .sort((a, b) => (a.date + a.startMin).localeCompare(b.date + b.startMin));
  const ltv = done.reduce((s, a) => s + totalCents(a), 0);
  let avg: number | undefined;
  if (done.length >= 2) {
    avg = daysBetween(done[0].date, done[done.length - 1].date) / (done.length - 1);
  }
  const next = mine
    .filter((a) => (a.status === 'agendado' || a.status === 'confirmado') && a.date >= todayISO)
    .sort((a, b) => a.date.localeCompare(b.date) || a.startMin - b.startMin)[0];
  return {
    visits: done.length,
    ltvCents: ltv,
    ticketCents: done.length ? Math.round(ltv / done.length) : 0,
    firstVisit: done[0]?.date,
    lastVisit: done[done.length - 1]?.date,
    avgIntervalDays: avg,
    noShows: mine.filter((a) => a.status === 'faltou').length,
    next,
  };
}

/** Sem telefone: abre o WhatsApp para ela escolher a conversa. */
export function whatsappShare(text: string): string {
  return `https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`;
}

export function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

/** Número com o país na frente. Sem o +, até 11 dígitos é do Brasil. */
export function whatsappDigits(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  return digits.length <= 11 && !phone.trim().startsWith('+') ? `55${digits}` : digits;
}

export function whatsappLink(phone: string, text: string): string {
  const withCountry = whatsappDigits(phone);
  // o wa.me redireciona e estraga os emojis no caminho; este endereço abre direto
  return `https://api.whatsapp.com/send?phone=${withCountry}&text=${encodeURIComponent(text)}`;
}
