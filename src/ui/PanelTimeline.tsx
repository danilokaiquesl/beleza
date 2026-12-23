import { useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';

import { hhmm } from '@/domain/dates';
import type { PanelItem } from '@/domain/panel';

import { Icon } from './Icon';
import { EASE, NATIVE, useReducedMotion } from './motion';
import { Text } from './Text';
import { C, F } from './theme';

const NOW_AT = 0.24; // onde a linha do agora fica: um pouco de passado, bastante futuro
const VISIBLE_MIN = 270; // minutos que cabem na largura

const LOOK: Record<PanelItem['kind'], { bg: string; fg: string; border: string }> = {
  feito: { bg: C.ok.bg, fg: C.ok.fg, border: C.ok.bg },
  agora: { bg: C.wine, fg: C.onWine, border: C.wine },
  depois: { bg: C.surface, fg: C.ink, border: C.line },
  'sem-registro': { bg: C.soft, fg: C.muted, border: C.soft },
  pausa: { bg: 'transparent', fg: C.muted, border: C.line },
};

/** A agenda do dia correndo: a linha do agora fica parada e os horários passam por ela. */
export function PanelTimeline({ items, now, height, font }: { items: PanelItem[]; now: number; height: number; font: number }) {
  const [width, setWidth] = useState(0);
  const still = useReducedMotion();
  const ppm = width / VISIBLE_MIN;
  const [x] = useState(() => new Animated.Value(0));
  const placed = useRef(0);

  useEffect(() => {
    if (!width) return;
    const to = width * NOW_AT - now * ppm;
    // primeira vez, tela girada ou "reduzir movimento": vai direto para o lugar
    if (placed.current !== width || still) {
      placed.current = width;
      x.setValue(to);
      return;
    }
    Animated.timing(x, { toValue: to, duration: 900, easing: EASE.inOut, useNativeDriver: NATIVE }).start();
  }, [now, width, ppm, still, x]);

  const ruler = Math.round(font * 1.7);
  const lane = height - ruler;
  const from = Math.max(0, Math.floor((now - VISIBLE_MIN * NOW_AT) / 60) - 1);
  const hours = Array.from({ length: Math.ceil(VISIBLE_MIN / 60) + 3 }, (_, i) => from + i).filter((h) => h <= 24);

  return (
    <View style={{ height, overflow: 'hidden' }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {width ? (
        <>
          <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ translateX: x }] }]}>
            {hours.map((h) => (
              <View key={h} style={[s.tick, { left: h * 60 * ppm }]}>
                <Text style={{ fontFamily: F.semi, fontSize: font * 0.82, lineHeight: ruler * 0.85, paddingLeft: 6, color: C.muted }}>{hhmm(h * 60)}</Text>
              </View>
            ))}
            {items.map((it) => {
              const look = LOOK[it.kind];
              const w = Math.max((it.endMin - it.startMin) * ppm - 3, 6);
              return (
                <View
                  key={it.key}
                  style={[
                    s.block,
                    { left: it.startMin * ppm, width: w, top: ruler, height: lane, backgroundColor: look.bg, borderColor: look.border },
                    it.kind === 'pausa' && { borderStyle: 'dashed' },
                  ]}
                >
                  {w > font * 3 ? (
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      {it.kind === 'feito' ? <Icon name="check" size={font} color={look.fg} stroke={2.4} /> : null}
                      <Text numberOfLines={1} style={{ flex: 1, fontFamily: F.title2, fontSize: font, color: look.fg }}>{it.label}</Text>
                    </View>
                  ) : null}
                </View>
              );
            })}
          </Animated.View>
          <View style={[s.now, { left: width * NOW_AT - 1.5 }]} />
        </>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  tick: { position: 'absolute', top: 0, bottom: 0, width: 90, borderLeftWidth: 1, borderLeftColor: C.line },
  block: { position: 'absolute', borderRadius: 12, borderWidth: 1.5, paddingHorizontal: 10, justifyContent: 'center', overflow: 'hidden' },
  now: { position: 'absolute', top: 0, bottom: 0, width: 3, borderRadius: 2, backgroundColor: C.lip },
});
