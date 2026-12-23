import { useEffect, useState } from 'react';
import { Animated, View } from 'react-native';
import { SvgXml } from 'react-native-svg';

import { EASE, NATIVE, useReducedMotion } from './motion';
import { BRANDS, ICONS, MARK, WORD, type IconName } from './svgData';
import { C } from './theme';

export function Icon({ name, size = 22, color = C.ink, stroke = 1.8 }: { name: IconName; size?: number; color?: string; stroke?: number }) {
  const xml = `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${stroke}" stroke-linecap="round" stroke-linejoin="round">${ICONS[name]}</svg>`;
  return <SvgXml xml={xml} width={size} height={size} color={color} />;
}

/** Logo do Google ou da Apple, para os botões de login. */
export function Brand({ name, size = 20 }: { name: keyof typeof BRANDS; size?: number }) {
  return <SvgXml xml={BRANDS[name]} width={size} height={size} />;
}

type Drawing = typeof MARK | typeof WORD;

function Logo({ art, width, color, lid }: { art: Drawing; width: number; color: string; lid?: Animated.Value }) {
  const [x, y, w, h] = art.box;
  const k = width / w;
  const height = Math.round(h * k);
  const svg = (d: string) => <SvgXml xml={`<svg viewBox="${x} ${y} ${w} ${h}" fill="currentColor"><path d="${d}"/></svg>`} width={width} height={height} color={color} />;
  if (!lid) return svg(art.body + art.lashes);
  const root = `${(art.root[0] - x) * k}px ${(art.root[1] - y) * k}px`;
  return (
    <View style={{ width, height }}>
      {svg(art.body)}
      <Animated.View style={{ position: 'absolute', left: 0, top: 0, width, height, transformOrigin: root, transform: [{ scaleY: lid }] }}>{svg(art.lashes)}</Animated.View>
    </View>
  );
}

/** Os cílios fecham e abrem uma vez, logo depois de a tela aparecer. */
function useBlink(on: boolean) {
  const [lid] = useState(() => new Animated.Value(1));
  const still = useReducedMotion();
  useEffect(() => {
    if (!on || still) return;
    const go = (toValue: number, duration: number) => Animated.timing(lid, { toValue, duration, easing: EASE.out, useNativeDriver: NATIVE });
    const anim = Animated.sequence([Animated.delay(400), go(0.15, 90), go(1, 180)]);
    anim.start();
    return () => {
      anim.stop();
      lid.setValue(1);
    };
  }, [on, still, lid]);
  return lid;
}

/** O "m" com cílios, sem animação. */
export function Mark({ width = 36, color = C.lip }: { width?: number; color?: string }) {
  return <Logo art={MARK} width={width} color={color} />;
}

/** O "m" com cílios. Com `blink`, os cílios piscam uma vez. */
export function MarkLogo({ width = 36, color = C.lip, blink = true }: { width?: number; color?: string; blink?: boolean }) {
  const lid = useBlink(blink);
  return <Logo art={MARK} width={width} color={color} lid={lid} />;
}

/** O nome "me mimei" inteiro. `lid` deixa quem chama mover os cílios (0 = fechados, 1 = abertos). */
export function Wordmark({ width = 118, color = C.lip, blink = false, lid }: { width?: number; color?: string; blink?: boolean; lid?: Animated.Value }) {
  const own = useBlink(blink);
  return <Logo art={WORD} width={width} color={color} lid={lid ?? own} />;
}
