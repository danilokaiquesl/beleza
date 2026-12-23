import { whatsappDigits } from './clients';
import { formatPhone } from './publicBooking';
import type { Client } from './types';

// Trazer clientes dos contatos do celular. Tudo aqui roda no aparelho: só quem
// ela marcar vira cliente, o resto da agenda é descartado.

/** Um contato como veio do celular ou do arquivo .vcf. */
export interface RawContact {
  name: string;
  phones: string[];
}

export type CandidateStatus = 'nova' | 'cliente' | 'inativa' | 'sem_ddd' | 'sem_telefone';

export interface Candidate {
  key: string;
  name: string;
  /** telefones válidos, já formatados; o primeiro é o sugerido (celular na frente) */
  phones: string[];
  status: CandidateStatus;
}

/** Celular brasileiro (com DDD) sem o 9 na frente ganha o 9: contato salvo antes de 2016. */
function withNinth(d: string): string {
  return d.length === 10 && /[6-9]/.test(d[2]) ? `${d.slice(0, 2)}9${d.slice(2)}` : d;
}

/**
 * Arruma um telefone salvo de qualquer jeito: +55, 0 e operadora na frente
 * (0 15 11 9...), sem DDD (usa `ddd`) ou de outro país (fica com o +).
 */
export function normalizePhone(raw: string, ddd = ''): { phone: string } | { missing: 'ddd' | 'numero' } {
  const text = raw.replace(/^tel:/i, '').split(/[;,]/)[0];
  const intl = /^\s*(\+|00)/.test(text);
  let d = text.replace(/\D/g, '');
  if (/^\s*00/.test(text)) d = d.slice(2);
  if (intl && !d.startsWith('55')) return d.length >= 8 && d.length <= 15 ? { phone: `+${d}` } : { missing: 'numero' };
  if (intl || (d.length >= 12 && d.startsWith('55'))) d = d.slice(2);
  // chamada a distância: 0 + DDD, ou 0 + operadora (2 dígitos) + DDD
  if (d.startsWith('0') && !d.startsWith('0800')) d = d.length >= 13 ? d.slice(3) : d.slice(1);
  if ((d.length === 9 && d[0] === '9') || (d.length === 8 && /[2-9]/.test(d[0]))) {
    if (!/^[1-9][1-9]$/.test(ddd)) return { missing: 'ddd' };
    d = ddd + d;
  }
  d = withNinth(d);
  const ok = /^[1-9][1-9](9\d{8}|[2-5]\d{7})$/.test(d);
  return ok ? { phone: formatPhone(d) } : { missing: 'numero' };
}

/** A mesma pessoa em formatos diferentes dá a mesma chave. */
export function phoneKey(phone: string): string {
  const n = normalizePhone(phone);
  if ('phone' in n) return whatsappDigits(n.phone);
  return phone.replace(/\D/g, '');
}

/** DDD do WhatsApp do espaço, para completar contatos salvos sem DDD. */
export function dddOf(phone?: string): string {
  const n = phone ? normalizePhone(phone) : null;
  return n && 'phone' in n && n.phone.startsWith('(') ? n.phone.slice(1, 3) : '';
}

/** Prepara a lista para ela escolher: junta repetidos e diz quem já é cliente. */
export function buildCandidates(raw: RawContact[], clients: Client[], ddd = ''): Candidate[] {
  const known = new Map(clients.map((c) => [phoneKey(c.phone), c]));
  const taken = new Set<string>();
  const out: Candidate[] = [];
  raw.forEach((r, i) => {
    const name = r.name.trim().replace(/\s+/g, ' ');
    const phones: string[] = [];
    const keys: string[] = [];
    let noDdd = false;
    for (const p of r.phones) {
      const n = normalizePhone(p, ddd);
      if ('missing' in n) {
        noDdd ||= n.missing === 'ddd';
        continue;
      }
      const k = whatsappDigits(n.phone);
      if (keys.includes(k)) continue;
      keys.push(k);
      phones.push(n.phone);
    }
    if (!phones.length) {
      if (name) out.push({ key: `x${i}`, name, phones, status: noDdd ? 'sem_ddd' : 'sem_telefone' });
      return;
    }
    // o mesmo número em dois contatos (chip e conta Google, por exemplo) aparece uma vez
    const fresh = phones.filter((_, j) => !taken.has(keys[j]));
    if (!fresh.length) return;
    keys.forEach((k) => taken.add(k));
    const owner = keys.map((k) => known.get(k)).find(Boolean);
    fresh.sort((a, b) => Number(isMobile(b)) - Number(isMobile(a)));
    out.push({
      key: whatsappDigits(fresh[0]),
      name: name || fresh[0],
      phones: fresh,
      status: owner ? (owner.active ? 'cliente' : 'inativa') : 'nova',
    });
  });
  return out.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
}

