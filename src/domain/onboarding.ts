import type { Cents, DayHours, Service, Settings, Weekday } from './types';

// Primeiros passos de uma conta nova: ela marca o que faz e recebe serviços com
// preço e tempo de partida. Tudo pode ser mudado depois.

export type Craft = 'sobrancelha' | 'maquiagem' | 'unhas' | 'cabelo' | 'cilios' | 'depilacao' | 'outro';

export const CRAFTS: { value: Craft; label: string }[] = [
  { value: 'sobrancelha', label: 'Sobrancelhas' },
  { value: 'maquiagem', label: 'Maquiagem' },
  { value: 'unhas', label: 'Unhas' },
  { value: 'cabelo', label: 'Cabelo' },
  { value: 'cilios', label: 'Cílios' },
  { value: 'depilacao', label: 'Depilação' },
  { value: 'outro', label: 'Outro' },
];

export interface Suggestion {
  name: string;
  category: Service['category'];
  priceCents: Cents;
  durationMin: number;
}

const S = (category: Craft, name: string, reais: number, durationMin: number): Suggestion => ({ name, category, priceCents: reais * 100, durationMin });

const SUGGESTIONS: Suggestion[] = [
  S('sobrancelha', 'Design de sobrancelha', 35, 30),
  S('sobrancelha', 'Design com henna', 45, 45),
  S('maquiagem', 'Maquiagem social', 140, 75),
  S('maquiagem', 'Maquiagem para noite', 170, 90),
  S('unhas', 'Manicure', 35, 45),
  S('unhas', 'Pedicure', 40, 45),
  S('cabelo', 'Corte', 70, 60),
  S('cabelo', 'Escova', 60, 45),
  S('cilios', 'Extensão de cílios', 150, 120),
  S('cilios', 'Lash lifting', 120, 60),
  S('depilacao', 'Buço', 15, 15),
  S('depilacao', 'Axila', 30, 20),
  S('outro', 'Meu primeiro serviço', 50, 60),
];

export function suggestionsFor(crafts: Craft[]): Suggestion[] {
  return SUGGESTIONS.filter((s) => crafts.includes(s.category as Craft));
}

/** Mesma faixa em todos os dias escolhidos; ajustes por dia ficam em Ajustes. */
export function weekHours(days: Weekday[], day: DayHours): Settings['hours'] {
  return Object.fromEntries(days.map((d) => [d, { ...day }]));
}

/** Conta nova ainda sem nome do espaço: precisa passar pelos primeiros passos. */
export function needsOnboarding(settings: Pick<Settings, 'businessName'>): boolean {
  return !settings.businessName.trim();
}
