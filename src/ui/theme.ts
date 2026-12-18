
// Tokens do visual v2 "pro" do protótipo.
export const C = {
  bg: '#F7F7F5',
  surface: '#FFFFFF',
  ink: '#121212',
  ink2: '#3A3733',
  muted: '#6B6762',
  faint: '#A39E97',
  line: '#E9E7E3',
  lineSoft: '#F0EEEB',
  fill: '#F3F2EF',
  fill2: '#EFEDEA',
  rose: '#C8553F', // só logo, avisos e estrelas
  ok: { bg: '#EAF4EE', fg: '#17663F' },
  warn: { bg: '#FBF0DC', fg: '#7D5200' },
  info: { bg: '#EBF0F8', fg: '#28508F' },
  bad: { bg: '#FBECE9', fg: '#A1342A' },
  neutral: { bg: '#F3F2EF', fg: '#3A3733' },
} as const;

export const R = { card: 16, btn: 12, pill: 999 } as const;

export const T = {
  display: { fontSize: 28, lineHeight: 31, fontWeight: '600', letterSpacing: -0.8, color: C.ink },
  title: { fontSize: 17, lineHeight: 22, fontWeight: '600', letterSpacing: -0.25, color: C.ink },
  body: { fontSize: 15, lineHeight: 20, color: C.ink },
  sub: { fontSize: 13, lineHeight: 18, color: C.muted },
  label: { fontSize: 13, fontWeight: '500', color: C.ink2 },
} as const;

export const MAX_W = 560; // na web o app fica numa coluna central

// Espaço extra embaixo das barras com botão na web. Era para o selo do Netlify
// grátis; no Cloudflare Pages não tem selo, então fica zerado.
export const WEB_BADGE_SPACE = 0;
