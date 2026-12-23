import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform } from 'react-native';

// Regras de movimento do Me Mimei (skill animacao-ux):
// - toque responde em até 100 ms; interface entre 150 e 300 ms; folha/tela até ~300 ms
// - entrar com ease-out, sair com ease-in, mover na tela com ease-in-out
// - só transform e opacity; com "reduzir movimento" ligado, só fade curto ou nada
// - o que se usa toda hora (trocar aba, marcar opção) quase não anima

export const DUR = {
  tap: 90, // apertar
  fast: 160, // trocar estado (liga/desliga, opção)
  base: 220, // aparecer na tela
  sheet: 280, // folha que sobe
  out: 180, // sair é mais rápido que entrar
} as const;

export const EASE = {
  out: Easing.bezier(0.22, 1, 0.36, 1),
  in: Easing.bezier(0.4, 0, 1, 1),
  inOut: Easing.bezier(0.65, 0, 0.35, 1),
} as const;

/** No web o Animated roda em JS; no celular, na thread nativa. */
export const NATIVE = Platform.OS !== 'web';

/** Escalonamento entre itens de uma lista que entra (principio de encenação). */
export const STAGGER = 40;

let reduced = false;
AccessibilityInfo.isReduceMotionEnabled?.()
  .then((v) => {
    reduced = v;
  })
  .catch(() => {});

/** Lê "reduzir movimento" do sistema e acompanha mudanças. */
export function useReducedMotion(): boolean {
  const [on, setOn] = useState(reduced);
  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled?.()
      .then((v) => {
        reduced = v;
        if (alive) setOn(v);
      })
      .catch(() => {});
    const sub = AccessibilityInfo.addEventListener?.('reduceMotionChanged', (v: boolean) => {
      reduced = v;
      setOn(v);
    });
    return () => {
      alive = false;
      sub?.remove?.();
    };
  }, []);
  return on;
}

/**
 * Apertar e soltar com um "afundar" leve (comprime e estica): desce rápido
 * e volta com mola curta, sem passar muito do tamanho normal.
 */
export function usePressScale(to = 0.96) {
  const [scale] = useState(() => new Animated.Value(1));
  const still = useReducedMotion();
  const onPressIn = () => {
    if (still) return;
    Animated.timing(scale, { toValue: to, duration: DUR.tap, easing: EASE.out, useNativeDriver: NATIVE }).start();
  };
  const onPressOut = () => {
    if (still) return;
    Animated.spring(scale, { toValue: 1, stiffness: 420, damping: 22, mass: 0.6, useNativeDriver: NATIVE }).start();
  };
  return { style: { transform: [{ scale }] }, onPressIn, onPressOut };
}

/** Valor que anda de 0 a 1 (ou volta) quando `on` muda. */
export function useToggleAnim(on: boolean, duration: number = DUR.fast) {
  const [v] = useState(() => new Animated.Value(on ? 1 : 0));
  const still = useReducedMotion();
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (still) {
      v.setValue(on ? 1 : 0);
      return;
    }
    Animated.timing(v, { toValue: on ? 1 : 0, duration, easing: EASE.inOut, useNativeDriver: false }).start();
  }, [on, duration, still, v]);
  return v;
}
