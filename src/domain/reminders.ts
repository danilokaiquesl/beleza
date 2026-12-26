import { addDays, daysBetween, longDay, weekdayName } from './dates';
import type { Appointment, ISODate } from './types';

// Lembrar as clientes do próximo dia de atendimento, e o que ainda espera resposta.

/** Pedido que chegou pelo link e a dona ainda não respondeu. */
export function isRequest(a: Pick<Appointment, 'source' | 'status'>): boolean {
  return a.source === 'link' && a.status === 'agendado';
}

/** Ela já abriu o lembrete para este dia e hora. Se o horário mudou, precisa lembrar de novo. */
export function isReminded(a: Pick<Appointment, 'date' | 'startMin' | 'remindedFor'>): boolean {
  return a.remindedFor?.date === a.date && a.remindedFor.startMin === a.startMin;
}

/** Quem já confirmou só é lembrada; quem não, recebe a pergunta. */
export function reminderKind(a: Pick<Appointment, 'status'>): 'reminder' | 'confirm' {
  return a.status === 'confirmado' ? 'reminder' : 'confirm';
}

/** O próximo dia, depois de hoje, que tem cliente marcada. Pedido sem resposta não entra. */
export function nextReminders(appointments: Appointment[], day: ISODate): { date: ISODate; items: Appointment[] } | null {
  const ahead = appointments.filter((a) => a.date > day && (a.status === 'confirmado' || (a.status === 'agendado' && !isRequest(a))));
  if (!ahead.length) return null;
  const date = ahead.reduce((min, a) => (a.date < min ? a.date : min), ahead[0].date);
  return { date, items: ahead.filter((a) => a.date === date).sort((a, b) => a.startMin - b.startMin) };
}

/** "amanhã", "segunda" ou, a partir de uma semana, "segunda, 4 de jan". */
export function reminderDay(date: ISODate, day: ISODate): string {
  if (date === addDays(day, 1)) return 'amanhã';
  return daysBetween(day, date) < 7 ? weekdayName(date) : longDay(date);
}
