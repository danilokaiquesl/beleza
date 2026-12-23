// Desenho dos stories (1080×1920) num <canvas> do navegador. O Mimo hoje roda
// como site instalado no celular, então a imagem é feita na web; no app nativo
// as telas avisam que essa parte é só na versão web por enquanto.

import type { DaySlots, PriceLine, StoryTheme } from '@/domain/stories';
import { dayName, storyHour } from '@/domain/stories';
import { dayMonth } from '@/domain/dates';

export const W = 1080;
export const H = 1920;

// Fontes carregadas pelo expo-font (ver useStoryFonts)
export const SERIF = 'InstrumentSerif_400Regular';
export const SERIF_I = 'InstrumentSerif_400Regular_Italic';
export const SCRIPT = 'GreatVibes_400Regular';

/** Cores da marca da Milena (as mesmas das telas da cliente do protótipo). */
export const BRAND = { ink: '#1A1416', nude: '#E3B9A6', cream: '#F6EDE6', blush: '#F3DCD3' };

export interface Photo {
  img: HTMLImageElement;
  /** -1 a 1: quanto sobe/desce o recorte */
  shiftY: number;
  /** 1 = cobre o espaço; acima disso, aproxima */
  zoom: number;
}

type Ctx = CanvasRenderingContext2D;

function font(size: number, family: string) {
  return `${Math.round(size)}px "${family}", Georgia, serif`;
}

function cover(ctx: Ctx, p: Photo, x: number, y: number, w: number, h: number) {
  const { img } = p;
  const scale = Math.max(w / img.naturalWidth, h / img.naturalHeight) * Math.max(1, p.zoom);
  const dw = img.naturalWidth * scale;
  const dh = img.naturalHeight * scale;
  const dx = x + (w - dw) / 2;
  const dy = y + (h - dh) / 2 + ((dh - h) / 2) * Math.max(-1, Math.min(1, p.shiftY));
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.drawImage(img, dx, dy, dw, dh);
  ctx.restore();
}

/** Quebra o texto em linhas que cabem na largura. */
function wrap(ctx: Ctx, text: string, maxW: number): string[] {
  const out: string[] = [];
  for (const para of text.split('\n')) {
    let line = '';
    for (const word of para.split(/\s+/).filter(Boolean)) {
      const test = line ? `${line} ${word}` : word;
      if (ctx.measureText(test).width > maxW && line) {
        out.push(line);
        line = word;
      } else line = test;
    }
    out.push(line);
  }
  return out;
}

/** Como wrap, mas deixa as linhas com larguras parecidas (sem palavra sozinha embaixo). */
function wrapEven(ctx: Ctx, text: string, maxW: number): string[] {
  const first = wrap(ctx, text, maxW);
  if (first.length < 2) return first;
  let lo = maxW / first.length;
  let hi = maxW;
  for (let i = 0; i < 12; i++) {
    const mid = (lo + hi) / 2;
    if (wrap(ctx, text, mid).length > first.length) lo = mid;
    else hi = mid;
  }
  return wrap(ctx, text, hi);
}

/** Linhas de horários "13h | 14h | 16h" que cabem na largura, divididas por igual. */
function wrapSlots(ctx: Ctx, slots: string[], maxW: number): string[] {
  for (let n = 1; n <= slots.length; n++) {
    const per = Math.ceil(slots.length / n);
    const lines: string[] = [];
    for (let i = 0; i < slots.length; i += per) lines.push(slots.slice(i, i + per).join(' | '));
    if (lines.every((l) => ctx.measureText(l).width <= maxW)) return lines;
  }
  return slots;
}

function sparkle(ctx: Ctx, x: number, y: number, r: number, color: string) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.quadraticCurveTo(x, y, x, y + r);
  ctx.quadraticCurveTo(x, y, x - r, y);
  ctx.quadraticCurveTo(x, y, x, y - r);
  ctx.fill();
  ctx.restore();
}

