import { addDays, weekday } from './dates';
import { freeSlots } from './slots';
import type { Appointment, Block, Cents, ISODate, Service, Settings } from './types';

// Regras dos posts de story da aba Criar (sem desenho: isso fica em src/ui/story).

const DAY_NAMES = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];

export function dayName(iso: ISODate): string {
  return DAY_NAMES[weekday(iso)];
}

/** "13h", "13h30" (como ela escreve nos stories). */
export function storyHour(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return `${String(h).padStart(2, '0')}h${m ? String(m).padStart(2, '0') : ''}`;
}

/** "R$ 35" quando é redondo, "R$ 12,50" quando tem centavos. */
export function storyPrice(cents: Cents): string {
  const reais = Math.floor(Math.abs(cents) / 100)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const c = Math.abs(cents) % 100;
  return `R$ ${reais}${c ? `,${String(c).padStart(2, '0')}` : ''}`;
}

export interface WeekQuery {
  from: ISODate;
  days: number;
  /** tempo do serviço que precisa caber (ex.: o mais curto) */
  durationMin: number;
  /** só horários cheios (13h, 14h...), como nos posts dela */
  hourly: boolean;
  settings: Pick<Settings, 'hours' | 'slotStepMin'>;
  appointments: Appointment[];
  blocks?: Block[];
  /** hoje e agora: não oferece horário que já passou */
  today?: ISODate;
  nowMin?: number;
}

export interface DaySlots {
  date: ISODate;
  slots: number[];
}

/** Horários livres de cada dia do período (dias sem horário ficam de fora). */
export function weekSlots(q: WeekQuery): DaySlots[] {
  const out: DaySlots[] = [];
  for (let i = 0; i < q.days; i++) {
    const date = addDays(q.from, i);
    if (q.today && date < q.today) continue;
    let slots = freeSlots({
      date,
      durationMin: q.durationMin,
      place: 'salao',
      travelMin: 0,
      // de hora em hora: procura de 5 em 5 min e fica só com as horas cheias
      settings: { ...q.settings, slotStepMin: q.hourly ? 5 : q.settings.slotStepMin },
      appointments: q.appointments,
      blocks: q.blocks,
      notBeforeMin: q.today === date ? q.nowMin : undefined,
    });
    if (q.hourly) slots = slots.filter((m) => m % 60 === 0);
    if (slots.length) out.push({ date, slots });
  }
  return out;
}

/** Tira os horários que ela desmarcou na tela (chave "AAAA-MM-DD@min"). */
export function withoutHidden(days: DaySlots[], hidden: Set<string>): DaySlots[] {
  return days
    .map((d) => ({ date: d.date, slots: d.slots.filter((m) => !hidden.has(slotKey(d.date, m))) }))
    .filter((d) => d.slots.length > 0);
}

export function slotKey(date: ISODate, min: number): string {
  return `${date}@${min}`;
}

/** Serviço mais marcado (o padrão para "precisa caber"); sem histórico, o primeiro ativo. */
export function mostBookedService(services: Service[], appointments: Appointment[]): Service | undefined {
  const active = services.filter((s) => s.active);
  const count = new Map<string, number>();
  for (const a of appointments) for (const id of a.serviceIds) count.set(id, (count.get(id) ?? 0) + 1);
  return [...active].sort((a, b) => (count.get(b.id) ?? 0) - (count.get(a.id) ?? 0))[0];
}

export const CATEGORY_LABEL: Record<Service['category'], string> = {
  maquiagem: 'Maquiagem',
  sobrancelha: 'Sobrancelhas',
  unhas: 'Unhas',
  cabelo: 'Cabelo',
  cilios: 'Cílios',
  depilacao: 'Depilação',
  spa: 'Spa',
  curso: 'Cursos',
  outro: 'Beleza',
};

/** "Maquiagem e Sobrancelhas": as duas categorias com mais serviços. */
export function defaultSubtitle(services: Service[]): string {
  const count = new Map<Service['category'], number>();
  for (const s of services) if (s.active) count.set(s.category, (count.get(s.category) ?? 0) + 1);
  const top = [...count.entries()].sort((a, b) => b[1] - a[1]).slice(0, 2).map(([c]) => CATEGORY_LABEL[c]);
  return top.join(' e ');
}

/** Serviço mais curto entre os ativos. */
export function shortestService(services: Service[]): Service | undefined {
  return services.filter((s) => s.active).sort((a, b) => a.durationMin - b.durationMin)[0];
}

export interface PriceLine {
  name: string;
  price: string;
  /** preço antes da promoção (riscado) */
  was?: string;
}

/** Linhas da tabela. Promoção: percentual de desconto, arredondado para baixo no real. */
export function priceLines(services: Service[], promoPercent = 0): PriceLine[] {
  return services.map((s) => {
    const from = s.priceFrom ? 'a partir de ' : '';
    if (promoPercent <= 0) return { name: s.name, price: from + storyPrice(s.priceCents) };
    const off = Math.floor((s.priceCents * (100 - promoPercent)) / 100 / 100) * 100;
    return { name: s.name, price: from + storyPrice(off), was: storyPrice(s.priceCents) };
  });
}

export type StoryTheme = 'classico' | 'natal' | 'maes' | 'noite';

export const THEME_HEADLINES: Record<StoryTheme, string> = {
  classico: 'Realce a beleza que já existe em você',
  natal: 'Neste Natal, realce a beleza que já existe em você!',
  maes: 'Dia das Mães: um mimo para quem cuida de você',
  noite: 'Pronta para brilhar?',
};

/** Tema sugerido pela época do ano. */
export function seasonalTheme(iso: ISODate): StoryTheme {
  const [, m, d] = iso.split('-').map(Number);
  if (m === 12 || (m === 11 && d >= 20)) return 'natal';
  if (m === 5 && d <= 14) return 'maes';
  if (m === 4 && d >= 20) return 'maes';
  return 'classico';
}
