import { describe, expect, it } from 'vitest';

import { panelView, shortNames, timeChoices, type PanelInput } from './panel';
import type { Appointment } from './types';

const DAY = '2026-12-23';
const appt = (id: string, startMin: number, p: Partial<Appointment> = {}): Appointment => ({
  id, clientId: `c-${id}`, serviceIds: ['s1'], date: DAY, startMin, durationMin: 60, place: 'salao', travelMin: 0,
  servicesCents: 10000, travelFeeCents: 0, discountCents: 0, depositCents: 0, depositStatus: 'sem_sinal',
  status: 'agendado', createdAt: DAY, ...p,
});
const view = (now: number, appointments: Appointment[], p: Partial<PanelInput> = {}) =>
  panelView({
    day: DAY, now, appointments, blocks: [],
    clients: [{ id: 'c-a', name: 'Ana Souza' }, { id: 'c-b', name: 'Bia Lima' }, { id: 'c-c', name: 'Carla Dias' }],
    services: [{ id: 's1', name: 'Maquiagem' }],
    hours: { openMin: 540, closeMin: 1140 },
    ...p,
  });

describe('painel de atendimento', () => {
  it('mostra quem está em atendimento, contando da hora em que começou de verdade', () => {
    const v = view(645, [appt('a', 600, { status: 'chegou', arrivedAtMin: 615 }), appt('b', 720)]);
    expect(v.focus).toMatchObject({ kind: 'agora', progress: 0.5, leftMin: 30, overMin: 0, appt: { who: 'Ana', startMin: 615, endMin: 675 } });
    expect(v.next.map((n) => n.who)).toEqual(['Bia']);
  });

  it('passou do previsto: enche a barra e o bloco cresce até agora', () => {
    const v = view(670, [appt('a', 600, { status: 'chegou', arrivedAtMin: 600 })]);
    expect(v.focus).toMatchObject({ progress: 1, leftMin: 0, overMin: 10 });
    expect(v.items[0]).toMatchObject({ kind: 'agora', endMin: 670 });
  });

  it('ninguém em atendimento: destaca a próxima, sem supor que ela começou', () => {
    expect(view(590, [appt('a', 600), appt('b', 720)]).focus).toMatchObject({ kind: 'proxima', waitMin: 10, appt: { who: 'Ana' } });
    expect(view(610, [appt('a', 600), appt('b', 720)]).focus).toMatchObject({ kind: 'proxima', waitMin: -10, appt: { who: 'Ana' } });
  });

  it('horário que passou sem registro sai do destaque e fica para acertar', () => {
    const v = view(700, [appt('a', 600), appt('b', 720)]);
    expect(v.focus).toMatchObject({ kind: 'proxima', appt: { who: 'Bia' } });
    expect(v.unsettled.map((u) => u.id)).toEqual(['a']);
    expect(v.items.find((i) => i.key === 'a')?.kind).toBe('sem-registro');
  });

  it('esqueceu de finalizar: a mais antiga vem primeiro', () => {
    const v = view(730, [appt('b', 720, { status: 'chegou', arrivedAtMin: 720 }), appt('a', 600, { status: 'chegou', arrivedAtMin: 600 })]);
    expect(v.focus).toMatchObject({ kind: 'agora', appt: { id: 'a' } });
  });

  it('não mostra outros dias, desmarcados nem faltas, e sabe quando acabou', () => {
    const v = view(700, [
      appt('a', 600, { status: 'concluido', arrivedAtMin: 605, finishedAtMin: 650 }),
      appt('b', 720, { status: 'desmarcado' }),
      appt('c', 760, { status: 'faltou' }),
      appt('d', 800, { date: '2026-12-24' }),
    ]);
    expect(v.focus).toEqual({ kind: 'livre', had: true, open: true });
    expect(v.items).toEqual([{ key: 'a', kind: 'feito', label: 'Ana', startMin: 605, endMin: 650 }]);
  });

  it('pausa não conta o motivo do bloqueio', () => {
    const v = view(730, [], {
      blocks: [{ id: 'x', date: DAY, startMin: 700, endMin: 800, reason: 'Médico' }],
      hours: { openMin: 540, closeMin: 1140, lunchStartMin: 720, lunchEndMin: 780 },
    });
    expect(v.breakUntil).toBe(800);
    expect(v.items.map((i) => i.label)).toEqual(['Pausa', 'Almoço']);
    expect(JSON.stringify(v)).not.toContain('Médico');
  });

  it('só o primeiro nome; com xará no dia, a inicial do sobrenome', () => {
    const n = shortNames([{ id: '1', name: 'Ana Souza' }, { id: '2', name: 'ana Beatriz Reis' }, { id: '3', name: 'Bia Lima' }, { id: '4', name: '' }]);
    expect([...n.values()]).toEqual(['Ana S.', 'ana R.', 'Bia', 'Cliente']);
  });

  it('oferece a hora prevista só quando o toque veio bem depois', () => {
    expect(timeChoices(600, 603, 5)).toEqual([603]);
    expect(timeChoices(600, 640, 5)).toEqual([600, 640]);
  });
});