function heart(ctx: Ctx, x: number, y: number, s: number, color: string, rot = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, s * 0.35);
  ctx.bezierCurveTo(-s * 0.9, -s * 0.25, -s * 0.45, -s * 0.95, 0, -s * 0.45);
  ctx.bezierCurveTo(s * 0.45, -s * 0.95, s * 0.9, -s * 0.25, 0, s * 0.35);
  ctx.fill();
  ctx.restore();
}

/** Raminho de azevinho: folhas verdes e frutinhas vermelhas. */
function holly(ctx: Ctx, x: number, y: number, s: number, rot: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  const leaf = (a: number, c: string) => {
    ctx.save();
    ctx.rotate(a);
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.ellipse(s * 0.55, 0, s * 0.55, s * 0.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = s * 0.03;
    ctx.beginPath();
    ctx.moveTo(s * 0.05, 0);
    ctx.lineTo(s * 1.0, 0);
    ctx.stroke();
    ctx.restore();
  };
  leaf(-0.5, '#2F5D3A');
  leaf(0.35, '#3C7047');
  leaf(1.3, '#2A5234');
  for (const [bx, by] of [[0, 0], [s * 0.18, s * 0.14], [-s * 0.12, s * 0.17]]) {
    ctx.fillStyle = '#B3262E';
    ctx.beginPath();
    ctx.arc(bx, by, s * 0.13, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.beginPath();
    ctx.arc(bx - s * 0.04, by - s * 0.04, s * 0.035, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function ornament(ctx: Ctx, x: number, y: number, r: number, color: string) {
  ctx.save();
  const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.35, r * 0.1, x, y, r);
  g.addColorStop(0, '#FFF6E0');
  g.addColorStop(0.35, color);
  g.addColorStop(1, '#5C3A12');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#B89B6A';
  ctx.fillRect(x - r * 0.22, y - r * 1.15, r * 0.44, r * 0.25);
  ctx.restore();
}

/** Caixa branca com texto centralizado, como nos stories dela. */
function box(ctx: Ctx, cx: number, y: number, lines: { text: string; size: number; family: string }[], opts: { padX: number; padY: number; gap: number; bg: string; fg: string; minW?: number }) {
  let w = opts.minW ?? 0;
  let h = opts.padY * 2;
  lines.forEach((l, i) => {
    ctx.font = font(l.size, l.family);
    w = Math.max(w, ctx.measureText(l.text).width + opts.padX * 2);
    h += l.size * 1.12 + (i ? opts.gap : 0);
  });
  w = Math.min(w, W - 80);
  ctx.fillStyle = opts.bg;
  ctx.fillRect(cx - w / 2, y, w, h);
  ctx.fillStyle = opts.fg;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  let ty = y + opts.padY;
  lines.forEach((l, i) => {
    ctx.font = font(l.size, l.family);
    ty += (i ? opts.gap : 0) + l.size * 0.9;
    ctx.fillText(l.text, cx, ty);
    ty += l.size * 0.22;
  });
  return h;
}

// ---------------------------------------------------------------- 1. horários

export interface HoursStory {
  title: string;
  days: DaySlots[];
  showDates: boolean;
  footer: string;
  brand: string;
  photo?: Photo;
}

export function drawHours(ctx: Ctx, s: HoursStory) {
  // fundo: foto clareada (como ela faz) ou o nude da marca
  if (s.photo) {
    cover(ctx, s.photo, 0, 0, W, H);
    ctx.fillStyle = 'rgba(246,237,230,0.62)';
    ctx.fillRect(0, 0, W, H);
  } else {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, BRAND.cream);
    g.addColorStop(1, BRAND.blush);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(227,185,166,0.35)';
    ctx.beginPath();
    ctx.arc(W * 0.92, H * 0.1, 260, 0, Math.PI * 2);
    ctx.arc(W * 0.05, H * 0.88, 320, 0, Math.PI * 2);
    ctx.fill();
  }

  // marca no topo
  ctx.fillStyle = BRAND.ink;
  ctx.textAlign = 'center';
  ctx.font = font(40, SERIF);
  ctx.save();
  ctx.letterSpacing = '10px';
  ctx.fillText(s.brand.toUpperCase(), W / 2, 200);
  ctx.restore();

  const top = 300;
  const bottom = H - 260;
  const avail = bottom - top;

  // mede tudo num tamanho e reduz se não couber
  const layout = (k: number) => {
    const t = 96 * k;
    const d = 70 * k;
    const sl = 80 * k;
    ctx.font = font(t, SERIF);
    const titleLines = wrapEven(ctx, s.title, W - 300);
    const blocks = s.days.map((day) => {
      ctx.font = font(sl, SERIF);
      const lines = wrapSlots(ctx, day.slots.map(storyHour), W - 380);
      const label = s.showDates ? `${dayName(day.date)} · ${dayMonth(day.date)}` : dayName(day.date);
      return { label, lines };
    });
    const gap = 40 * k;
    const titleH = 56 * k + titleLines.length * t * 1.12 + (titleLines.length - 1) * 4 * k;
    const blocksH = blocks.reduce((acc, b) => acc + 48 * k + d * 1.12 + b.lines.length * (sl * 1.12 + 6 * k), 0);
    return { t, d, sl, gap, titleLines, blocks, total: titleH + blocksH + gap * blocks.length };
  };
  let k = 1;
  let L = layout(k);
  while (L.total > avail && k > 0.45) {
    k -= 0.05;
    L = layout(k);
  }

  let y = top + Math.max(0, (avail - L.total) / 2);
  const boxStyle = { bg: '#FFFFFF', fg: BRAND.ink };
  y += box(ctx, W / 2, y, L.titleLines.map((text) => ({ text, size: L.t, family: SERIF })), { padX: 44 * k, padY: 28 * k, gap: 4 * k, ...boxStyle }) + L.gap;
  if (!L.blocks.length) {
    y += box(ctx, W / 2, y, [{ text: 'Agenda cheia esta semana 💕', size: 64, family: SERIF_I }], { padX: 40, padY: 28, gap: 0, ...boxStyle });
  }
  for (const b of L.blocks) {
    y +=
      box(
        ctx,
        W / 2,
        y,
        [{ text: b.label, size: L.d, family: SERIF }, ...b.lines.map((text) => ({ text, size: L.sl, family: SERIF }))],
        { padX: 40 * k, padY: 24 * k, gap: 6 * k, ...boxStyle },
      ) + L.gap;
  }

  if (s.footer.trim()) {
    ctx.fillStyle = BRAND.ink;
    ctx.textAlign = 'center';
    ctx.font = font(52, SERIF_I);
    wrap(ctx, s.footer, W - 200).forEach((line, i) => ctx.fillText(line, W / 2, H - 190 + i * 60));
  }
}

// ---------------------------------------------------------------- 2. preços

interface Palette {
  bg: [string, string];
  ink: string;
  accent: string; // dourado / rosé
  soft: string; // fundo da moldura
  seal: string;
  sealInk: string;
}

export const PALETTES: Record<StoryTheme, Palette> = {
  classico: { bg: ['#FBF5F0', '#F1DDD2'], ink: '#3B2A26', accent: '#B08A5B', soft: 'rgba(255,255,255,0.55)', seal: '#1A1416', sealInk: '#F6EDE6' },
  natal: { bg: ['#FBF4EA', '#F2E3D0'], ink: '#3A2A22', accent: '#B8913F', soft: 'rgba(255,253,248,0.7)', seal: '#B3262E', sealInk: '#FFF6E8' },
  maes: { bg: ['#FCEFF1', '#F4CFD6'], ink: '#4A2530', accent: '#C0596E', soft: 'rgba(255,255,255,0.6)', seal: '#C0596E', sealInk: '#FFFFFF' },
  noite: { bg: ['#231A1C', '#120D0E'], ink: '#F3E6DC', accent: '#D9B48F', soft: 'rgba(255,255,255,0.04)', seal: '#D9B48F', sealInk: '#1A1416' },
};

export const THEME_LABEL: Record<StoryTheme, string> = {
  classico: 'Clássico',
  natal: 'Natal',
  maes: 'Dia das Mães',
  noite: 'Noite',
};

export interface PriceStory {
  theme: StoryTheme;
  name: string;
  subtitle: string;
  headline: string;
  lines: PriceLine[];
  promo?: { big: string; small: string };
  homeNote: string;
  cta: string;
  contact: string;
  address: string;
}

function decorate(ctx: Ctx, theme: StoryTheme, p: Palette) {
  // brilhos espalhados (posição fixa: a imagem sai igual toda vez)
  const dots = [
    [90, 140], [980, 220], [160, 720], [940, 840], [70, 1320], [1010, 1460], [520, 90], [300, 1840], [820, 1800], [40, 980],
  ];
  dots.forEach(([x, y], i) => sparkle(ctx, x, y, 10 + (i % 3) * 7, p.accent));
  if (theme === 'natal') {
    holly(ctx, 70, 90, 150, 0.6);
    holly(ctx, W - 70, 110, 150, 2.4);
    holly(ctx, 80, H - 120, 150, -0.7);
    holly(ctx, W - 80, H - 100, 150, -2.3);
    ornament(ctx, 210, 70, 30, '#C99A3A');
    ornament(ctx, W - 220, 75, 26, '#B3262E');
    ornament(ctx, 60, H - 300, 28, '#B3262E');
    ornament(ctx, W - 60, H - 320, 32, '#C99A3A');
  }
  if (theme === 'maes') {
    heart(ctx, 100, 140, 70, 'rgba(192,89,110,0.35)', -0.3);
    heart(ctx, W - 110, 170, 90, 'rgba(192,89,110,0.25)', 0.3);
    heart(ctx, 90, H - 170, 80, 'rgba(192,89,110,0.25)', 0.2);
    heart(ctx, W - 100, H - 150, 60, 'rgba(192,89,110,0.35)', -0.25);
  }
}

function hline(ctx: Ctx, x1: number, x2: number, y: number, color: string, diamond = true) {
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x1, y);
  ctx.lineTo(x2, y);
  ctx.stroke();
  if (diamond) {
    const cx = (x1 + x2) / 2;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(cx, y - 9);
    ctx.lineTo(cx + 9, y);
    ctx.lineTo(cx, y + 9);
    ctx.lineTo(cx - 9, y);
    ctx.fill();
  }
}

export function drawPrices(ctx: Ctx, s: PriceStory) {
  const p = PALETTES[s.theme];
  const g = ctx.createLinearGradient(0, 0, W * 0.4, H);
  g.addColorStop(0, p.bg[0]);
  g.addColorStop(1, p.bg[1]);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  decorate(ctx, s.theme, p);

  ctx.textAlign = 'center';
  let y = 250;
  // nome
  ctx.fillStyle = p.accent;
  let nameSize = 150;
  ctx.font = font(nameSize, SERIF);
  while (ctx.measureText(s.name).width > W - 400 && nameSize > 70) {
    nameSize -= 6;
    ctx.font = font(nameSize, SERIF);
  }
  ctx.fillText(s.name, W / 2, y);
  y += 90;
  if (s.subtitle.trim()) {
    ctx.fillStyle = p.ink;
    ctx.font = font(62, SCRIPT);
    ctx.fillText(s.subtitle, W / 2, y);
    y += 50;
  }

  // frase do tema
  if (s.headline.trim()) {
    ctx.font = font(56, SERIF);
    const lines = wrapEven(ctx, s.headline, W - 300);
    const h = lines.length * 64 + 56;
    y += 20;
    ctx.fillStyle = p.soft;
    ctx.fillRect(130, y, W - 260, h);
    ctx.strokeStyle = p.accent;
    ctx.lineWidth = 2;
    ctx.strokeRect(130, y, W - 260, h);
    ctx.strokeRect(140, y + 10, W - 280, h - 20);
    ctx.fillStyle = p.ink;
    lines.forEach((l, i) => ctx.fillText(l, W / 2, y + 28 + 48 + i * 64));
    y += h + 40;
  }

  // faixa da promoção
  if (s.promo) {
    const text = s.promo.small.trim() ? `${s.promo.big}  ·  ${s.promo.small.trim()}` : s.promo.big;
    let size = 54;
    ctx.font = font(size, SERIF);
    while (ctx.measureText(text).width > W - 420 && size > 30) {
      size -= 2;
      ctx.font = font(size, SERIF);
    }
    const w = ctx.measureText(text).width + 100;
    const h = size + 46;
    const x = W / 2 - w / 2;
    ctx.fillStyle = p.seal;
    ctx.beginPath();
    ctx.moveTo(x - 30, y);
    ctx.lineTo(x + w + 30, y);
    ctx.lineTo(x + w + 8, y + h / 2);
    ctx.lineTo(x + w + 30, y + h);
    ctx.lineTo(x - 30, y + h);
    ctx.lineTo(x - 8, y + h / 2);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = p.sealInk;
    ctx.fillText(text, W / 2, y + h / 2 + size * 0.32);
    sparkle(ctx, x + 18, y + h / 2, 12, p.sealInk);
    sparkle(ctx, x + w - 18, y + h / 2, 12, p.sealInk);
    y += h + 30;
  }

  // reserva o rodapé e encaixa a tabela no meio
  const footerTop = H - 330;
  const frameTop = y;
  const frameBottom = footerTop - 40;
  const inner = frameBottom - frameTop - 90 - (s.homeNote.trim() ? 130 : 0);
  const n = Math.max(1, s.lines.length);
  const row = Math.min(84, inner / n);
  let size = Math.min(52, row * 0.62);
  const lineW = (l: PriceLine, sz: number) => {
    ctx.font = font(sz, SERIF);
    const main = ctx.measureText(`${l.name} — ${l.price}`).width;
    ctx.font = font(sz * 0.72, SERIF);
    return main + (l.was ? ctx.measureText(l.was).width + 16 : 0);
  };
  while (size > 30 && s.lines.some((l) => lineW(l, size) > W - 440)) size -= 1;

  ctx.fillStyle = p.soft;
  ctx.fillRect(170, frameTop, W - 340, frameBottom - frameTop);
  ctx.strokeStyle = p.accent;
  ctx.lineWidth = 2.5;
  ctx.strokeRect(170, frameTop, W - 340, frameBottom - frameTop);
  ctx.lineWidth = 1.2;
  ctx.strokeRect(182, frameTop + 12, W - 364, frameBottom - frameTop - 24);

  let ry = frameTop + 45 + (inner - row * n) / 2 + row * 0.7;
  for (const l of s.lines) {
    const price = l.price;
    ctx.font = font(size, SERIF);
    let name = l.name;
    const priceW = ctx.measureText(price).width;
    const wasW = l.was ? (ctx.font = font(size * 0.72, SERIF), ctx.measureText(l.was).width + 16) : 0;
    ctx.font = font(size, SERIF);
    const maxName = W - 420 - priceW - wasW - 60;
    while (ctx.measureText(name).width > maxName && name.length > 4) name = `${name.slice(0, -2).trimEnd()}…`;
    const full = `${name} — `;
    const total = ctx.measureText(full).width + wasW + priceW;
    let x = W / 2 - total / 2;
    ctx.textAlign = 'left';
    ctx.fillStyle = p.ink;
    ctx.fillText(full, x, ry);
    x += ctx.measureText(full).width;
    if (l.was) {
      ctx.font = font(size * 0.72, SERIF);
      ctx.globalAlpha = 0.6;
      ctx.fillText(l.was, x, ry);
      const ww = ctx.measureText(l.was).width;
      ctx.strokeStyle = p.ink;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x - 2, ry - size * 0.22);
      ctx.lineTo(x + ww + 2, ry - size * 0.22);
      ctx.stroke();
      ctx.globalAlpha = 1;
      x += ww + 16;
      ctx.font = font(size, SERIF);
      ctx.fillStyle = s.theme === 'noite' ? p.accent : p.seal;
    }
    ctx.fillText(price, x, ry);
    ry += row;
  }
  ctx.textAlign = 'center';

  if (s.homeNote.trim()) {
    const ny = frameBottom - 125;
    hline(ctx, 330, W - 330, ny, p.accent);
    ctx.fillStyle = p.ink;
    ctx.font = font(46, SERIF);
    ctx.fillText('Atendimento a domicílio', W / 2, ny + 60);
    ctx.font = font(34, SERIF_I);
    ctx.fillText(s.homeNote, W / 2, ny + 102);
  }

  // rodapé
  let fy = footerTop + 60;
  if (s.cta.trim()) {
    ctx.fillStyle = p.accent;
    ctx.font = font(96, SCRIPT);
    ctx.fillText(s.cta, W / 2, fy + 20);
    fy += 100;
  }
  if (s.contact.trim()) {
    ctx.fillStyle = p.ink;
    ctx.font = font(52, SERIF);
    ctx.fillText(s.contact, W / 2, fy);
    fy += 40;
  }
  if (s.address.trim()) {
    hline(ctx, 380, W - 380, fy, p.accent, false);
    heart(ctx, W / 2, fy + 2, 22, p.accent);
    ctx.fillStyle = p.ink;
    ctx.font = font(32, SERIF);
    ctx.fillText(s.address, W / 2, fy + 60);
  }

}

// ---------------------------------------------------------------- 3. antes e depois

export interface BeforeAfterStory {
  before?: Photo;
  after?: Photo;
  label: string;
  tags: boolean;
  signature: string;
}

export function drawBeforeAfter(ctx: Ctx, s: BeforeAfterStory) {
  const half = H / 2;
  ctx.fillStyle = BRAND.cream;
  ctx.fillRect(0, 0, W, H);
  const empty = (y: number, text: string) => {
    ctx.fillStyle = BRAND.blush;
    ctx.fillRect(0, y, W, half);
    ctx.fillStyle = 'rgba(26,20,22,0.45)';
    ctx.textAlign = 'center';
    ctx.font = font(56, SERIF_I);
    ctx.fillText(text, W / 2, y + half / 2);
  };
  if (s.before) cover(ctx, s.before, 0, 0, W, half);
  else empty(0, 'Foto do antes');
  if (s.after) cover(ctx, s.after, 0, half, W, half);
  else empty(half, 'Foto do depois');

  // linha fina entre as fotos
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, half - 2, W, 4);

  if (s.tags) {
    const tag = (text: string, y: number) => {
      ctx.font = font(40, SERIF);
      ctx.save();
      ctx.letterSpacing = '6px';
      const w = ctx.measureText(text).width + 48;
      ctx.fillStyle = 'rgba(26,20,22,0.72)';
      ctx.fillRect(40, y, w, 64);
      ctx.fillStyle = '#FFFFFF';
      ctx.textAlign = 'left';
      ctx.fillText(text, 64, y + 45);
      ctx.restore();
    };
    tag('ANTES', 60);
    tag('DEPOIS', half + 60 + (s.label.trim() ? 60 : 0));
  }

  if (s.label.trim()) {
    ctx.font = font(76, SERIF);
    const lines = wrapEven(ctx, s.label, W - 260).slice(0, 2);
    const h = 40 + lines.length * 76 * 1.12 + (lines.length - 1) * 10;
    box(ctx, W / 2, half - h / 2, lines.map((text) => ({ text, size: 76, family: SERIF })), { padX: 40, padY: 20, gap: 10, bg: '#FFFFFF', fg: BRAND.ink });
  }

  if (s.signature.trim()) {
    ctx.font = font(38, SERIF_I);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#FFFFFF';
    ctx.shadowColor = 'rgba(0,0,0,0.45)';
    ctx.shadowBlur = 12;
    ctx.fillText(s.signature, W - 48, H - 60);
    ctx.shadowBlur = 0;
  }
}

