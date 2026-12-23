import { needsOutcome } from './outcome';
import type { Appointment, Block, Client, DayHours, ISODate, Service } from './types';

// Painel de atendimento: o que está acontecendo agora, para uma TV ou um tablet
// no espaço. As clientes podem ver a tela, então aqui só entram primeiro nome,
// serviço e horário: nada de sobrenome, telefone, valor, endereço ou motivo de
// bloqueio.

export interface PanelAppt {
  id: string;
  who: string;
  what: string;
  /** horário combinado ou, se já começou ou terminou, o de verdade */
  startMin: number;
  endMin: number;
  away: boolean;
}

export type PanelFocus =
  /** em atendimento; `overMin` > 0 quando passou do previsto */
  | { kind: 'agora'; appt: PanelAppt; progress: number; leftMin: number; overMin: number }
  /** ninguém em atendimento: a próxima. `waitMin` <= 0 = está na hora */
  | { kind: 'proxima'; appt: PanelAppt; waitMin: number }
  | { kind: 'livre'; had: boolean; open: boolean };

export interface PanelItem {
  key: string;
  kind: 'feito' | 'agora' | 'depois' | 'sem-registro' | 'pausa';
  label: string;
  startMin: number;
  endMin: number;
}

export interface PanelView {
  focus: PanelFocus;
  /** quem vem depois do destaque, em ordem */
  next: PanelAppt[];
  /** horário que passou e ela ainda não contou como foi (o mais recente primeiro) */
  unsettled: PanelAppt[];
  /** o dia inteiro, para a agenda que corre */
  items: PanelItem[];
  /** almoço ou bloqueio acontecendo agora */
  breakUntil: number | null;
}

export interface PanelInput {
  day: ISODate;
  now: number;
  appointments: Appointment[];
  clients: Pick<Client, 'id' | 'name'>[];
  services: Pick<Service, 'id' | 'name'>[];
  blocks: Block[];
  hours?: DayHours;
}

/** Primeiro nome; com duas iguais no mesmo dia, entra a inicial do sobrenome ("Ana S."). */
export function shortNames(clients: Pick<Client, 'id' | 'name'>[]): Map<string, string> {
  const parts = clients.map((c) => ({ id: c.id, p: c.name.trim().split(/\s+/).filter(Boolean) }));
  const count = new Map<string, number>();
  for (const { p } of parts) count.set((p[0] ?? '').toLowerCase(), (count.get((p[0] ?? '').toLowerCase()) ?? 0) + 1);
  return new Map(
    parts.map(({ id, p }) => {
      const first = p[0] ?? 'Cliente';
      const twin = (count.get(first.toLowerCase()) ?? 0) > 1 && p.length > 1;
      return [id, twin ? `${first} ${p[p.length - 1][0].toUpperCase()}.` : first];
    }),
  );
}

export function panelView({ day, now, appointments, clients, services, blocks, hours }: PanelInput): PanelView {
  const todays = appointments
    .filter((a) => a.date === day && a.status !== 'desmarcado' && a.status !== 'faltou')
    .sort((a, b) => a.startMin - b.startMin);
  const here = new Set(todays.map((a) => a.clientId));
  const names = shortNames(clients.filter((c) => here.has(c.id)));

  const card = (a: Appointment): PanelAppt => {
    const start = a.status === 'chegou' || a.status === 'concluido' ? a.arrivedAtMin ?? a.startMin : a.startMin;
    const end = a.status === 'concluido' ? a.finishedAtMin ?? start + a.durationMin : start + a.durationMin;
    return {
      id: a.id,
      who: names.get(a.clientId) ?? 'Cliente',
      what: a.serviceIds.map((id) => services.find((s) => s.id === id)?.name ?? 'Serviço').join(' + '),
      startMin: start,
      endMin: Math.max(end, start),
      away: a.place === 'domicilio',
    };
  };

  // se ela esqueceu de finalizar uma e começou outra, a mais antiga vem primeiro
  const running = todays.filter((a) => a.status === 'chegou').map(card).sort((a, b) => a.startMin - b.startMin);
  const passed = todays.filter((a) => needsOutcome(a, day, now));
  const waiting = todays.filter((a) => (a.status === 'agendado' || a.status === 'confirmado') && !passed.includes(a)).map(card);

  let focus: PanelFocus;
  let next = waiting;
  if (running.length) {
    const appt = running[0];
    const total = Math.max(1, appt.endMin - appt.startMin);
    focus = {
      kind: 'agora',
      appt,
      progress: Math.min(1, Math.max(0, (now - appt.startMin) / total)),
      leftMin: Math.max(0, appt.endMin - Math.max(now, appt.startMin)),
      overMin: Math.max(0, now - appt.endMin),
    };
  } else if (waiting.length) {
    focus = { kind: 'proxima', appt: waiting[0], waitMin: waiting[0].startMin - now };
    next = waiting.slice(1);
  } else {
    focus = { kind: 'livre', had: todays.length > 0, open: !!hours };
  }

  const breaks: PanelItem[] = blocks
    .filter((b) => b.date === day)
    .map((b) => ({ key: b.id, kind: 'pausa', label: 'Pausa', startMin: b.startMin, endMin: b.endMin }));
  if (hours?.lunchStartMin != null && hours.lunchEndMin != null) {
    breaks.push({ key: 'almoco', kind: 'pausa', label: 'Almoço', startMin: hours.lunchStartMin, endMin: hours.lunchEndMin });
  }

  const items = todays.map((a): PanelItem => {
    const c = card(a);
    const kind = a.status === 'concluido' ? 'feito' : a.status === 'chegou' ? 'agora' : passed.includes(a) ? 'sem-registro' : 'depois';
    // em atendimento, o bloco cresce até agora quando passa do previsto
    return { key: a.id, kind, label: c.who, startMin: c.startMin, endMin: kind === 'agora' ? Math.max(c.endMin, now) : c.endMin };
  });

  return {
    focus,
    next,
    unsettled: passed.map(card).reverse(),
    // pausas primeiro: um atendimento por cima delas continua visível
    items: [...breaks, ...items],
    breakUntil: breaks.filter((b) => b.startMin <= now && now < b.endMin).reduce<number | null>((m, b) => Math.max(m ?? 0, b.endMin), null),
  };
}

/** Horas para oferecer ao começar ou finalizar com atraso: a prevista e a de agora. */
export function timeChoices(expected: number, now: number, tolerance: number): number[] {
  return now - expected > tolerance ? [expected, now] : [now];
}
