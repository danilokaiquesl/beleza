import { totalCents } from './booking';
import { dayMonth, hhmm } from './dates';
import type { Appointment, Cents, ISODate, Transaction, VoucherUse } from './types';

// O que aconteceu de verdade com um horário. Ela costuma preencher depois do
// atendimento, então nada aqui supõe que o toque no botão foi na hora certa.

/** Categoria do dinheiro recebido por um horário que não aconteceu. */
export const LOST_DAY = 'horário perdido';

export function isOpen(a: Pick<Appointment, 'status'>): boolean {
  return a.status === 'agendado' || a.status === 'confirmado' || a.status === 'chegou';
}

/** O horário marcado já passou e ela ainda não disse como foi. */
export function needsOutcome(a: Appointment, day: ISODate, now: number): boolean {
  if (!isOpen(a) || a.date > day) return false;
  if (a.date < day) return true;
  // em atendimento hoje: pode só estar demorando mais que o previsto
  return a.status !== 'chegou' && a.startMin + a.durationMin <= now;
}

/** Problema nos horários de um atendimento que já aconteceu, ou null. */
export function pastProblem(p: {
  date: ISODate | undefined;
  arrivedAtMin: number | null;
  finishedAtMin: number | null;
  today: ISODate;
  now: number;
}): string | null {
  if (!p.date) return 'Confira o dia: use dia/mês, como 18/12.';
  if (p.arrivedAtMin == null || p.finishedAtMin == null || p.arrivedAtMin >= 1440) return 'Confira a hora: use 14:00 ou 14h30.';
  if (p.date > p.today) return 'Esse dia está no futuro. Para marcar, use Novo horário.';
  if (p.finishedAtMin <= p.arrivedAtMin) return 'O término precisa ser depois da chegada.';
  if (p.date === p.today && p.finishedAtMin > p.now) return 'Esse horário de término ainda não chegou.';
  return null;
}

/** Tudo o que entrou (menos o que saiu) no caixa por causa de um horário. */
export function receivedFor(appointmentId: string, txs: Transaction[]): Cents {
  return txs
    .filter((t) => t.appointmentId === appointmentId)
    .reduce((s, t) => s + (t.kind === 'entrada' ? t.amountCents : -t.amountCents), 0);
}

/** Sinal que está com ela (pago ou retido). */
export function heldDeposit(a: Pick<Appointment, 'depositCents' | 'depositStatus'>): Cents {
  return a.depositStatus === 'pago' || a.depositStatus === 'retido' ? a.depositCents : 0;
}

/** Falta receber: desconta sinal, vale usado e o que ela pagou quando parecia que não viria. */
export function dueNow(a: Appointment, txs: Transaction[], uses: VoucherUse[] = []): Cents {
  const lost = receivedFor(a.id, txs.filter((t) => t.category === LOST_DAY));
  return Math.max(0, totalCents(a) - heldDeposit(a) - lost - voucherPaid(a.id, uses));
}

/** Quanto um atendimento já tem pago por Vale-mimo. */
export function voucherPaid(appointmentId: string, uses: VoucherUse[]): Cents {
  return uses.filter((u) => u.appointmentId === appointmentId).reduce((s, u) => s + u.amountCents, 0);
}

const RESCHEDULED = 'Remarcou';

/** Anotação do horário antigo quando a cliente remarca. */
export function rescheduleNote(notes: string | undefined, next?: { date: ISODate; startMin: number }): string {
  const line = next ? `${RESCHEDULED} para ${dayMonth(next.date)} às ${hhmm(next.startMin)}` : `${RESCHEDULED}, ainda sem data`;
  return notes ? `${line}\n${notes}` : line;
}

/** No banco, remarcado é um desmarcado com a anotação acima (não precisa de migração). */
export function isRescheduled(a: Pick<Appointment, 'status' | 'notes'>): boolean {
  return a.status === 'desmarcado' && !!a.notes?.startsWith(RESCHEDULED);
}
