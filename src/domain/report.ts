import { totalCents } from './booking';
import { monthKey } from './dates';
import type { Appointment, Cents, ISODate } from './types';

// Relatório do mês: três números que mudam o que ela faz na semana seguinte.

export interface MonthReport {
  /** atendimentos concluídos */
  done: number;
  missed: number;
  /** faltas sobre tudo o que deveria ter acontecido, em % */
  missedPercent: number;
  missedCents: Cents;
  /** clientes diferentes atendidas no mês */
  clients: number;
  /** dessas, quantas já tinham vindo antes */
  returning: number;
  returningPercent: number;
  /** horários do mês marcados pela cliente no link */
  fromLink: number;
  byHand: number;
  fromLinkPercent: number;
}

const pct = (part: number, all: number) => (all ? Math.round((part / all) * 100) : 0);

export function monthReport(appts: Appointment[], month: string): MonthReport {
  const list = appts.filter((a) => monthKey(a.date) === month && a.status !== 'desmarcado');
  const done = list.filter((a) => a.status === 'concluido');
  const missed = list.filter((a) => a.status === 'faltou');
  const firstVisit = new Map<string, ISODate>();
  for (const a of appts) {
    if (a.status !== 'concluido') continue;
    const cur = firstVisit.get(a.clientId);
    if (!cur || a.date < cur) firstVisit.set(a.clientId, a.date);
  }
  const seen = new Map<string, number>();
  for (const a of done) seen.set(a.clientId, (seen.get(a.clientId) ?? 0) + 1);
  // voltou = já tinha vindo antes do mês, ou veio mais de uma vez nele
  const returning = [...seen].filter(([id, n]) => n > 1 || monthKey(firstVisit.get(id)!) < month).length;
  const fromLink = list.filter((a) => a.source === 'link').length;
  return {
    done: done.length,
    missed: missed.length,
    missedPercent: pct(missed.length, done.length + missed.length),
    missedCents: missed.reduce((s, a) => s + totalCents(a), 0),
    clients: seen.size,
    returning,
    returningPercent: pct(returning, seen.size),
    fromLink,
    byHand: list.length - fromLink,
    fromLinkPercent: pct(fromLink, list.length),
  };
}
