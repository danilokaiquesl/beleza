import { cepDigits, type HomeAddress, type LatLng } from '@/domain/travel';

// Mapas grátis e sem chave, chamados só quando a pessoa toca num botão:
// - ViaCEP: preenche rua, bairro e cidade pelo CEP.
// - Nominatim (OpenStreetMap): acha o ponto no mapa de um endereço.
//   Regra de uso: no máximo 1 busca por segundo e nada de busca a cada letra.
// - OSRM (servidor de demonstração do projeto): distância de carro.
// Se o volume crescer, dá para trocar estes três por um serviço pago aqui só.

const TIMEOUT_MS = 8000;

async function getJson<T>(url: string): Promise<T> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const r = await fetch(url, { signal: ctrl.signal, headers: { Accept: 'application/json', 'Accept-Language': 'pt-BR' } });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return (await r.json()) as T;
  } finally {
    clearTimeout(t);
  }
}

/** Rua, bairro, cidade e UF pelo CEP. null se o CEP não existe. */
export async function lookupCep(cep: string): Promise<Pick<HomeAddress, 'street' | 'district' | 'city' | 'uf'> | null> {
  const d = cepDigits(cep);
  if (d.length !== 8) return null;
  const r = await getJson<{ erro?: unknown; logradouro?: string; bairro?: string; localidade?: string; uf?: string }>(
    `https://viacep.com.br/ws/${d}/json/`,
  );
  if (r.erro) return null;
  return { street: r.logradouro ?? '', district: r.bairro ?? '', city: r.localidade ?? '', uf: r.uf ?? '' };
}

interface NominatimHit {
  lat: string;
  lon: string;
  display_name: string;
}

export interface Place extends LatLng {
  label: string;
}

let lastSearch = 0;
async function nominatim(params: Record<string, string>): Promise<Place | null> {
  // respeita 1 busca por segundo
  const wait = lastSearch + 1100 - Date.now();
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  lastSearch = Date.now();
  const q = new URLSearchParams({ format: 'jsonv2', limit: '1', countrycodes: 'br', ...params });
  const hits = await getJson<NominatimHit[]>(`https://nominatim.openstreetmap.org/search?${q}`);
  const h = hits[0];
  if (!h) return null;
  const lat = Number(h.lat);
  const lng = Number(h.lon);
  return Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng, label: h.display_name } : null;
}

/**
 * Ponto no mapa do endereço da cliente. Tenta com número, depois só a rua, e
 * por último o CEP. O OpenStreetMap nem sempre tem o número das casas; a rua já
 * basta para a taxa.
 */
export async function geocodeAddress(a: HomeAddress): Promise<Place | null> {
  const city = a.city.trim();
  const state = a.uf.trim();
  const street = a.street.trim();
  const num = a.number.trim().replace(/^s\/?n$/i, '');
  const tries: Record<string, string>[] = [];
  if (num) tries.push({ street: `${num} ${street}`, city, state, country: 'Brasil' });
  tries.push({ street, city, state, country: 'Brasil' });
  tries.push({ q: `${street}, ${a.district.trim()}, ${city}, ${state}` });
  tries.push({ postalcode: cepDigits(a.cep), country: 'Brasil' });
  for (const t of tries) {
    const p = await nominatim(t);
    if (p) return p;
  }
  return null;
}

/** Ponto no mapa de um endereço escrito livre (ex.: o do espaço). */
export async function geocodeText(text: string): Promise<Place | null> {
  const q = text.trim();
  if (q.length < 5) return null;
  return nominatim({ q });
}

/** Distância de carro em km, ou null se não deu para traçar a rota. */
export async function drivingKm(from: LatLng, to: LatLng): Promise<number | null> {
  try {
    const r = await getJson<{ code: string; routes?: { distance: number }[] }>(
      `https://router.project-osrm.org/route/v1/driving/${from.lng},${from.lat};${to.lng},${to.lat}?overview=false`,
    );
    const m = r.code === 'Ok' ? r.routes?.[0]?.distance : undefined;
    return m != null && m > 0 ? m / 1000 : null;
  } catch {
    return null;
  }
}
