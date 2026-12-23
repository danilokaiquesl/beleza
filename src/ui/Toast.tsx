import { useEffect, useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { create } from 'zustand';

import { Icon } from './Icon';
import { DUR, EASE, NATIVE, useReducedMotion } from './motion';
import { Text } from './Text';
import { C } from './theme';

// Aviso curto depois de salvar ("Cliente salva"). Some sozinho em ~2,4 s.
// Feedback imediato (Doherty) + ação secundária: o check confirma sem pedir nada.

interface ToastState {
  msg: string | null;
  n: number;
  show: (msg: string) => void;
  clear: (n: number) => void;
}

const useToast = create<ToastState>((set) => ({
  msg: null,
  n: 0,
  show: (msg) => set((s) => ({ msg, n: s.n + 1 })),
  // só limpa se nenhum aviso novo chegou enquanto este saía
  clear: (n) => set((s) => (s.n === n ? { msg: null } : s)),
}));

/** Mostra um aviso de sucesso embaixo da tela. */
export function toast(msg: string) {
  useToast.getState().show(msg);
}

const VISIBLE = 2400;

export function ToastHost() {
  const { msg, n, clear } = useToast();
  const insets = useSafeAreaInsets();
  const still = useReducedMotion();
  const [v] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (!msg) return;
    v.stopAnimation();
    v.setValue(0);
    Animated.timing(v, { toValue: 1, duration: DUR.base, easing: EASE.out, useNativeDriver: NATIVE }).start();
    const t = setTimeout(() => {
      Animated.timing(v, { toValue: 0, duration: DUR.out, easing: EASE.in, useNativeDriver: NATIVE }).start(({ finished }) => {
        if (finished) clear(n);
      });
    }, VISIBLE);
    return () => clearTimeout(t);
  }, [msg, n, v, clear]);

  if (!msg) return null;
  const shown = msg;
  const move = still ? [] : [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }) }];
  return (
    <View pointerEvents="none" style={[s.wrap, { bottom: Math.max(insets.bottom, 12) + 72 }]}>
      <Animated.View accessibilityLiveRegion="polite" accessibilityRole="alert" style={[s.toast, { opacity: v, transform: move }]}>
        <View style={s.ok}>
          <Icon name="check" size={13} color={C.ink} stroke={2} />
        </View>
        <Text style={s.t}>{shown}</Text>
      </Animated.View>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { position: 'absolute', left: 16, right: 16, alignItems: 'center', zIndex: 20 },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    maxWidth: 420,
    paddingVertical: 12,
    paddingLeft: 12,
    paddingRight: 16,
    borderRadius: 999,
    backgroundColor: C.ink,
    shadowColor: C.ink,
    shadowOpacity: 0.16,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
  },
  ok: { width: 22, height: 22, borderRadius: 11, backgroundColor: C.surface, alignItems: 'center', justifyContent: 'center' },
  t: { color: C.surface, fontSize: 14, fontWeight: '500', letterSpacing: 0.2 },
});
