import type { Cents } from './types';

export function brl(cents: Cents): string {
  const neg = cents < 0;
  const abs = Math.abs(Math.round(cents));
  const reais = Math.floor(abs / 100)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const cent = (abs % 100).toString().padStart(2, '0');
  return `${neg ? '-' : ''}R$ ${reais},${cent}`;
}

/** Lê "35", "35,5", "1.234,56" ou "R$ 12,00" e devolve centavos (ou null). */
export function parseBRL(text: string): Cents | null {
  const clean = text.replace(/[R$\s]/g, '').replace(/\./g, '').replace(',', '.');
  if (clean === '' || !/^-?\d+(\.\d{0,2})?$/.test(clean)) return null;
  return Math.round(parseFloat(clean) * 100);
}

/** Percentual arredondado para o centavo. */
export function percentOf(cents: Cents, percent: number): Cents {
  return Math.round((cents * percent) / 100);
}
