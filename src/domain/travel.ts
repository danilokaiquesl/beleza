import type { Cents } from './types';

// Deslocamento a domicílio cobrado por km: a dona diz quanto vale o km, a
// taxa mínima, se cobra ida e volta e até onde vai. O link calcula a distância
// do espaço até o endereço da cliente e mostra a taxa antes do pedido.
// O banco (supabase/migrations/0007) refaz as mesmas contas: mudou aqui,
// muda lá também (mimo_km_fee, mimo_km_travel_min, mimo_plausible_km).

export interface LatLng {
  lat: number;
  lng: number;
}

export interface KmRule {
  /** Valor de cada km rodado. */
  perKmCents: Cents;
  /** Taxa mínima, para corridas curtas. */
  minFeeCents: Cents;
  /** Cobra a volta também (como um Uber de ida e outro de volta). */
  roundTrip: boolean;
  /** Distância máxima atendida, em km (só a ida). */
  maxKm: number;
}

/** Distância em linha reta (fórmula de haversine), em km. */
export function straightKm(a: LatLng, b: LatLng): number {
  const R = 6371;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Quanto a rua costuma ser maior que a linha reta, quando não deu para traçar a rota. */
export const ROAD_FACTOR = 1.3;
/** Rota mais longa que isso vezes a linha reta é desconfiada: usa o teto. */
export const MAX_ROAD_FACTOR = 2.5;

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

/**
 * Km da ida que vale para a taxa. Usa a rota de carro quando tem (fica entre a
 * linha reta e 2,5× ela); sem rota, a linha reta × 1,3. Uma casa decimal.
 */
export function billableKm(straight: number, road?: number | null): number {
  const s = Math.max(0, straight);
  if (road == null || !Number.isFinite(road) || road <= 0) return round1(s * ROAD_FACTOR);
  return round1(Math.min(Math.max(road, s), s * MAX_ROAD_FACTOR));
}

/** Taxa de deslocamento para a distância (só a ida): arredonda para cima no real. */
export function kmFeeCents(km: number, rule: KmRule): Cents {
  // em décimos de km e centavos, só com inteiros (igual ao banco)
  const tenths = Math.round(Math.max(0, km) * 10) * (rule.roundTrip ? 2 : 1);
  const raw = Math.ceil((tenths * rule.perKmCents) / 1000) * 100;
  return Math.max(rule.minFeeCents, raw);
}

/**
 * Tempo de ida para a agenda: 10 min para sair e estacionar + 2 min por km
 * (uns 30 km/h na cidade), arredondado para cima de 5 em 5. A volta conta igual.
 */
export function kmTravelMin(km: number): number {
  const tenths = Math.round(Math.max(0, km) * 10);
  return Math.min(240, Math.ceil((100 + tenths * 2) / 50) * 5);
}

/** "7,4 km" */
export function formatKm(km: number): string {
  return `${round1(km).toLocaleString('pt-BR', { minimumFractionDigits: km < 10 ? 1 : 0, maximumFractionDigits: 1 })} km`;
}

// ------------------------------------------------------------ endereço da cliente

export interface HomeAddress {
  cep: string;
  street: string;
  number: string;
  complement: string;
  district: string;
  city: string;
  uf: string;
}

export const EMPTY_ADDRESS: HomeAddress = { cep: '', street: '', number: '', complement: '', district: '', city: '', uf: '' };

/** Máscara do CEP enquanto digita: 01310-100. */
export function formatCep(text: string): string {
  const d = text.replace(/\D/g, '').slice(0, 8);
  return d.length > 5 ? `${d.slice(0, 5)}-${d.slice(5)}` : d;
}

export function cepDigits(text: string): string {
  return text.replace(/\D/g, '');
}

/** O que falta no endereço, numa frase, ou null se está completo. */
export function addressProblem(a: HomeAddress): string | null {
  if (cepDigits(a.cep).length !== 8) return 'Coloque o CEP com 8 números.';
  if (a.street.trim().length < 3) return 'Escreva a rua.';
  if (!a.number.trim()) return 'Escreva o número (ou "s/n").';
  if (a.district.trim().length < 2) return 'Escreva o bairro.';
  if (a.city.trim().length < 2) return 'Escreva a cidade.';
  if (!/^[A-Za-z]{2}$/.test(a.uf.trim())) return 'Escreva o estado (UF), ex.: SP.';
  return null;
}

/** "Rua Augusta, 120 - ap 32, Consolação, São Paulo/SP, 01305-000" */
export function formatAddress(a: HomeAddress): string {
  const comp = a.complement.trim() ? ` - ${a.complement.trim()}` : '';
  return `${a.street.trim()}, ${a.number.trim()}${comp}, ${a.district.trim()}, ${a.city.trim()}/${a.uf.trim().toUpperCase()}, ${formatCep(a.cep)}`;
}

/** Chave para saber se o endereço mudou depois do cálculo (o complemento não muda a distância). */
export function addressKey(a: HomeAddress): string {
  return [cepDigits(a.cep), a.street, a.number, a.district, a.city, a.uf].map((x) => x.trim().toLowerCase()).join('|');
}
