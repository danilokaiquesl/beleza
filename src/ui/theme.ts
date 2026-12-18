// Tokens do visual "minimalista sofisticado": linho, areia e café profundo,
// serifada (Bodoni Moda) nos títulos e sem serifa do sistema no resto.
export const C = {
  bg: '#F5F0EA', // linho
  surface: '#FBF8F4', // porcelana
  ink: '#2B1F19', // café profundo (no lugar do preto)
  ink2: '#4D3F36',
  muted: '#85776A',
  faint: '#B5A797',
  line: '#E2D7CA', // linha fina de areia
  lineSoft: '#ECE4DA',
  fill: '#EFE7DD', // areia clara
  fill2: '#E7DCCF', // areia
  press: '#F3ECE3', // fundo da linha ao tocar
  rose: '#A3835A', // champanhe: só logo, avisos e estrelas
  ok: { bg: '#E8ECE2', fg: '#4D6A45' },
  warn: { bg: '#F3E8D5', fg: '#83601F' },
  info: { bg: '#E6E8EC', fg: '#495870' },
  bad: { bg: '#F4E3DD', fg: '#9A4030' },
  neutral: { bg: '#EFE7DD', fg: '#4D3F36' },
} as const;

/** Famílias. A serifada é carregada no _layout; o texto corrido usa a do sistema. */
export const F = {
  serif: 'BodoniModa_500Medium',
  serifItalic: 'BodoniModa_500Medium_Italic',
} as const;

// Cantos discretos nos blocos, pílula só no que se toca.
export const R = { card: 10, btn: 999, input: 8, pill: 999 } as const;

/** Linha fina: 1 px na web, a mais fina possível no aparelho. */
export const HAIR = 1;

export const T = {
  display: { fontFamily: F.serif, fontSize: 32, lineHeight: 38, letterSpacing: -0.3, color: C.ink },
  title: { fontFamily: F.serif, fontSize: 20, lineHeight: 26, letterSpacing: -0.1, color: C.ink },
  body: { fontSize: 15, lineHeight: 21, color: C.ink },
  sub: { fontSize: 13, lineHeight: 19, color: C.muted },
  label: { fontSize: 13, fontWeight: '500', letterSpacing: 0.1, color: C.ink2 },
} as const;

export const MAX_W = 560; // na web o app fica numa coluna central

// Espaço extra embaixo das barras com botão na web. Era para o selo do Netlify
// grátis; no Cloudflare Pages não tem selo, então fica zerado.
export const WEB_BADGE_SPACE = 0;
