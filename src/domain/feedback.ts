// Feedback das profissionais sobre o Me Mimei (Ajustes > Enviar feedback).

export type FeedbackKind = 'ideia' | 'problema' | 'elogio';

export interface Feedback {
  id: string;
  kind: FeedbackKind;
  message: string;
  contact: string | null;
  device: string | null;
  resolved: boolean;
  created_at: string;
  business_name: string | null;
  owner_name: string | null;
}

export const FEEDBACK_MAX = 2000;

export const FEEDBACK_KINDS: { value: FeedbackKind; label: string; ask: string; example: string }[] = [
  { value: 'ideia', label: 'Ideia', ask: 'O que você gostaria que tivesse?', example: 'Ex.: queria separar as clientes noivas' },
  { value: 'problema', label: 'Problema', ask: 'O que aconteceu, e em qual tela?', example: 'Ex.: na Agenda, toquei em salvar e nada mudou' },
  { value: 'elogio', label: 'Elogio', ask: 'Do que você gostou?', example: 'Ex.: ficou fácil saber quem chamar no dia' },
];

export const canSend = (message: string) => message.trim().length >= 3;

/** O que dizer quando o envio falha. O texto dela continua na tela. */
export function sendError(message: string | undefined): string {
  if (message?.includes('muitos_envios')) return 'Você já enviou bastante hoje. Tente de novo amanhã, o seu texto continua aqui.';
  if (message?.includes('sem_login')) return 'Entre na sua conta de novo para enviar.';
  return 'Não deu para enviar. Confira a internet e tente de novo, o seu texto continua aqui.';
}

/** "iPhone · Safari": o suficiente para repetir um problema, sem identificar o aparelho. */
export function deviceName(userAgent: string, touchPoints = 0): string {
  const ua = userAgent;
  // o iPad se apresenta como Mac, mas tem tela de toque
  const ipad = /iPad/.test(ua) || (/Macintosh/.test(ua) && touchPoints > 1);
  const where = ipad ? 'iPad' : /iPhone/.test(ua) ? 'iPhone' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows' : /Macintosh/.test(ua) ? 'Mac' : 'Outro aparelho';
  const browser = /EdgA?\/|EdgiOS/.test(ua) ? 'Edge' : /SamsungBrowser/.test(ua) ? 'Samsung' : /Firefox|FxiOS/.test(ua) ? 'Firefox' : /Chrome|CriOS/.test(ua) ? 'Chrome' : /Safari/.test(ua) ? 'Safari' : '';
  return browser ? `${where} · ${browser}` : where;
}

export function replyMessage(f: Pick<Feedback, 'owner_name' | 'message'>): string {
  const first = f.owner_name?.trim().split(' ')[0];
  const quote = f.message.length > 140 ? `${f.message.slice(0, 140).trim()}…` : f.message;
  return `Oi${first ? `, ${first}` : ''}! Aqui é do Me Mimei. Recebi o seu recado: “${quote}”\n\n`;
}
