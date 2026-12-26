import { addDays, weekday } from './dates';
import { freeSlots } from './slots';
import type { AppointmentStatus, Block, Cents, DayHours, DepositStatus, ISODate, Settings, Weekday } from './types';

// Link público de agendamento: o que o banco devolve (booking_page, em
// supabase/migrations/0004) e as contas que a página da cliente faz com isso.
// O banco confere tudo de novo quando ela pede o horário.

export interface PublicService {
  id: string;
  name: string;
  category: string;
  price_cents: Cents;
  /** vêm de booking_details; ausentes em bancos sem a migração 0021 */
  price_from?: boolean;
  about?: string | null;
  duration_min: number;
}

export interface PublicZone {
  id: string;
  name: string;
  travel_min: number;
  fee_cents: Cents;
}

export interface PublicTravel {
  mode: 'regiao' | 'km';
  per_km_cents: Cents;
  min_fee_cents: Cents;
  round_trip: boolean;
  max_km: number;
  base: { lat: number; lng: number } | null;
}

export interface PublicPage {
  name: string;
  owner_name: string;
  address: string | null;
  about: string | null;
  today: ISODate;
  earliest_date: ISODate;
  earliest_min: number;
  last_date: ISODate;
  slot_step_min: number;
  /** tolerância no fechamento. Ausente em bancos sem a migração 0011 (= 0) */
  overtime_min?: number;
  deposit_percent: number;
  refund_notice_hours: number;
  home_service: boolean;
  services: PublicService[];
  hours: {
    weekday: number;
    open_min: number;
    close_min: number;
    lunch_start_min: number | null;
    lunch_end_min: number | null;
  }[];
  /** Como cobra o domicílio. Ausente em bancos sem a migração 0007 (= por região). */
  travel?: PublicTravel;
  zones: PublicZone[];
  busy: { date: ISODate; start_min: number; end_min: number }[];
}

export interface BookingResult {
  id: string;
  date: ISODate;
  start_min: number;
  duration_min: number;
  total_cents: Cents;
  /** só quando pediu com cupom */
  discount_cents?: Cents;
  deposit_cents: Cents;
  pix_key: string | null;
  refund_notice_hours: number;
  owner_name: string;
}

/** O cupom como a cliente vê (coupon_check, migração 0015). */
export interface PublicCoupon {
  code: string;
  kind: 'percentual' | 'valor';
  percent: number | null;
  amount_cents: Cents | null;
  expires_at: ISODate | null;
  once_per_client: boolean;
  first_visit: boolean;
}

/** O horário já marcado, como a cliente vê (my_booking, migração 0008). */
export interface MyBooking {
  id: string;
  business: string;
  owner_name: string;
  whatsapp: string | null;
  slug: string | null;
  timezone: string;
  client: string;
  date: ISODate;
  start_min: number;
  duration_min: number;
  place: 'salao' | 'domicilio';
  travel_min: number;
  address: string | null;
  services: string[];
  total_cents: Cents;
  /** valor final dos serviços "a partir de": falta combinar ou já combinado (booking_price_state, migração 0021) */
  price_state?: 'aberto' | 'combinado' | null;
  deposit_cents: Cents;
  deposit_status: DepositStatus;
  pix_key: string | null;
  refund_notice_hours: number;
  status: AppointmentStatus;
  can_change: boolean;
  /** pedido ou troca que a dona ainda não aceitou: quem confirma é ela */
  awaits_owner: boolean;
  /** já passou do prazo para receber o sinal de volta */
  late_notice: boolean;
  today: ISODate;
  earliest_date: ISODate;
  earliest_min: number;
  last_date: ISODate;
  slot_step_min: number;
  overtime_min?: number;
  hours: PublicPage['hours'];
  busy: PublicPage['busy'];
}

/** O presente, como quem recebeu vê (gift_page, migração 0008). */
export interface GiftPage {
  code: string;
  kind: 'servico' | 'valor';
  service_name: string | null;
  service_id: string | null;
  amount_cents: Cents;
  balance_cents: Cents;
  to_name: string;
  from_name: string;
  message: string | null;
  color: 'vinho' | 'batom' | 'noite';
  expires_at: ISODate;
  status: 'ativo' | 'cancelado';
  today: ISODate;
  business: string;
  owner_name: string;
  address: string | null;
  whatsapp: string | null;
  slug: string | null;
}

/** O que as contas de dias e horários livres usam (link ou troca de horário). */
export type SlotSource = Pick<PublicPage, 'earliest_date' | 'earliest_min' | 'last_date' | 'slot_step_min' | 'overtime_min' | 'hours' | 'busy'>;

/** Domicílio cobrado por km (e com o espaço marcado no mapa)? */
export function kmTravel(page: PublicPage): (PublicTravel & { base: { lat: number; lng: number } }) | null {
  const t = page.travel;
  return page.home_service && t?.mode === 'km' && t.base ? (t as PublicTravel & { base: { lat: number; lng: number } }) : null;
}

/** O link oferece atendimento em casa? */
export function offersHome(page: PublicPage): boolean {
  if (!page.home_service) return false;
  return page.travel?.mode === 'km' ? kmTravel(page) != null : page.zones.length > 0;
}

/** Expediente no formato do app, a partir das linhas do banco. */
export function pageHours(page: Pick<PublicPage, 'hours'>): Settings['hours'] {
  const out: Settings['hours'] = {};
  for (const h of page.hours) {
    const d: DayHours = { openMin: h.open_min, closeMin: h.close_min };
    if (h.lunch_start_min != null && h.lunch_end_min != null) {
      d.lunchStartMin = h.lunch_start_min;
      d.lunchEndMin = h.lunch_end_min;
    }
    out[h.weekday as Weekday] = d;
  }
  return out;
}

