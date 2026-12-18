import { router } from 'expo-router';
import type React from 'react';
import { Children, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  Animated,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { hhmm } from '@/domain/dates';
import { parseTime } from '@/domain/hours';
import { useMimo } from '@/store/useMimo';

import { EyeLogo, Icon } from './Icon';
import { DUR, EASE, NATIVE, STAGGER, usePressScale, useReducedMotion, useToggleAnim } from './motion';
import type { IconName } from './svgData';
import { C, F, HAIR, MAX_W, R, T, WEB_BADGE_SPACE } from './theme';

const APress = Animated.createAnimatedComponent(Pressable);

/**
 * Entrada suave (fade + sobe 8 px, ease-out). Em lista, cada item entra
 * {@link STAGGER} ms depois do anterior, nunca tudo junto. Só na montagem:
 * trocar de aba de novo não anima (frequência de uso).
 */
export function Appear({ index = 0, children, style }: { index?: number; children: ReactNode; style?: ViewStyle }) {
  const still = useReducedMotion();
  const [v] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.timing(v, {
      toValue: 1,
      duration: still ? DUR.fast : DUR.base,
      delay: Math.min(index, 6) * STAGGER,
      easing: EASE.out,
      useNativeDriver: NATIVE,
    }).start();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const move = still ? [] : [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }];
  return <Animated.View style={[style, { opacity: v, transform: move }]}>{children}</Animated.View>;
}

/** Área de toque que afunda um pouco ao apertar (para chips e cartões próprios das telas). */
export function Tap({ style, children, scaleTo = 0.95, ...props }: Omit<React.ComponentProps<typeof Pressable>, 'style' | 'children'> & { style?: ViewStyle | ViewStyle[]; children: ReactNode; scaleTo?: number }) {
  const press = usePressScale(scaleTo);
  return (
    <APress {...props} onPressIn={press.onPressIn} onPressOut={press.onPressOut} style={[style, press.style]}>
      {children}
    </APress>
  );
}

/** Tela de aba: cabeçalho com o olho + nome do espaço, sino e avatar. */
export function TabScreen({ title, subtitle, children, action }: { title: string; subtitle?: string; children: ReactNode; action?: ReactNode }) {
  const name = useMimo((s) => s.settings.businessName);
  const owner = useMimo((s) => s.settings.ownerName);
  return (
    <SafeAreaView edges={['top']} style={st.root}>
      <View style={st.col}>
        <View style={st.brand}>
          <Pressable accessibilityLabel={`Mimo, início. ${name}`} onPress={() => router.navigate('/')} style={st.brandLeft}>
            <EyeLogo width={36} />
            <View>
              <Text style={st.brandName}>mimo</Text>
              <Text style={st.brandSpace} numberOfLines={1}>{name}</Text>
            </View>
          </Pressable>
          <Pressable accessibilityLabel="Ajustes e conta" onPress={() => router.push('/ajustes')} hitSlop={6} style={({ pressed }) => [st.avatar, pressed && { backgroundColor: C.line }]}>
            <Text style={st.avatarT}>{owner.slice(0, 1).toUpperCase()}</Text>
          </Pressable>
        </View>
        <ScrollView contentContainerStyle={st.scroll}>
          <Appear style={st.titleRow}>
            <View style={{ flex: 1 }}>
              <Text style={T.display}>{title}</Text>
              {subtitle ? <Text style={[T.sub, { marginTop: 6 }]}>{subtitle}</Text> : null}
            </View>
            {action}
          </Appear>
          {Children.toArray(children).map((child, i) => (
            <Appear key={(child as { key?: string }).key ?? i} index={i + 1}>
              {child}
            </Appear>
          ))}
        </ScrollView>
      </View>
    </SafeAreaView>
  );
}

