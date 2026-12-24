import type { ViewStyle } from 'react-native';

import { nowMin, today } from '@/domain/dates';
import { needsOutcome } from '@/domain/outcome';
import type { Appointment } from '@/domain/types';
import { C } from '@/ui/theme';

/** Listras finas: hora em que ela não atende. */
export const HATCH = { backgroundImage: `repeating-linear-gradient(135deg, ${C.fill2} 0 1px, transparent 1px 7px)` } as unknown as ViewStyle;

export interface Look {
  bg: string;
  border: string;
  bar: string;
  fg: string;
  fg2: string;
  dashed?: boolean;
}

const firm: Look = { bg: C.apptBg, border: C.apptBg, bar: C.apptBar, fg: C.apptFg, fg2: C.apptFg };
/** Tracejado: ainda não é certo. */
const open: Look = { bg: C.surface, border: C.apptBar, bar: C.apptBar, fg: C.ink, fg2: C.muted, dashed: true };
const now: Look = { bg: C.wine, border: C.wine, bar: C.blush, fg: C.onWine, fg2: C.onWine2 };
const done: Look = { bg: C.doneBg, border: C.doneBg, bar: C.faint, fg: C.ink2, fg2: C.muted };
const ask: Look = { bg: C.warn.bg, border: C.warn.bg, bar: C.warn.fg, fg: C.warn.fg, fg2: C.warn.fg };

/** A cara de cada horário na agenda do computador. */
export function look(a: Appointment): Look {
  if (needsOutcome(a, today(), nowMin())) return ask;
  if (a.status === 'chegou') return now;
  if (a.status === 'confirmado') return firm;
  if (a.status === 'agendado') return open;
  return done;
}

export const LEGEND: { look: Look; text: string }[] = [
  { look: open, text: 'Falta confirmar' },
  { look: firm, text: 'Confirmado' },
  { look: now, text: 'Em atendimento' },
  { look: ask, text: 'Diga como foi' },
  { look: done, text: 'Já passou' },
];