// ---------------------------------------------------------------- 4. vale-mimo

export const DISPLAY = 'RedHatDisplay_800ExtraBold';
export const BODY = 'RedHatText_500Medium';

export interface GiftStory {
  brand: string;
  headline: string;
  text: string;
  cta: string;
  contact: string;
  bg: string;
  fg: string;
  soft: string;
}

/** O olho da Piscadinha, no mesmo desenho do logo (EYE_SHUT em svgData). */
function wink(ctx: Ctx, x: number, y: number, w: number, color: string) {
  const k = w / 62;
  ctx.save();
  ctx.translate(x - 4 * k, y - 4 * k);
  ctx.scale(k, k);
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  ctx.lineCap = 'round';
  ctx.fill(new Path2D('M12 17Q29 4 54 12Q31 9 14 21Q10 21 12 17Z'));
  ctx.lineWidth = 5;
  ctx.stroke(new Path2D('M8 34Q32 53 57 32'));
  ctx.lineWidth = 3.6;
  ctx.stroke(new Path2D('M17 42Q14.5 46 11 48.5M26.5 45.5Q25.5 50.5 23 54M37 45.5Q38 50.5 40.5 54M47 41Q50 45 54 47.5M56 33Q60 35.5 64 36'));
  ctx.restore();
}

