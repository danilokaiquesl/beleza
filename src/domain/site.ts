import { hhmm } from './dates';
import type { PublicPage } from './publicBooking';

// O link de agendamento como site da profissional (migração 0014): capa, foto,
// cor, letra, sobre e redes sociais.

export type SiteFont = 'moderna' | 'classica' | 'assinatura';
export type Social = 'instagram' | 'tiktok' | 'facebook' | 'youtube' | 'website';
export const SOCIALS: Social[] = ['instagram', 'tiktok', 'facebook', 'youtube', 'website'];

/** O que ela edita. */
export interface SiteFields extends Record<Social, string | null> {
  color: string | null;
  font: SiteFont;
  bio: string | null;
  cover_path: string | null;
  avatar_path: string | null;
  show_whatsapp: boolean;
  /** mensagem do botão de WhatsApp; null = a padrão, sem o campo = banco sem a migração 0017 */
  whatsapp_text?: string | null;
  show_hours: boolean;
}

/** O que a página da cliente recebe (booking_site). */
export interface PublicSite extends Omit<SiteFields, 'show_whatsapp'> {
  whatsapp: string | null;
}

export const EMPTY_SITE: SiteFields = {
  color: null,
  font: 'moderna',
  bio: null,
  cover_path: null,
  avatar_path: null,
  instagram: null,
  tiktok: null,
  facebook: null,
  youtube: null,
  website: null,
  show_whatsapp: false,
  show_hours: true,
};

export const SITE_COLORS: { name: string; color: string | null }[] = [
  { name: 'Batom', color: null },
  { name: 'Rosé', color: '#E8A0B4' },
  { name: 'Nude', color: '#C9A48F' },
  { name: 'Terracota', color: '#B5603C' },
  { name: 'Café', color: '#5B3A2E' },
  { name: 'Lavanda', color: '#8E7CC3' },
  { name: 'Menta', color: '#5FA88E' },
  { name: 'Azul', color: '#2F5D8C' },
  { name: 'Preto', color: '#1F1B1C' },
];

/**
 * A página de apresentação só entra quando há o que apresentar. Só com a cor (ou
 * sem nada), o link continua abrindo direto no agendamento.
 */
export function hasHome(site: PublicSite | null): site is PublicSite {
  return !!site && !!(site.cover_path || site.avatar_path || site.bio || SOCIALS.some((k) => site[k]));
}

export const WHATSAPP_TEXT_MAX = 300;

/** A mensagem que já vem escrita quando ela não escolheu outra. */
export function defaultWhatsappText(owner?: string | null): string {
  // sem o nome dela, só "Oi!": a primeira palavra do espaço pode ser "Espaço"
  const first = owner?.trim().split(/\s+/)[0];
  return `Oi${first ? `, ${first}` : ''}! Vi sua página e queria tirar uma dúvida.`;
}

/** O que vai para o banco: vazia ou igual à padrão, fica null e acompanha o nome dela. */
export function whatsappTextToSave(text: string | null | undefined, owner?: string | null): string | null {
  const t = text?.trim();
  return t && t !== defaultWhatsappText(owner) ? t : null;
}

const HOSTS: Partial<Record<Social, RegExp>> = {
  instagram: /^(?:https?:\/\/)?(?:www\.|m\.)?instagram\.com\//i,
  tiktok: /^(?:https?:\/\/)?(?:www\.|m\.)?tiktok\.com\//i,
  facebook: /^(?:https?:\/\/)?(?:www\.|m\.|pt-br\.|web\.)?(?:facebook|fb)\.com\//i,
  youtube: /^(?:https?:\/\/)?(?:www\.|m\.)?youtube\.com\//i,
};

/**
 * Lê o que ela digitou ou colou (@nome, nome ou endereço do perfil) e devolve o que
 * vai para o banco. null = não deu para entender. As regras são as da migração 0014.
 */
export function readSocial(kind: Social, text: string): string | null {
  const t = text.trim();
  if (kind === 'website') {
    const url = /^https?:\/\//i.test(t) ? t.replace(/^https?/i, (p) => p.toLowerCase()) : `https://${t}`;
    return /^https?:\/\/[^\s"<>/?#@:]+\.[a-z]{2,}(?::\d+)?(?:[/?#][^\s"<>]*)?$/i.test(url) && url.length <= 200 ? url : null;
  }
  const rest = t.replace(HOSTS[kind]!, '');
  if (kind === 'facebook') {
    const id = /^profile\.php\?(?:.*&)?id=(\d{5,20})/.exec(rest);
    if (id) return `profile.php?id=${id[1]}`;
  }
  const path = rest.split(/[?#]/)[0].replace(/\/+$/, '');
  if (kind === 'youtube') {
    const long = /^(channel\/[\w-]{10,40}|c\/[\w.-]{1,60})(?:\/|$)/.exec(path);
    if (long) return long[1];
  }
  const name = path.split('/')[0].replace(/^@/, '');
  if (kind === 'instagram') return /^[\w.]{1,30}$/.test(name) && !/^(p|reel|reels|stories|explore)$/.test(name) ? name : null;
  if (kind === 'tiktok') return /^[\w.]{2,24}$/.test(name) ? name : null;
  if (kind === 'youtube') return /^[\w.-]{3,30}$/.test(name) ? `@${name}` : null;
  return /^[A-Za-z0-9.-]{2,60}$/.test(name) ? name : null;
}

const BASE = { instagram: 'https://www.instagram.com/', tiktok: 'https://www.tiktok.com/@', facebook: 'https://www.facebook.com/', youtube: 'https://www.youtube.com/' };

export function socialUrl(kind: Social, value: string): string {
  return kind === 'website' ? value : BASE[kind] + value;
}

const NAMES: Record<Social, string> = { instagram: 'Instagram', tiktok: 'TikTok', facebook: 'Facebook', youtube: 'YouTube', website: 'Site' };
export const socialName = (kind: Social) => NAMES[kind];

/** Como aparece no botão: @nome, ou o endereço sem o "https://". */
export function socialLabel(kind: Social, value: string): string {
  if (kind === 'instagram' || kind === 'tiktok') return `@${value}`;
  if (kind === 'youtube' && value.startsWith('@')) return value;
  if (kind === 'website') return value.replace(/^https?:\/\/(www\.)?/, '').split(/[/?#]/)[0];
  return NAMES[kind];
}

const DAYS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];

/** Expediente em poucas linhas: dias seguidos com o mesmo horário ficam juntos. */
export function hoursLines(hours: PublicPage['hours']): { days: string; time: string }[] {
  const time = (wd: number) => {
    const h = hours.find((x) => x.weekday === wd);
    return h ? `${hhmm(h.open_min)} às ${hhmm(h.close_min)}` : null;
  };
  const out: { from: number; to: number; time: string }[] = [];
  [1, 2, 3, 4, 5, 6, 0].forEach((wd, i) => {
    const t = time(wd);
    if (!t) return;
    const last = out[out.length - 1];
    if (last && last.to === i - 1 && last.time === t) last.to = i;
    else out.push({ from: i, to: i, time: t });
  });
  const name = (i: number) => DAYS[(i + 1) % 7];
  return out.map(({ from, to, time: t }) => {
    const days = from === to ? name(from) : `${name(from)} ${to === from + 1 ? 'e' : 'a'} ${name(to)}`;
    return { days: days[0].toUpperCase() + days.slice(1), time: t };
  });
}