/**
 * Dias que aparecem no link: da antecedência mínima até o limite, só dias abertos.
 * O primeiro só entra se a antecedência ainda deixa algum horário antes de fechar.
 */
export function bookableDays(page: SlotSource): ISODate[] {
  const hours = pageHours(page);
  const out: ISODate[] = [];
  for (let d = page.earliest_date; d <= page.last_date; d = addDays(d, 1)) {
    if (!hours[weekday(d)]) continue;
    if (d === page.earliest_date && !publicSlots({ ...page, busy: [] }, d, 5, 0).length) continue;
    out.push(d);
  }
  return out;
}

/** Horários livres para a cliente, com a mesma regra da agenda da dona. */
export function publicSlots(page: SlotSource, date: ISODate, durationMin: number, travelMin: number): number[] {
  if (durationMin <= 0 || date < page.earliest_date || date > page.last_date) return [];
  const blocks: Block[] = page.busy
    .filter((b) => b.date === date)
    .map((b, i) => ({ id: `busy-${i}`, date: b.date, startMin: b.start_min, endMin: b.end_min }));
  return freeSlots({
    date,
    durationMin,
    place: travelMin > 0 ? 'domicilio' : 'salao',
    travelMin,
    settings: { hours: pageHours(page), slotStepMin: page.slot_step_min, overtimeMin: page.overtime_min },
    appointments: [],
    blocks,
    notBeforeMin: date === page.earliest_date ? page.earliest_min : undefined,
  });
}

/** Só os dígitos, sem o 55 do Brasil (igual ao mimo_phone_key do banco). */
export function phoneKey(text: string): string {
  const d = text.replace(/\D/g, '');
  return d.length >= 12 && d.startsWith('55') ? d.slice(2) : d;
}

export function isValidPhone(text: string): boolean {
  const k = phoneKey(text);
  return k.length === 10 || k.length === 11;
}

/** Máscara enquanto digita: (11) 91234-5678. Aceita colar com +55 na frente. */
export function formatPhone(text: string): string {
  let d = text.replace(/\D/g, '');
  if (/^\s*\+\s*55/.test(text) || (d.length > 11 && d.startsWith('55'))) d = d.slice(2);
  d = d.slice(0, 11);
  if (d.length <= 2) return d.length ? `(${d}` : '';
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}

/** Endereço do link: letras minúsculas, números e hífen (como no banco). */
export function slugify(text: string, typing = false): string {
  const s = text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+/, '')
    .slice(0, 40);
  // enquanto digita, deixa o hífen do fim (a pessoa ainda vai escrever a próxima palavra)
  return typing ? s : s.replace(/-+$/, '');
}

export function isValidSlug(slug: string): boolean {
  return /^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/.test(slug);
}

/** Códigos de erro do request_booking → frase para a cliente. */
export function bookingError(code: string): string {
  const c = code.match(/[a-z_]+/g)?.find((w) => w in ERRORS) ?? '';
  return ERRORS[c] ?? 'Não deu para enviar agora. Confira a internet e tente de novo.';
}

const ERRORS: Record<string, string> = {
  link_indisponivel: 'Este link de agendamento não está aberto agora.',
  nome_invalido: 'Escreva seu nome.',
  telefone_invalido: 'Confira o WhatsApp com DDD.',
  texto_longo: 'O texto ficou longo demais. Resuma um pouco.',
  servico_invalido: 'Um dos serviços mudou. Atualize a página e escolha de novo.',
  sem_domicilio: 'Atendimento em casa não está disponível agora.',
  regiao_invalida: 'Escolha a sua região.',
  endereco_invalido: 'Escreva o endereço com rua, número e bairro.',
  endereco_sem_mapa: 'Calcule o deslocamento antes de pedir o horário.',
  fora_da_area: 'Esse endereço fica fora da área de atendimento em casa. Fale com ela pelo WhatsApp.',
  local_invalido: 'Escolha onde quer ser atendida.',
  horario_indisponivel: 'Esse horário não está mais disponível. Escolha outro.',
  horario_ocupado: 'Alguém acabou de pegar esse horário. Escolha outro.',
  horario_nao_encontrado: 'Não encontramos esse horário.',
  horario_fechado: 'Esse horário não pode mais ser mudado por aqui. Fale com ela pelo WhatsApp.',
  fora_do_prazo: 'Como o sinal já foi pago e falta pouco tempo, a troca precisa ser combinada com ela pelo WhatsApp.',
  sinal_fechado: 'Esse sinal não está mais em aberto. Atualize a página para ver como ficou.',
  falta_a_dona: 'Seu pedido já chegou. Quem confirma agora é a profissional.',
  especial_fechado: 'Os pedidos de horário especial não estão abertos agora.',
  sugestao_invalida: 'Escolha um dia e uma hora que ainda vão chegar, em até um ano.',
  muitas_trocas: 'Você já trocou esse horário várias vezes hoje. Fale com ela pelo WhatsApp.',
  cupom_invalido: 'Não achamos esse cupom. Confira o código.',
  cupom_vencido: 'A validade desse cupom já passou.',
  cupom_esgotado: 'Esse cupom já acabou.',
  cupom_ja_usado: 'Você já usou esse cupom. Tiramos o desconto, e dá para pedir o horário sem ele.',
  cupom_primeira_visita: 'Esse cupom é só para a primeira visita. Tiramos o desconto, e dá para pedir o horário sem ele.',
  muitos_pedidos: 'Você já tem pedidos em aberto. Fale com ela pelo WhatsApp.',
};
