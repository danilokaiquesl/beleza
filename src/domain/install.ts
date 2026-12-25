// Pôr o Me Mimei na tela inicial. Cada navegador tem um caminho: a maioria dos
// do Android deixa o app abrir a instalação com um botão; o iPhone nunca deixa,
// então ali é passo a passo.

export type InstallWay =
  | 'botao' // o navegador entregou a instalação: um toque
  | 'safari'
  | 'iphone' // Chrome e outros navegadores do iPhone
  | 'android' // pelo menu do navegador
  | 'fora'; // aberto dentro do Instagram, WhatsApp etc., que não instalam

export interface InstallSituation {
  phone: 'iphone' | 'android' | 'outro';
  ua: string;
  /** já está aberto como app, pelo ícone */
  standalone: boolean;
  /** o navegador ofereceu a instalação por botão */
  canPrompt: boolean;
}

const INSIDE_APP = /Instagram|FBAN|FBAV|FB_IAB|WhatsApp|musical_ly|TikTok|; wv\)/i;

/** O caminho neste aparelho, ou null quando não há o que instalar (computador ou já no app). */
export function installWay({ phone, ua, standalone, canPrompt }: InstallSituation): InstallWay | null {
  if (standalone || phone === 'outro') return null;
  if (canPrompt) return 'botao';
  // no iPhone, a janela de dentro de outro app não se apresenta como Safari
  if (INSIDE_APP.test(ua) || (phone === 'iphone' && !/Safari\//.test(ua))) return 'fora';
  if (phone === 'android') return 'android';
  return /CriOS|FxiOS|EdgiOS|OPiOS|OPT\/|GSA\/|DuckDuckGo|Brave/.test(ua) ? 'iphone' : 'safari';
}

/**
 * Convidar sem ela pedir? No Chrome e parentes do Android, sem a oferta do
 * navegador o app costuma já estar instalado (ou é cedo demais): não insiste.
 */
export function shouldInvite(way: InstallWay | null, ua: string): boolean {
  if (way === 'android') return /Firefox|SamsungBrowser/.test(ua);
  return way !== null;
}

export interface InstallStep {
  text: string;
  hint?: string;
  icon?: 'share' | 'plus' | 'check' | 'menu' | 'link';
}

const ADD_IPHONE: InstallStep[] = [
  { icon: 'plus', text: 'Role a lista e toque em “Adicionar à Tela de Início”' },
  { icon: 'check', text: 'Toque em “Adicionar”', hint: 'Se aparecer “Abrir como App da Web”, deixe ligado.' },
];

export const INSTALL_STEPS: Record<Exclude<InstallWay, 'botao'>, InstallStep[]> = {
  safari: [{ icon: 'share', text: 'Toque em “Compartilhar”', hint: 'Não achou? Abra antes o menu ao lado do endereço.' }, ...ADD_IPHONE],
  iphone: [{ icon: 'share', text: 'Toque em “Compartilhar”', hint: 'Fica ao lado do endereço ou no menu do navegador.' }, ...ADD_IPHONE],
  android: [
    { icon: 'menu', text: 'Abra o menu do navegador', hint: 'São três pontinhos ou três risquinhos.' },
    { icon: 'plus', text: 'Toque em “Instalar” ou “Adicionar à tela inicial”', hint: 'No Samsung Internet, é “Adicionar página a”.' },
    { icon: 'check', text: 'Confirme e procure o ícone na tela inicial' },
  ],
  fora: [
    { icon: 'link', text: 'Copie o endereço do Me Mimei' },
    { icon: 'share', text: 'Cole no navegador do celular', hint: 'Safari no iPhone, Chrome no Android.' },
    { icon: 'plus', text: 'Entre na sua conta e toque em “Instalar” no aviso' },
  ],
};
