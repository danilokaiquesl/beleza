import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Platform, Pressable, StyleSheet, View } from 'react-native';

import { EyeLogo } from './Icon';
import { EASE, useReducedMotion } from './motion';
import { C, F } from './theme';

// Abertura do app: o olho aparece aberto com "Me mimei", pisca e, na piscada,
// o texto se desfaz e vira "Meu mimo". Depois a tela some e mostra o app.
const IN = 450; // olho e "Me mimei" aparecem
const BLINK = 1350; // olho fecha
const SHUT = 190; // tempo de olho fechado
const SWAP = 520; // duração da troca do texto
const OUT_AT = 2900; // começa a sumir
const OUT = 380; // sair é um pouco mais rápido que entrar

const native = Platform.OS !== 'web';
const ease = Easing.bezier(0.22, 1, 0.36, 1);

export function MimoIntro({ onDone }: { onDone: () => void }) {
  // Com "reduzir movimento" ligado: sem piscada nem troca animada, só o
  // "Meu mimo" parado e um fade curto.
  const still = useReducedMotion();
  const [show] = useState(() => new Animated.Value(0)); // entrada do olho + 1º texto
  const [swap] = useState(() => new Animated.Value(0)); // 0 = Me mimei, 1 = Meu mimo
  const [fade] = useState(() => new Animated.Value(1)); // tela inteira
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
    // saída com ease-in: começa devagar e acelera para fora
    Animated.timing(fade, { toValue: 0, duration: still ? 200 : OUT, easing: EASE.in, useNativeDriver: native }).start(() => doneRef.current());
  };

  useEffect(() => {
    if (still) {
      show.setValue(1);
      swap.setValue(1);
      const t = setTimeout(finish, 900);
      return () => clearTimeout(t);
    }
    Animated.sequence([
      Animated.timing(show, { toValue: 1, duration: IN, easing: ease, useNativeDriver: native }),
      // a troca começa um pouco antes do olho fechar e termina depois que ele abre
      Animated.delay(BLINK - IN - 120),
      Animated.timing(swap, { toValue: 1, duration: SWAP, easing: Easing.inOut(Easing.cubic), useNativeDriver: native }),
    ]).start();
    const t = setTimeout(finish, OUT_AT);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [still]);

  const eyeStyle = {
    opacity: show,
    transform: [{ scale: show.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1] }) }],
  };
  const oldText = {
    opacity: Animated.multiply(show, swap.interpolate({ inputRange: [0, 0.55, 1], outputRange: [1, 0, 0] })),
    transform: [
      { translateY: show.interpolate({ inputRange: [0, 1], outputRange: [6, 0] }) },
      { translateY: swap.interpolate({ inputRange: [0, 1], outputRange: [0, -6] }) },
      { scale: swap.interpolate({ inputRange: [0, 1], outputRange: [1, 0.97] }) },
    ],
  };
  const newText = {
    opacity: swap.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, 0, 1] }),
    transform: [
      { translateY: swap.interpolate({ inputRange: [0, 1], outputRange: [6, 0] }) },
      { scale: swap.interpolate({ inputRange: [0, 1], outputRange: [1.03, 1] }) },
    ],
  };

  return (
    <Animated.View style={[s.root, { opacity: fade }]} pointerEvents={gone ? 'none' : 'auto'}>
      <Pressable style={s.tap} onPress={finish} accessibilityRole="button" accessibilityLabel="Meu mimo. Toque para entrar">
        <Animated.View style={eyeStyle}>
          <EyeLogo width={128} blink={!still} blinkAt={BLINK} shutFor={SHUT} />
        </Animated.View>
        <View style={s.words}>
          <Animated.Text style={[s.word, oldText]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            Me mimei
          </Animated.Text>
          <Animated.Text style={[s.word, s.abs, newText]}>Meu mimo</Animated.Text>
        </View>
      </Pressable>
    </Animated.View>
  );
}

const s = StyleSheet.create({
  root: { ...StyleSheet.absoluteFill, backgroundColor: C.bg, zIndex: 10 },
  tap: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14 },
  words: { height: 50, minWidth: 220, alignItems: 'center', justifyContent: 'center' },
  word: { fontFamily: F.serifItalic, fontSize: 38, lineHeight: 46, letterSpacing: -0.3, color: C.ink, textAlign: 'center' },
  abs: { position: 'absolute', left: 0, right: 0 },
});
