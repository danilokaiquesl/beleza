import { Platform } from 'react-native';

// Tokens do visual "vinho e batom". Cor com função: batom só na ação principal,
// vinho no bloco mais importante da tela e no que está escolhido, verde e
// laranja só em situação (pago, falta confirmar).

const LIGHT = {
  bg: '#FFFFFF',
  surface: '#FFFFFF',
  ground: '#FAF5F5', // fundo atrás dos painéis brancos, no computador
  soft: '#FBF1F1', // blocos de apoio
  ink: '#2A0A14',
  ink2: '#4E2B36',
  muted: '#77555E',
  faint: '#A98A92',
  line: '#EFDCDE',
  lineSoft: '#F6E9EA',
  fill: '#FBF1F1',
  fill2: '#F3DFE0',
  press: '#FDF6F6',
  wine: '#5C0A24',
  wine2: '#7D1232',
  side: '#5C0A24', // menu do computador
  sideOn: '#7B3249',
  onWine: '#FFFFFF',
  onWine2: '#F2C9CE', // texto de apoio sobre o vinho
  lip: '#CF1238',
  onLip: '#FFFFFF',
  lipText: '#B80F31', // vermelho em letra pequena, com contraste no branco
  blush: '#FFC9C4',
  onBlush: '#5C0A24',
  apptBg: '#FBDDDE', // horário confirmado, na agenda do computador
  apptFg: '#5C0A24',
  apptBar: '#B80F31',
  doneBg: '#F1EAEB',
  thead: '#FDF9F9', // cabeçalho de tabela
  tip: '#2A0A14', // etiqueta que aparece com o mouse
  onTip: '#FFFFFF',
  // entrou e saiu, no gráfico do Financeiro: par conferido para daltonismo
  chartIn: '#A3163F',
  chartOut: '#DB7683',
  scrim: 'rgba(42,10,20,0.45)',
  ok: { bg: '#E3F3EA', fg: '#1D6B46' },
  warn: { bg: '#FDEED8', fg: '#8A4B00' },
  info: { bg: '#E9EAF6', fg: '#3D4684' },
  bad: { bg: '#FBE4E4', fg: '#A3162F' },
  neutral: { bg: '#FBF1F1', fg: '#4E2B36' },
};

const DARK: typeof LIGHT = {
  bg: '#17070C',
  surface: '#1F0C13',
  ground: '#13060A',
  soft: '#28101A',
  ink: '#FFF1F0',
  ink2: '#EBD0D4',
  muted: '#CDA9B1',
  faint: '#96727B',
  line: '#43202C',
  lineSoft: '#331722',
  fill: '#28101A',
  fill2: '#43202C',
  press: '#28101A',
  wine: '#6B0F2C',
  wine2: '#8A1A3C',
  side: '#2C0914',
  sideOn: '#4A1C2B',
  onWine: '#FFFFFF',
  onWine2: '#F2C9CE',
  lip: '#D81C44',
  onLip: '#FFFFFF',
  lipText: '#FF8B96',
  blush: '#FFC9C4',
  onBlush: '#5C0A24',
  apptBg: '#5A1F31',
  apptFg: '#FFE3E2',
  apptBar: '#FF8B96',
  doneBg: '#301821',
  thead: '#250F18',
  tip: '#FFF1F0',
  onTip: '#2A0A14',
  chartIn: '#B92448',
  chartOut: '#DB6F88',
  scrim: 'rgba(0,0,0,0.6)',
  ok: { bg: '#12382A', fg: '#8FDCB4' },
  warn: { bg: '#432A10', fg: '#FFC987' },
  info: { bg: '#262A4D', fg: '#BAC2FF' },
  bad: { bg: '#4A1420', fg: '#FFA3AD' },
  neutral: { bg: '#28101A', fg: '#EBD0D4' },
};

export type ThemeChoice = 'claro' | 'escuro' | 'celular';
const THEME_KEY = 'mimo-tema';

/** O tema só muda na web, onde dá para ler a escolha antes de desenhar a tela. */
export const canChooseTheme = Platform.OS === 'web' && typeof window !== 'undefined';

/** Páginas que a cliente abre, com os termos: sempre claras, qualquer que seja o tema da dona. */
const PUBLIC_PATH = /^\/((agendar|meu-horario|vale)\/|(termos|privacidade)\/?$)/;

export function onPublicPage(): boolean {
  return canChooseTheme && PUBLIC_PATH.test(window.location.pathname);
}

export function themeChoice(): ThemeChoice {
  if (!canChooseTheme) return 'claro';
  try {
    const v = window.localStorage.getItem(THEME_KEY);
    return v === 'escuro' || v === 'celular' ? v : 'claro';
  } catch {
    return 'claro';
  }
}

function startsDark(): boolean {
  if (!canChooseTheme || onPublicPage()) return false;
  const c = themeChoice();
  return c === 'escuro' || (c === 'celular' && !!window.matchMedia?.('(prefers-color-scheme: dark)').matches);
}

/** Guarda a escolha e recarrega: as cores entram nos estilos na abertura do app. */
export function chooseTheme(c: ThemeChoice) {
  if (!canChooseTheme) return;
  try {
    window.localStorage.setItem(THEME_KEY, c);
  } catch {
    return;
  }
  window.location.reload();
}

export const isDark = startsDark();
export const C = isDark ? DARK : LIGHT;

if (canChooseTheme && typeof document !== 'undefined') {
  document.documentElement.style.backgroundColor = C.bg;
  if (document.body) document.body.style.backgroundColor = C.bg;
  document.documentElement.style.colorScheme = isDark ? 'dark' : 'light';
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', C.bg);
}

/** Famílias carregadas no _layout. O texto corrido sai de src/ui/Text.tsx. */
export const F = {
  title: 'RedHatDisplay_800ExtraBold',
  title2: 'RedHatDisplay_700Bold',
  text: 'RedHatText_400Regular',
  medium: 'RedHatText_500Medium',
  semi: 'RedHatText_600SemiBold',
  bold: 'RedHatText_700Bold',
} as const;

export const R = { hero: 22, card: 18, btn: 14, input: 14, pill: 14 } as const;

export const HAIR = 1;

export const T = {
  display: { fontFamily: F.title, fontSize: 30, lineHeight: 35, letterSpacing: -0.7, color: C.ink },
  title: { fontFamily: F.title, fontSize: 19, lineHeight: 25, letterSpacing: -0.3, color: C.ink },
  body: { fontSize: 15, lineHeight: 22, color: C.ink },
  sub: { fontSize: 13.5, lineHeight: 19, color: C.muted },
  label: { fontSize: 13.5, fontWeight: '600', color: C.ink2 },
} as const;

export const MAX_W = 560; // na web o app fica numa coluna central
