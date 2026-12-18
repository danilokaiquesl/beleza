import { useEffect, useState } from 'react';
import { SvgXml } from 'react-native-svg';

import { EYE_OPEN, EYE_SHUT, ICONS, type IconName } from './svgData';
import { C } from './theme';

export function Icon({ name, size = 22, color = C.ink, stroke = 1.7 }: { name: IconName; size?: number; color?: string; stroke?: number }) {
  const xml = `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${stroke}" stroke-linecap="round" stroke-linejoin="round">${ICONS[name]}</svg>`;
  return <SvgXml xml={xml} width={size} height={size} color={color} />;
}

/** Logo do Mimo: um olho com cílios que pisca ao abrir a tela. */
export function EyeLogo({
  width = 36,
  color = C.ink,
  blink = true,
  blinkAt = 350,
  shutFor = 170,
}: {
  width?: number;
  color?: string;
  blink?: boolean;
  /** quando a piscada começa, em ms depois de aparecer */
  blinkAt?: number;
  /** quanto tempo o olho fica fechado, em ms */
  shutFor?: number;
}) {
  const [shut, setShut] = useState(false);
  useEffect(() => {
    if (!blink) return;
    const t1 = setTimeout(() => setShut(true), blinkAt);
    const t2 = setTimeout(() => setShut(false), blinkAt + shutFor);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [blink, blinkAt, shutFor]);
  const height = Math.round((width * 32) / 48);
  const xml = `<svg width="${width}" height="${height}" viewBox="0 -2 48 32" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">${shut ? EYE_SHUT : EYE_OPEN}</svg>`;
  return <SvgXml xml={xml} width={width} height={height} color={color} />;
}
