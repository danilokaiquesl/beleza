import { dayMonth, daysBetween, hhmm, longDay, toISODate } from './dates';
import { brl } from './money';
import { needsOutcome } from './outcome';
import type { Appointment, Client, ISODate, Settings } from './types';

// Sinais que ainda não caíram. A cliente avisa que pagou pela página dela; quem
// confere no banco e marca como pago é sempre a profissional.

/** Horário marcado, que ainda não passou, esperando o sinal. */
export function awaitsDeposit(a: Appointment, day: ISODate, now: number): boolean {
  return a.depositStatus === 'aguardando' && a.depositCents > 0 && (a.status === 'agendado' || a.status === 'confirmado') && !needsOutcome(a, day, now);
}

/** Quem avisou que pagou vem primeiro; depois, pela data do horário. */
export function openDeposits(appointments: Appointment[], day: ISODate, now: number): Appointment[] {
  return appointments
    .filter((a) => awaitsDeposit(a, day, now))
    .sort((a, b) => Number(!!b.depositClaimedAt) - Number(!!a.depositClaimedAt) || a.date.localeCompare(b.date) || a.startMin - b.startMin);
}

/** "Sem sinal há 2 dias", contando de quando o horário foi marcado. */
export function waitingText(a: Pick<Appointment, 'createdAt'>, day: ISODate): string {
  const from = a.createdAt.length > 10 ? toISODate(new Date(a.createdAt)) : a.createdAt;
  const days = daysBetween(from, day);
  return days <= 0 ? 'Marcado hoje, sem sinal' : `Sem sinal há ${days} ${days === 1 ? 'dia' : 'dias'}`;
}

/** "hoje às 09:05" ou "24/12 às 18:30", no fuso de quem está vendo. */
export function momentText(iso: string, now = new Date()): string {
  const d = new Date(iso);
  const day = toISODate(d);
  return `${day === toISODate(now) ? 'hoje' : dayMonth(day)} às ${hhmm(d.getHours() * 60 + d.getMinutes())}`;
}

const first = (c: Pick<Client, 'name'>) => c.name.trim().split(/\s+/)[0] ?? '';

export function askDepositMessage(a: Appointment, client: Pick<Client, 'name'>, settings: Pick<Settings, 'pixKey'>, link?: string): string {
  return [
    `Oi, ${first(client)}! Para garantir seu horário de ${longDay(a.date)}, às ${hhmm(a.startMin)}, falta o sinal de ${brl(a.depositCents)}.`,
    settings.pixKey?.trim() ? `Chave Pix: ${settings.pixKey.trim()}` : '',
    link ? `Depois de pagar, me avise por aqui: ${link}` : 'Depois de pagar, me avise por aqui.',
  ]
    .filter(Boolean)
    .join('\n\n');
}

export function missingDepositMessage(a: Appointment, client: Pick<Client, 'name'>): string {
  return `Oi, ${first(client)}! Ainda não encontrei o Pix do sinal de ${brl(a.depositCents)}. Pode me mandar o comprovante?`;
}
