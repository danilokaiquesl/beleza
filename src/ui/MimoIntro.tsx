import { useEffect, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, View } from 'react-native';

import { Eye } from './Icon';
import { EASE, NATIVE, useReducedMotion } from './motion';
import { C, F } from './theme';

// Abertura do app, em 1,5 s: o olho abre, pisca e fica fechado (é o logo), a
// palavra "mimo" sobe e a tela some por cima do Hoje. Tocar pula.
const BLINK_AT = 530;
const BLINK = 60; // cada metade da piscada
const WORD_AT = 650;
const OUT_AT = 1240;
const OUT = 300;

export function MimoIntro({ onDone }: { onDone: () => void }) {
  const still = useReducedMotion();
  const [show] = useState(() => new Animated.Value(0));
  const [lid] = useState(() => new Animated.Value(1)); // 1 = aberto, 0,12 = pálpebras juntas
  const [word] = useState(() => new Animated.Value(0));
  const [fade] = useState(() => new Animated.Value(1));
  const [open, setOpen] = useState(true);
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
      word.setValue(1);
      const t = setTimeout(finish, 700);
      return () => clearTimeout(t);
    }
    go(show, 1, 250).start();
    const timers = [
      setTimeout(() => {
        go(lid, 0.12, BLINK, EASE.in).start(() => {
          setOpen(false);
          go(lid, 1, BLINK).start();
        });
      }, BLINK_AT),
      setTimeout(() => go(word, 1, 310).start(), WORD_AT),
      setTimeout(finish, OUT_AT),
    ];
    return () => timers.forEach(clearTimeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [still]);

  return (
    <Animated.View style={[s.root, { opacity: fade }]} pointerEvents={gone ? 'none' : 'auto'}>
      <Pressable style={s.tap} onPress={finish} accessibilityRole="button" accessibilityLabel="Mimo. Toque para entrar">
        <Animated.View style={{ opacity: show, transform: [{ scale: show.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1] }) }, { scaleY: lid }] }}>
          <Eye width={124} color={C.blush} open={open && !still} />
        </Animated.View>
        <View style={s.words}>
          <Animated.Text style={[s.word, { opacity: word, transform: [{ translateY: word.interpolate({ inputRange: [0, 1], outputRange: [18, 0] }) }] }]}>
            mimo
          </Animated.Text>
        </View>
      </Pressable>
    </Animated.View>
  );
}

const s = StyleSheet.create({
  root: { ...StyleSheet.absoluteFill, backgroundColor: C.wine, zIndex: 10 },
  tap: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10 },
  words: { height: 66, justifyContent: 'center', overflow: 'hidden' },
  word: { fontFamily: F.brand, fontSize: 56, lineHeight: 66, letterSpacing: -2.8, color: '#FFFFFF', textAlign: 'center', paddingHorizontal: 6 },
});
