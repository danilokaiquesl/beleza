import { createContext, useContext } from 'react';

import { brandColors, onDark } from '@/domain/color';
import type { SiteFont } from '@/domain/site';

import { C, F, isDark } from './theme';

// Cores e letra da marca da profissional nas páginas da cliente. No resto do app
// ninguém preenche o contexto, e as cores são as do Me Mimei.

type Paint = typeof C;

const Ctx = createContext<Paint>(C);
export const PaintProvider = Ctx.Provider;
export const usePaint = () => useContext(Ctx);

/** Paleta da página a partir da cor dela (null = a do Me Mimei). */
export function paintFor(color: string | null | undefined): Paint {
  if (!color) return C;
  const b = brandColors(color);
  if (!isDark) return { ...C, ...b };
  // a dona vendo a página no tema escuro: os fundos continuam escuros
  return { ...C, lip: b.lip, onLip: b.onLip, wine: b.wine, wine2: b.wine2, onWine2: b.onWine2, lipText: onDark(color, C.bg) };
}

/** Letra do nome (tamanho 1 = 32) e dos títulos da página. */
export const SITE_FONTS: Record<SiteFont, { label: string; name: { fontFamily: string; size: number; spacing: number }; title: { fontFamily: string; fontSize: number; lineHeight: number; letterSpacing: number } }> = {
  moderna: {
    label: 'Moderna',
    name: { fontFamily: F.title, size: 1, spacing: -0.9 },
    title: { fontFamily: F.title, fontSize: 21, lineHeight: 27, letterSpacing: -0.4 },
  },
  classica: {
    label: 'Clássica',
    name: { fontFamily: 'InstrumentSerif_400Regular', size: 1.22, spacing: -0.4 },
    title: { fontFamily: 'InstrumentSerif_400Regular', fontSize: 27, lineHeight: 32, letterSpacing: -0.2 },
  },
  assinatura: {
    label: 'Assinatura',
    name: { fontFamily: 'GreatVibes_400Regular', size: 1.42, spacing: 0 },
    title: { fontFamily: 'InstrumentSerif_400Regular', fontSize: 27, lineHeight: 32, letterSpacing: -0.2 },
  },
};