function isMobile(phone: string): boolean {
  return phone.startsWith('+') || phone.replace(/\D/g, '').length === 11;
}

/** Nome sem acento e em minúsculas, para a busca. */
export function searchable(text: string): string {
  return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

// ---- arquivo .vcf (vCard 2.1, 3.0 e 4.0) ----

function decodeQP(text: string): string {
  const bytes: number[] = [];
  for (let i = 0; i < text.length; i++) {
    const hex = text[i] === '=' ? text.slice(i + 1, i + 3) : '';
    if (/^[0-9a-f]{2}$/i.test(hex)) {
      bytes.push(parseInt(hex, 16));
      i += 2;
    } else {
      bytes.push(...new TextEncoder().encode(text[i]));
    }
  }
  return new TextDecoder().decode(new Uint8Array(bytes));
}

/** Separa nos ; que não estão escapados (sem lookbehind: Safari antigo não abre). */
const parts = (v: string) => (v.match(/(\\.|[^;\\])+|;/g) ?? []).reduce<string[]>((a, x) => (x === ';' ? [...a, ''] : [...a.slice(0, -1), x]), ['']);

const unescape = (v: string) => v.replace(/\\n/gi, ' ').replace(/\\([\\,;:])/g, '$1');

/** Lê só o nome e os telefones; foto, e-mail, endereço e notas são ignorados. */
export function parseVCards(text: string): RawContact[] {
  const lines = text
    .replace(/^\uFEFF/, '')
    .replace(/\r\n?/g, '\n')
    .replace(/\n[ \t]/g, '') // linha comprida continua na de baixo
    .split('\n');
  const out: RawContact[] = [];
  let cur: { fn: string; n: string; org: string; phones: string[] } | null = null;
  for (let i = 0; i < lines.length; i++) {
    let line = lines[i];
    const colon = line.indexOf(':');
    if (colon < 0) continue;
    const [prop, ...params] = line.slice(0, colon).split(';');
    const qp = params.some((p) => /^(ENCODING=)?QUOTED-PRINTABLE$/i.test(p));
    if (qp) while (line.endsWith('=') && i + 1 < lines.length) line = line.slice(0, -1) + lines[++i];
    const rawValue = line.slice(colon + 1).trim();
    const value = qp ? decodeQP(rawValue) : rawValue;
    const field = prop.replace(/^.*\./, '').trim().toUpperCase(); // "item1.TEL"
    if (field === 'BEGIN') cur = { fn: '', n: '', org: '', phones: [] };
    else if (!cur) continue;
    else if (field === 'FN') cur.fn ||= unescape(value).trim();
    else if (field === 'N') {
      // sobrenome;nome;do meio;prefixo;sufixo
      const [last = '', first = '', middle = ''] = parts(value).map(unescape);
      cur.n = [first, middle, last].map((x) => x.trim()).filter(Boolean).join(' ');
    } else if (field === 'ORG') cur.org = parts(value).map(unescape).join(' ').trim();
    else if (field === 'TEL') cur.phones.push(value);
    else if (field === 'END') {
      out.push({ name: cur.fn || cur.n || cur.org, phones: cur.phones });
      cur = null;
    }
  }
  return out;
}
