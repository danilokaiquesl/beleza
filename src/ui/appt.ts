import { hhmm, nowMin, today } from '@/domain/dates';
import { isRescheduled, needsOutcome } from '@/domain/outcome';
import type { Appointment, AppointmentStatus, DepositStatus, PayMethod, Service } from '@/domain/types';

export const STATUS: Record<AppointmentStatus, { label: string; tone: 'ok' | 'warn' | 'info' | 'bad' | 'neutral' }> = {
  agendado: { label: 'Agendado', tone: 'neutral' },
  confirmado: { label: 'Confirmado', tone: 'info' },
  chegou: { label: 'Em atendimento', tone: 'warn' },
  concluido: { label: 'Concluído', tone: 'ok' },
  desmarcado: { label: 'Desmarcado', tone: 'bad' },
  faltou: { label: 'Faltou', tone: 'bad' },
};

/** Situação para mostrar: também diz quando falta contar como foi e quando remarcou. */
export function statusOf(a: Appointment): (typeof STATUS)[AppointmentStatus] {
  if (isRescheduled(a)) return { label: 'Remarcado', tone: 'info' };
  if (needsOutcome(a, today(), nowMin())) return { label: 'Como foi?', tone: 'warn' };
  return STATUS[a.status];
}

export const DEPOSIT: Record<DepositStatus, string> = {
  sem_sinal: 'Sem sinal',
  aguardando: 'Sinal pendente',
  pago: 'Sinal pago',
  devolvido: 'Sinal devolvido',
  retido: 'Sinal retido',
};

export const METHODS: { value: PayMethod; label: string }[] = [
  { value: 'pix', label: 'Pix' },
  { value: 'dinheiro', label: 'Dinheiro' },
  { value: 'credito', label: 'Crédito' },
  { value: 'debito', label: 'Débito' },
];

export function timeRange(a: Appointment): string {
  return `${hhmm(a.startMin)}–${hhmm(a.startMin + a.durationMin)}`;
}

export function serviceNames(a: Appointment, services: Service[]): string {
  return a.serviceIds.map((id) => services.find((s) => s.id === id)?.name ?? 'Serviço').join(' + ');
}

export function byTime(a: Appointment, b: Appointment): number {
  return a.date.localeCompare(b.date) || a.startMin - b.startMin;
}
