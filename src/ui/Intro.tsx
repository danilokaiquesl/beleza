import { useEffect, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet } from 'react-native';

import { Wordmark } from './Icon';
import { EASE, NATIVE, useReducedMotion } from './motion';
import { C } from './theme';

// Abertura do app, em 1,5 s: o nome aparece, os cílios do "m" abrem, piscam uma
// vez e a tela some por cima do Hoje. Tocar pula.
const LASHES_AT = 260;
const BLINK_AT = 800;
const BLINK = 70; // cada metade da piscada
const OUT_AT = 1240;
const OUT = 300;

export function Intro({ onDone }: { onDone: () => void }) {
  const still = useReducedMotion();
  const [show] = useState(() => new Animated.Value(0));
  const [lid] = useState(() => new Animated.Value(0)); // 0 = cílios fechados, 1 = abertos
  const [fade] = useState(() => new Animated.Value(1));
  const [gone, setGone] = useState(false);
  const doneRef = useRef(onDone);
  useEffect(() => {
    doneRef.current = onDone;
  }, [onDone]);

  const leaving = useRef(false);
  const finish = () => {
    if (leaving.current) return;
    leaving.current = true;
    setGone(true);
    Animated.timing(fade, { toValue: 0, duration: still ? 200 : OUT, easing: EASE.in, useNativeDriver: NATIVE }).start(() => doneRef.current());
  };

  useEffect(() => {
    const go = (v: Animated.Value, toValue: number, duration: number, easing = EASE.out) =>
      Animated.timing(v, { toValue, duration, easing, useNativeDriver: NATIVE });
    if (still) {
      show.setValue(1);
      lid.setValue(1);
      const t = setTimeout(finish, 700);
      return () => clearTimeout(t);
    }
    go(show, 1, 250).start();
    const timers = [
      setTimeout(() => go(lid, 1, 260, EASE.out).start(), LASHES_AT),
      setTimeout(() => go(lid, 0.12, BLINK, EASE.in).start(() => go(lid, 1, BLINK * 2).start()), BLINK_AT),
      setTimeout(finish, OUT_AT),
    ];
    return () => timers.forEach(clearTimeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [still]);

  return (
    <Animated.View style={[s.root, { opacity: fade }]} pointerEvents={gone ? 'none' : 'auto'}>
      <Pressable style={s.tap} onPress={finish} accessibilityRole="button" accessibilityLabel="Me Mimei. Toque para entrar">
        <Animated.View style={{ opacity: show, transform: [{ scale: show.interpolate({ inputRange: [0, 1], outputRange: [0.94, 1] }) }] }}>
          <Wordmark width={250} color="#FFFFFF" lid={lid} />
        </Animated.View>
      </Pressable>
    </Animated.View>
  );
}

const s = StyleSheet.create({
  root: { ...StyleSheet.absoluteFill, backgroundColor: C.wine, zIndex: 10 },
  tap: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
