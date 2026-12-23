import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { SvgXml } from 'react-native-svg';

import { useReducedMotion } from './motion';
import { BRANDS, EYE_BOX, EYE_OPEN, EYE_SHUT, ICONS, type IconName } from './svgData';
import { Text } from './Text';
import { C, F } from './theme';

export function Icon({ name, size = 22, color = C.ink, stroke = 1.8 }: { name: IconName; size?: number; color?: string; stroke?: number }) {
  const xml = `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${stroke}" stroke-linecap="round" stroke-linejoin="round">${ICONS[name]}</svg>`;
  return <SvgXml xml={xml} width={size} height={size} color={color} />;
}

/** Logo do Google ou da Apple, para os botões de login. */
export function Brand({ name, size = 20 }: { name: keyof typeof BRANDS; size?: number }) {
  return <SvgXml xml={BRANDS[name]} width={size} height={size} />;
}

/** O desenho do olho, sem animação. */
export function Eye({ width = 36, color = C.lip, open }: { width?: number; color?: string; open?: boolean }) {
  const height = Math.round((width * 54) / 62);
  const xml = `<svg width="${width}" height="${height}" viewBox="${EYE_BOX}" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">${open ? EYE_OPEN : EYE_SHUT}</svg>`;
  return <SvgXml xml={xml} width={width} height={height} color={color} />;
}

/** Logo do Mimo. Com `blink`, abre o olho por um instante e volta à piscada. */
export function EyeLogo({ width = 36, color = C.lip, blink = true }: { width?: number; color?: string; blink?: boolean }) {
  const [open, setOpen] = useState(false);
  const still = useReducedMotion();
  useEffect(() => {
    if (!blink || still) return;
    const t1 = setTimeout(() => setOpen(true), 350);
    const t2 = setTimeout(() => setOpen(false), 650);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [blink, still]);
  return <Eye width={width} color={color} open={open} />;
}

/** Olho + "mimo" lado a lado. */
export function Wordmark({ width = 30, color = C.lip, ink = C.ink, blink = false }: { width?: number; color?: string; ink?: string; blink?: boolean }) {
  const size = Math.round(width * 0.86);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: Math.round(width * 0.22) }}>
      <EyeLogo width={width} color={color} blink={blink} />
      <Text style={{ fontFamily: F.brand, fontSize: size, lineHeight: Math.round(size * 1.15), letterSpacing: -0.05 * size, color: ink }}>mimo</Text>
    </View>
  );
}
