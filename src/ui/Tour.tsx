import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Animated, Modal, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';

import { placeCard, placeCardBeside, TOUR, type Rect } from '@/domain/tour';
import { usePrefs, useTour } from '@/store/usePrefs';

import { useDesktop } from './desktop';
import { Button, Card, IconBox, st } from './kit';
import { DUR, EASE, NATIVE, useReducedMotion } from './motion';
import { Text } from './Text';
import { toast } from './Toast';
import { measureSpot } from './tourSpots';
import { C, HAIR, R, T } from './theme';

const PAD = 5; // folga em volta do destaque
const VEIL = 3000; // borda enorme: escurece tudo menos o buraco
const TRIES = 40;

/** Leva a pessoa por cada função, com a tela de verdade atrás. Fica no layout das abas. */
export function TourHost() {
  const step = useTour((s) => s.step);
  const go = useTour((s) => s.go);
  const { width, height } = useWindowDimensions();
  const desktop = useDesktop();
  const still = useReducedMotion();
  const [shown, setShown] = useState<{ step: number; rect: Rect } | null>(null);
  const [fade] = useState(() => new Animated.Value(0));
  const [card] = useState(() => new Animated.Value(0));
  const [pos] = useState(() => new Animated.ValueXY());

  const running = step != null;
  if (!running && shown) setShown(null);

  useEffect(() => {
    if (step != null) router.navigate(TOUR[step].route);
  }, [step]);

  // espera o destaque aparecer na tela e mede; mede de novo se a janela mudar
  useEffect(() => {
    if (step == null) return;
    let alive = true;
    let frame = 0;
    const look = async (tries: number) => {
      const rect = await measureSpot(TOUR[step].target);
      if (!alive) return;
      if (rect) setShown({ step, rect });
      else if (tries > 0) frame = requestAnimationFrame(() => look(tries - 1));
      else go(null); // sem onde apontar, melhor não prender a pessoa
    };
    frame = requestAnimationFrame(() => look(TRIES));
    return () => {
      alive = false;
      cancelAnimationFrame(frame);
    };
  }, [step, width, height, go]);

  const at = shown?.step;
  const x = (shown?.rect.x ?? 0) - PAD;
  const y = (shown?.rect.y ?? 0) - PAD;
  const visible = at != null;

  useEffect(() => {
    if (!visible) return;
    fade.setValue(0);
    Animated.timing(fade, { toValue: 1, duration: DUR.base, easing: EASE.out, useNativeDriver: NATIVE }).start();
  }, [visible, fade]);

  // o destaque desliza até o próximo ponto e o texto novo entra com fade
  useEffect(() => {
    if (at == null) return;
    if (at === 0 || still) pos.setValue({ x, y });
    else Animated.timing(pos, { toValue: { x, y }, duration: DUR.sheet, easing: EASE.inOut, useNativeDriver: NATIVE }).start();
  }, [at, x, y, still, pos]);
  useEffect(() => {
    if (at == null) return;
    card.setValue(0);
    Animated.timing(card, { toValue: 1, duration: DUR.base, easing: EASE.out, useNativeDriver: NATIVE }).start();
  }, [at, card]);

  if (!shown) return null;

  const stop = TOUR[shown.step];
  const last = shown.step === TOUR.length - 1;
  const w = shown.rect.width + PAD * 2;
  const h = shown.rect.height + PAD * 2;
  const radius = Math.min(18, h / 2);
  const round = stop.target === 'add' || stop.target === 'avatar' ? h / 2 : radius;

  const finish = () => {
    usePrefs.getState().set({ tourSeen: true });
    go(null);
    router.navigate('/');
  };
  const skip = () => {
    finish();
    toast('Para rever o tour, abra Ajustes');
  };
  const next = () => (last ? finish() : go(shown.step + 1));

  return (
    <Modal visible transparent animationType="none" onRequestClose={skip} statusBarTranslucent navigationBarTranslucent>
      <Animated.View style={[s.root, { opacity: fade }]}>
        <Animated.View pointerEvents="none" style={[s.hole, { transform: pos.getTranslateTransform() }]}>
          <View style={[s.veil, { width: w + VEIL * 2, height: h + VEIL * 2, borderRadius: VEIL + round }]} />
          <View style={[s.ring, { width: w, height: h, borderRadius: round }]} />
        </Animated.View>
        {/* tocar no que está em destaque também segue */}
        <Pressable accessible={false} tabIndex={-1} onPress={next} style={{ position: 'absolute', left: x, top: y, width: w, height: h }} />

        <Animated.View style={[s.card, (desktop ? placeCardBeside : placeCard)({ x, y, width: w, height: h }, { width, height }), { opacity: card }]}>
          <ScrollView style={{ flexGrow: 0, flexShrink: 1 }} contentContainerStyle={{ gap: 6 }}>
            <View accessibilityLiveRegion="polite" style={{ gap: 6 }}>
              <Text style={T.sub}>{shown.step + 1} de {TOUR.length}</Text>
              <Text accessibilityRole="header" style={T.title}>{stop.title}</Text>
              <Text style={T.body}>{stop.text}</Text>
            </View>
          </ScrollView>
          <View style={s.actions}>
            {last ? null : (
              <Pressable accessibilityRole="button" onPress={skip} style={s.skip}>
                <Text style={st.link}>Pular tour</Text>
              </Pressable>
            )}
            <View style={{ flex: 1 }} />
            {shown.step > 0 ? <Button small kind="secondary" label="Voltar" onPress={() => go(shown.step - 1)} /> : null}
            <Button small label={last ? 'Começar' : 'Próximo'} onPress={next} />
          </View>
        </Animated.View>
      </Animated.View>
    </Modal>
  );
}

/** Mostrar o convite no Hoje? Só para quem já usava o Me Mimei antes do tour ou parou no meio. */
export function useTourInvite(): boolean {
  const seen = usePrefs((s) => s.tourSeen);
  const running = useTour((s) => s.step != null);
  // antes de ler o aparelho, "não viu" ainda não quer dizer nada
  const [read, setRead] = useState(() => usePrefs.persist.hasHydrated());
  useEffect(() => usePrefs.persist.onFinishHydration(() => setRead(true)), []);
  return read && !seen && !running;
}

export function TourInvite() {
  const set = usePrefs((s) => s.set);
  const go = useTour((s) => s.go);
  return (
    <Card style={{ gap: 14 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <IconBox name="spark" />
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={{ fontSize: 15.5, fontWeight: '600', color: C.ink }}>Conheça o Me Mimei</Text>
          <Text style={T.sub}>Um tour rápido, em {TOUR.length} paradas, por tudo o que ele faz.</Text>
        </View>
      </View>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Button small kind="secondary" label="Ver o tour" onPress={() => go(0)} />
        <Button small kind="ghost" label="Agora não" onPress={() => set({ tourSeen: true })} />
      </View>
    </Card>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, overflow: 'hidden' },
  hole: { position: 'absolute', left: 0, top: 0 },
  veil: { position: 'absolute', left: -VEIL, top: -VEIL, borderWidth: VEIL, borderColor: C.scrim },
  ring: { position: 'absolute', left: 0, top: 0, borderWidth: 2, borderColor: C.blush },
  card: { position: 'absolute', backgroundColor: C.surface, borderRadius: R.card, borderWidth: HAIR, borderColor: C.line, padding: 16, gap: 14 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  skip: { minHeight: 44, justifyContent: 'center' },
});