export function drawGift(ctx: Ctx, s: GiftStory) {
  ctx.fillStyle = s.bg;
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  const x = 96;
  const maxW = W - x * 2;

  wink(ctx, x - 8, 300, 560, s.soft);

  ctx.fillStyle = s.fg;
  let size = 148;
  let lines: string[] = [];
  for (; size > 70; size -= 6) {
    ctx.font = font(size, DISPLAY);
    lines = wrap(ctx, s.headline.trim(), maxW);
    if (lines.length <= 4 && lines.every((l) => ctx.measureText(l).width <= maxW)) break;
  }
  ctx.save();
  ctx.letterSpacing = `${-size * 0.03}px`;
  let y = 1010;
  for (const l of lines) {
    ctx.fillText(l, x, y);
    y += size * 1.04;
  }
  ctx.restore();

  ctx.fillStyle = s.soft;
  ctx.font = font(50, BODY);
  y += 10;
  for (const l of wrap(ctx, s.text.trim(), maxW)) {
    ctx.fillText(l, x, y);
    y += 68;
  }

  if (s.cta.trim()) {
    ctx.font = font(50, DISPLAY);
    const w = Math.min(maxW, ctx.measureText(s.cta).width + 96);
    const top = Math.min(y + 24, H - 330);
    ctx.fillStyle = s.fg;
    ctx.beginPath();
    ctx.roundRect(x, top, w, 116, 32);
    ctx.fill();
    ctx.fillStyle = s.bg;
    ctx.fillText(s.cta, x + 48, top + 75);
  }

  ctx.fillStyle = s.fg;
  ctx.font = font(44, DISPLAY);
  ctx.fillText(s.brand, x, 200);
  if (s.contact.trim()) {
    ctx.fillStyle = s.soft;
    ctx.font = font(40, BODY);
    ctx.fillText(s.contact, x, H - 130);
  }
}