/** Tela interna (com voltar). O título vai no cabeçalho da pilha. */
export function Page({ children, footer }: { children: ReactNode; footer?: ReactNode }) {
  return (
    <View style={st.root}>
      <ScrollView contentContainerStyle={[st.scroll, { paddingTop: 16 }]} keyboardShouldPersistTaps="handled">
        <Appear style={st.col}>{children}</Appear>
      </ScrollView>
      {footer ? (
        <SafeAreaView edges={['bottom']} style={[st.footer, { paddingBottom: 16 + WEB_BADGE_SPACE }]}>
          <View style={[st.col, { gap: 8 }]}>{footer}</View>
        </SafeAreaView>
      ) : null}
    </View>
  );
}

export function Section({ title, link, onLink, children }: { title?: string; link?: string; onLink?: () => void; children: ReactNode }) {
  return (
    <View style={{ gap: 12 }}>
      {title ? (
        <View style={st.secH}>
          <Text style={T.title}>{title}</Text>
          {link ? (
            <Pressable onPress={onLink} hitSlop={12} style={({ pressed }) => pressed && { opacity: 0.5 }}>
              <Text style={st.link}>{link}</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
      {children}
    </View>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  return <View style={[st.card, style]}>{children}</View>;
}

export function List({ children }: { children: ReactNode }) {
  return <View style={st.list}>{children}</View>;
}

export function Row({
  title,
  sub,
  value,
  left,
  onPress,
  first,
  chevron = !!onPress,
}: {
  title: string;
  sub?: string;
  value?: string;
  left?: ReactNode;
  onPress?: () => void;
  first?: boolean;
  chevron?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      style={({ pressed }) => [st.row, !first && st.rowBorder, pressed && { backgroundColor: C.press }]}
    >
      {left}
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Text style={st.rowT} numberOfLines={1}>{title}</Text>
        {sub ? <Text style={T.sub}>{sub}</Text> : null}
      </View>
      {value ? <Text style={st.rowV}>{value}</Text> : null}
      {chevron ? <Icon name="chev" size={18} color={C.faint} /> : null}
    </Pressable>
  );
}

export function Avatar({ name }: { name: string }) {
  const ini = name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('');
  return (
    <View style={st.av}>
      <Text style={st.avT}>{ini}</Text>
    </View>
  );
}

export function IconBox({ name }: { name: IconName }) {
  return (
    <View style={st.ic}>
      <Icon name={name} size={19} color={C.ink2} stroke={1.3} />
    </View>
  );
}

type Tone = 'ok' | 'warn' | 'info' | 'bad' | 'neutral';
export function Status({ label, tone = 'neutral' }: { label: string; tone?: Tone }) {
  const c = C[tone];
  return (
    <View style={[st.status, { backgroundColor: c.bg }]}>
      <View style={[st.dot, { backgroundColor: c.fg }]} />
      <Text style={{ fontSize: 12, fontWeight: '500', color: c.fg }}>{label}</Text>
    </View>
  );
}

export function Button({
  label,
  onPress,
  kind = 'primary',
  small,
  icon,
  disabled,
}: {
  label: string;
  onPress: () => void;
  kind?: 'primary' | 'secondary' | 'ghost' | 'danger';
  small?: boolean;
  icon?: IconName;
  disabled?: boolean;
}) {
  const bg = { primary: C.ink, secondary: C.surface, ghost: C.fill, danger: C.bad.bg }[kind];
  const fg = { primary: C.surface, secondary: C.ink, ghost: C.ink, danger: C.bad.fg }[kind];
  const press = usePressScale(0.96);
  return (
    <APress
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      onPress={onPress}
      onPressIn={press.onPressIn}
      onPressOut={press.onPressOut}
      disabled={disabled}
      style={[
        st.btn,
        small && st.btnSm,
        { backgroundColor: bg, opacity: disabled ? 0.4 : 1 },
        kind === 'secondary' && { borderWidth: HAIR, borderColor: C.ink },
        press.style,
      ]}
    >
      {icon ? <Icon name={icon} size={17} color={fg} stroke={1.5} /> : null}
      <Text style={{ color: fg, fontWeight: '500', letterSpacing: 0.2, fontSize: small ? 14 : 15 }}>{label}</Text>
    </APress>
  );
}

export function Pill({ label, selected, onPress }: { label: string; selected?: boolean; onPress: () => void }) {
  const press = usePressScale(0.95);
  return (
    <APress
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected }}
      onPress={onPress}
      onPressIn={press.onPressIn}
      onPressOut={press.onPressOut}
      style={[st.pill, selected && st.pillSel, press.style]}
    >
      <Text style={{ fontSize: 14, fontWeight: '500', color: selected ? C.surface : C.ink }}>{label}</Text>
    </APress>
  );
}

export function Option({ label, sub, selected, onPress, multi }: { label: string; sub?: string; selected: boolean; onPress: () => void; multi?: boolean }) {
  const press = usePressScale(0.98);
  // marcar dá um "pop" no check (1 → 1,15 → 1): feedback sem atrapalhar a lista
  const pop = useToggleAnim(selected, DUR.base);
  const popScale = pop.interpolate({ inputRange: [0, 0.6, 1], outputRange: [1, 1.15, 1] });
  return (
    <APress
      accessibilityRole={multi ? 'checkbox' : 'radio'}
      accessibilityState={multi ? { checked: selected } : { selected }}
      onPress={onPress}
      onPressIn={press.onPressIn}
      onPressOut={press.onPressOut}
      style={[st.opt, selected && st.optSel, press.style]}
    >
      <Animated.View style={[multi ? st.ck : st.rd, selected && (multi ? st.ckSel : st.rdSel), { transform: [{ scale: popScale }] }]}>
        {multi && selected ? <Icon name="check" size={13} color={C.surface} stroke={2} /> : null}
      </Animated.View>
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: 15, fontWeight: '500', color: C.ink }}>{label}</Text>
        {sub ? <Text style={T.sub}>{sub}</Text> : null}
      </View>
    </APress>
  );
}

/** Escolha entre poucas opções. O fundo branco desliza até a escolhida (ease-in-out). */
export function Segmented<T extends string>({ value, options, onChange }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  const idx = Math.max(0, options.findIndex((o) => o.value === value));
  const [w, setW] = useState(0);
  const segW = w ? (w - 6 - 3 * (options.length - 1)) / options.length : 0;
  const [x] = useState(() => new Animated.Value(0));
  const still = useReducedMotion();
  const placed = useRef(false);
  useEffect(() => {
    if (!segW) return;
    const to = idx * (segW + 3);
    if (!placed.current || still) {
      placed.current = true;
      x.setValue(to);
      return;
    }
    Animated.timing(x, { toValue: to, duration: DUR.base, easing: EASE.inOut, useNativeDriver: NATIVE }).start();
  }, [idx, segW, still, x]);
  return (
    <View style={st.seg} accessibilityRole="tablist" onLayout={(e) => setW(e.nativeEvent.layout.width)}>
      {segW ? <Animated.View pointerEvents="none" style={[st.segInd, { width: segW, transform: [{ translateX: x }] }]} /> : null}
      {options.map((o) => (
        <Pressable
          key={o.value}
          accessibilityRole="tab"
          accessibilityState={{ selected: value === o.value }}
          onPress={() => onChange(o.value)}
          style={[st.segB, !segW && value === o.value && st.segSel]}
        >
          <Text style={{ fontSize: 14, fontWeight: '500', color: value === o.value ? C.ink : C.muted }}>{o.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

/**
 * Campo de texto. Borda escura quando está digitando (foco visível) e, com
 * `error`, borda e texto vermelhos com a mensagem embaixo.
 */
export function Field({ label, hint, error, onFocus, onBlur, ...props }: TextInputProps & { label: string; hint?: string; error?: string }) {
  const [focus, setFocus] = useState(false);
  return (
    <View style={{ gap: 6 }}>
      <Text style={[T.label, error ? { color: C.bad.fg } : null]}>{label}</Text>
      <TextInput
        placeholderTextColor={C.faint}
        accessibilityLabel={label}
        {...props}
        onFocus={(e) => {
          setFocus(true);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocus(false);
          onBlur?.(e);
        }}
        style={[
          st.input,
          props.multiline && { minHeight: 88, paddingTop: 12, textAlignVertical: 'top' },
          focus && st.inputFocus,
          error ? st.inputBad : null,
        ]}
      />
      {error ? <Text style={[T.sub, { color: C.bad.fg }]}>{error}</Text> : hint ? <Text style={T.sub}>{hint}</Text> : null}
    </View>
  );
}

/** Caixa de hora "14:00": aceita 14, 1430 ou 14h30 e arruma ao sair. */
export function TimeField({ value, onChange, label }: { value: string; onChange: (t: string) => void; label: string }) {
  const bad = parseTime(value) == null;
  return (
    <TextInput
      accessibilityLabel={label}
      value={value}
      onChangeText={onChange}
      onBlur={() => {
        const m = parseTime(value);
        if (m != null) onChange(hhmm(m));
      }}
      inputMode="numeric"
      maxLength={5}
      selectTextOnFocus
      style={[st.timeIn, bad && { borderColor: C.bad.fg }]}
    />
  );
}

/** Liga/desliga no visual do protótipo. */
export function Toggle({ value, onChange, label }: { value: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: value }}
      onPress={() => onChange(!value)}
      hitSlop={10}
    >
      <ToggleTrack value={value} />
    </Pressable>
  );
}

function ToggleTrack({ value }: { value: boolean }) {
  // a bolinha desliza (ease-in-out) e o fundo escurece junto
  const v = useToggleAnim(value);
  return (
    <Animated.View style={[st.sw, { backgroundColor: v.interpolate({ inputRange: [0, 1], outputRange: [C.fill2, C.ink] }) }]}>
      <Animated.View style={[st.swKnob, { left: 2, transform: [{ translateX: v.interpolate({ inputRange: [0, 1], outputRange: [0, 18] }) }] }]} />
    </Animated.View>
  );
}

/** Folha que sobe de baixo (ajuste manual, compra...). */
/**
 * Folha que sobe de baixo (ajuste manual, compra...). O fundo escurece com
 * fade e só a folha sobe (ease-out ao entrar, ease-in mais curto ao sair).
 */
export function Sheet({ visible, onClose, title, sub, children }: { visible: boolean; onClose: () => void; title: string; sub?: string; children: ReactNode }) {
  const [mounted, setMounted] = useState(visible);
  const [v] = useState(() => new Animated.Value(0));
  const still = useReducedMotion();
  // abre na hora; fecha só depois da animação de saída
  if (visible && !mounted) setMounted(true);
  useEffect(() => {
    if (visible) {
      Animated.timing(v, { toValue: 1, duration: DUR.sheet, easing: EASE.out, useNativeDriver: NATIVE }).start();
    } else {
      Animated.timing(v, { toValue: 0, duration: DUR.out, easing: EASE.in, useNativeDriver: NATIVE }).start(({ finished }) => {
        if (finished) setMounted(false);
      });
    }
  }, [visible, v]);
  const slide = still ? [] : [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [420, 0] }) }];
  return (
    <Modal visible={mounted} transparent animationType="none" onRequestClose={onClose} statusBarTranslucent>
      <View style={{ flex: 1 }}>
        <Animated.View style={[StyleSheet.absoluteFill, st.scrim, { opacity: v }]} />
        <Pressable accessibilityLabel="Fechar" accessibilityRole="button" style={{ flex: 1 }} onPress={onClose} />
        <Animated.View style={[st.sheet, { opacity: still ? v : 1, transform: slide }]}>
          <SafeAreaView edges={['bottom']}>
            <ScrollView contentContainerStyle={[st.col, { gap: 14, padding: 16 }]} keyboardShouldPersistTaps="handled">
              <View style={st.grab} />
              <View style={{ gap: 4 }}>
                <Text style={[T.title, { fontSize: 22, lineHeight: 28 }]}>{title}</Text>
                {sub ? <Text style={T.sub}>{sub}</Text> : null}
              </View>
              {children}
            </ScrollView>
          </SafeAreaView>
        </Animated.View>
      </View>
    </Modal>
  );
}

export function Kpis({ items }: { items: { label: string; value: string }[] }) {
  return (
    <View style={st.kpis}>
      {items.map((k, i) => (
        <View key={k.label} style={[st.kpi, i === 0 && { paddingLeft: 0 }, i > 0 && { borderLeftWidth: HAIR, borderLeftColor: C.line }]}>
          {/* a serifada é larga: valores longos descem um tamanho para caber sem cortar */}
          <Text style={[st.kpiV, k.value.length > 7 && st.kpiVLong]} numberOfLines={1} adjustsFontSizeToFit>{k.value}</Text>
          <Text style={T.sub}>{k.label}</Text>
        </View>
      ))}
    </View>
  );
}

/** Estado vazio desenhado: ícone leve + frase que diz o próximo passo. */
export function Empty({ text, icon }: { text: string; icon?: IconName }) {
  return (
    <Card style={{ paddingVertical: 28, paddingHorizontal: 20, alignItems: 'center', gap: 12 }}>
      {icon ? (
        <View style={st.emptyIc}>
          <Icon name={icon} size={20} color={C.muted} stroke={1.3} />
        </View>
      ) : null}
      <Text style={[T.sub, { textAlign: 'center', maxWidth: 320 }]}>{text}</Text>
    </Card>
  );
}

export function SumLine({ label, value, bold }: { label: string; value: string; bold?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
      <Text style={[T.body, bold && { fontWeight: '600' }]}>{label}</Text>
      <Text style={[T.body, bold && { fontWeight: '600' }]}>{value}</Text>
    </View>
  );
}

export const st = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg },
  col: { width: '100%', maxWidth: MAX_W, alignSelf: 'center', flex: 1 },
  brand: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingTop: 10, paddingBottom: 12, gap: 10, borderBottomWidth: HAIR, borderBottomColor: C.line },
  brandLeft: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  brandName: { fontFamily: F.serifItalic, fontSize: 22, color: C.ink, lineHeight: 24, letterSpacing: -0.2 },
  brandSpace: { fontSize: 10, fontWeight: '500', color: C.muted, letterSpacing: 1.6, marginTop: 1 },
  avatar: { width: 36, height: 36, borderRadius: 18, borderWidth: HAIR, borderColor: C.ink2, alignItems: 'center', justifyContent: 'center' },
  avatarT: { fontFamily: F.serif, fontSize: 16, color: C.ink },
  scroll: { paddingHorizontal: 20, paddingTop: 24, paddingBottom: 48, gap: 36 },
  titleRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 12 },
  footer: { backgroundColor: C.bg, borderTopWidth: HAIR, borderTopColor: C.line, padding: 16 },
  secH: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  link: { fontSize: 13, fontWeight: '500', color: C.ink2, textDecorationLine: 'underline' },
  card: { backgroundColor: C.surface, borderWidth: HAIR, borderColor: C.line, borderRadius: R.card, padding: 18 },
  list: { backgroundColor: C.surface, borderWidth: HAIR, borderColor: C.line, borderRadius: R.card, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 60, paddingHorizontal: 16, paddingVertical: 14 },
  rowBorder: { borderTopWidth: HAIR, borderTopColor: C.lineSoft },
  rowT: { fontSize: 15, fontWeight: '500', color: C.ink },
  rowV: { fontSize: 15, fontWeight: '500', color: C.ink },
  av: { width: 40, height: 40, borderRadius: 20, borderWidth: HAIR, borderColor: C.line, backgroundColor: C.fill, alignItems: 'center', justifyContent: 'center' },
  avT: { fontFamily: F.serif, fontSize: 15, color: C.ink2, letterSpacing: 0.3 },
  ic: { width: 38, height: 38, borderRadius: 19, borderWidth: HAIR, borderColor: C.line, alignItems: 'center', justifyContent: 'center' },
  status: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 4, paddingHorizontal: 10, borderRadius: 999, alignSelf: 'flex-start' },
  dot: { width: 5, height: 5, borderRadius: 3 },
  btn: { minHeight: 50, paddingHorizontal: 18, borderRadius: R.btn, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  btnSm: { minHeight: 40, paddingHorizontal: 16 },
  pill: { minHeight: 44, paddingHorizontal: 16, borderRadius: 999, borderWidth: HAIR, borderColor: C.line, backgroundColor: C.surface, alignItems: 'center', justifyContent: 'center' },
  pillSel: { backgroundColor: C.ink, borderColor: C.ink },
  opt: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 58, paddingVertical: 12, paddingHorizontal: 14, borderRadius: R.card, borderWidth: HAIR, borderColor: C.line, backgroundColor: C.surface },
  optSel: { borderColor: C.ink },
  rd: { width: 18, height: 18, borderRadius: 9, borderWidth: HAIR, borderColor: C.faint },
  rdSel: { borderWidth: 5, borderColor: C.ink },
  ck: { width: 20, height: 20, borderRadius: 4, borderWidth: HAIR, borderColor: C.faint, alignItems: 'center', justifyContent: 'center' },
  ckSel: { backgroundColor: C.ink, borderColor: C.ink },
  seg: { flexDirection: 'row', backgroundColor: C.fill, borderRadius: 999, padding: 3, gap: 3 },
  segB: { flex: 1, minHeight: 40, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  segInd: { position: 'absolute', top: 3, bottom: 3, left: 3, borderRadius: 999, backgroundColor: C.surface, borderWidth: HAIR, borderColor: C.line },
  segSel: { backgroundColor: C.surface, borderWidth: HAIR, borderColor: C.line },
  input: { minHeight: 50, borderRadius: R.input, borderWidth: HAIR, borderColor: C.line, paddingHorizontal: 14, fontSize: 16, color: C.ink, backgroundColor: C.surface },
  inputFocus: { borderColor: C.ink },
  inputBad: { borderColor: C.bad.fg },
  emptyIc: { width: 44, height: 44, borderRadius: 22, borderWidth: HAIR, borderColor: C.line, alignItems: 'center', justifyContent: 'center' },
  kpis: { flexDirection: 'row', borderTopWidth: HAIR, borderBottomWidth: HAIR, borderColor: C.line },
  kpi: { flex: 1, paddingVertical: 16, paddingHorizontal: 10, gap: 4 },
  kpiV: { fontFamily: F.serif, fontSize: 24, lineHeight: 30, color: C.ink },
  kpiVLong: { fontSize: 17, lineHeight: 30, letterSpacing: -0.3 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  sw: { width: 44, height: 26, borderRadius: 13, flexShrink: 0 },
  swKnob: { position: 'absolute', top: 2, width: 22, height: 22, borderRadius: 11, backgroundColor: C.surface, shadowColor: C.ink, shadowOpacity: 0.12, shadowRadius: 2, shadowOffset: { width: 0, height: 1 } },
  scrim: { backgroundColor: 'rgba(43,31,25,0.32)' },
  sheet: { backgroundColor: C.bg, borderTopLeftRadius: 18, borderTopRightRadius: 18, maxHeight: '88%', overflow: 'hidden' },
  grab: { alignSelf: 'center', width: 36, height: 3, borderRadius: 2, backgroundColor: C.fill2 },
  timeIn: { flex: 1, minWidth: 0, minHeight: 42, borderRadius: R.input, borderWidth: HAIR, borderColor: C.line, paddingHorizontal: 10, fontSize: 15, fontWeight: '500', color: C.ink, backgroundColor: C.surface, textAlign: 'center' },
});
