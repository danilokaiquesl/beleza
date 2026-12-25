// Contas de cor da página da cliente: de uma cor só (a da marca dela) saem todas
// as outras, sempre com letra legível.

type RGB = [number, number, number];

const WHITE: RGB = [255, 255, 255];
const BLACK: RGB = [0, 0, 0];

const toRgb = (hex: string): RGB => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as RGB;
const toHex = (c: RGB) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`.toUpperCase();
const mix = (a: RGB, b: RGB, k: number) => a.map((v, i) => v + (b[i] - v) * k) as RGB;

function luminance(c: RGB): number {
  const [r, g, b] = c.map((v) => {
    const x = v / 255;
    return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function ratio(a: RGB, b: RGB): number {
  const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
}

/** Contraste entre duas cores (1 a 21). Letra comum pede 4,5. */
export const contrast = (a: string, b: string) => ratio(toRgb(a), toRgb(b));

/** Aceita "#e8a", "E8A0B4" ou "#E8A0B4" e devolve "#RRGGBB", ou null. */
export function readColor(text: string): string | null {
  const t = text.trim().replace(/^#/, '');
  if (/^[0-9a-f]{3}$/i.test(t)) return `#${[...t].map((l) => l + l).join('')}`.toUpperCase();
  return /^[0-9a-f]{6}$/i.test(t) ? `#${t}`.toUpperCase() : null;
}

/** Leva a cor na direção de `to` até ela contrastar o bastante com `on`. */
function until(c: RGB, to: RGB, on: RGB, min: number): RGB {
  for (let k = 0; k < 1; k += 0.02) {
    const m = mix(c, to, k);
    if (ratio(m, on) >= min) return m;
  }
  return to;
}

/** Escurece sem apagar a cor: baixa só a luz (um rosa vira cereja, não cinza). */
function deepen(c: RGB, on: RGB, min: number): RGB {
  const hi = Math.max(...c);
  const lo = Math.min(...c);
  const light = (hi + lo) / 510;
  if (ratio(c, on) >= min) return c;
  for (let l = light; l > 0; l -= 0.01) {
    // mesma cor e mesma saturação, com outra luz
    const k = (1 - Math.abs(2 * l - 1)) / (1 - Math.abs(2 * light - 1) || 1);
    const m = c.map((v) => Math.min(255, Math.max(0, l * 255 + (v - light * 255) * k))) as RGB;
    if (ratio(m, on) >= min) return m;
  }
  return BLACK;
}

export interface BrandColors {
  /** botão principal: a cor dela */
  lip: string;
  onLip: string;
  /** a cor dela em letra pequena */
  lipText: string;
  /** bloco cheio e o que está escolhido */
  wine: string;
  wine2: string;
  onWine: string;
  onWine2: string;
  soft: string;
  line: string;
  blush: string;
  onBlush: string;
}

/** As cores da página a partir da cor da marca ("#RRGGBB"), sobre fundo branco. */
export function brandColors(hex: string): BrandColors {
  // branco e quase branco escurecem um pouco: o botão precisa aparecer na página
  const c = deepen(toRgb(hex), WHITE, 1.4);
  const deep = mix(c, BLACK, 0.88);
  const soft = mix(c, WHITE, 0.92);
  const wine = deepen(c, WHITE, 8);
  return {
    lip: toHex(c),
    onLip: ratio(c, WHITE) >= 4.5 || ratio(c, WHITE) > ratio(c, deep) ? '#FFFFFF' : toHex(deep),
    lipText: toHex(deepen(c, soft, 4.7)),
    wine: toHex(wine),
    wine2: toHex(deepen(c, WHITE, 5.5)),
    onWine: '#FFFFFF',
    onWine2: toHex(until(mix(c, WHITE, 0.7), WHITE, wine, 5)),
    soft: toHex(soft),
    line: toHex(deepen(mix(c, WHITE, 0.82), WHITE, 1.3)),
    blush: toHex(mix(c, WHITE, 0.7)),
    onBlush: toHex(wine),
  };
}

/** A cor dela em letra sobre fundo escuro (a dona vendo a página no tema escuro). */
export const onDark = (hex: string, bg: string) => toHex(until(toRgb(hex), WHITE, toRgb(bg), 5));
