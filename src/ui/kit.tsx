import { router } from 'expo-router';
import type React from 'react';
import { Children, createContext, isValidElement, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  Animated,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { hhmm } from '@/domain/dates';
import { parseTime } from '@/domain/hours';
import { useNotices } from '@/lib/notices';
import { useMimo } from '@/store/useMimo';

import { Icon, Wordmark } from './Icon';
import { InnerMenu } from './InnerMenu';
import { useDesktop } from './desktop';
import { DUR, EASE, NATIVE, STAGGER, usePressScale, useReducedMotion, useToggleAnim } from './motion';
import type { IconName } from './svgData';
import { Text } from './Text';
import { C, F, HAIR, MAX_W, R, T } from './theme';
import { watchUnsaved } from './unsaved';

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

/** Abre e recolhe um pedaço da tela. Fechado, o conteúdo sai da tela e do teclado. */
export function Collapse({ open, children }: { open: boolean; children: ReactNode }) {
  const v = useToggleAnim(open, DUR.base);
  const [h, setH] = useState(0);
  const [mounted, setMounted] = useState(open);
  if (open && !mounted) setMounted(true);
  useEffect(() => {
    if (open) return;
    const t = setTimeout(() => setMounted(false), DUR.base);
    return () => clearTimeout(t);
  }, [open]);
  if (!mounted) return null;
  return (
    <Animated.View style={{ overflow: 'hidden', opacity: v, height: Animated.multiply(v, h) }}>
      <View onLayout={(e) => setH(e.nativeEvent.layout.height)} style={{ flexShrink: 0 }}>{children}</View>
    </Animated.View>
  );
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

/** Bolinha com quantos avisos ela ainda não abriu. */
function Bell() {
  const unread = useNotices((s) => s.items.filter((n) => !n.read_at).length);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={unread ? `Avisos, ${unread} ${unread === 1 ? 'novo' : 'novos'}` : 'Avisos'}
      onPress={() => router.push('/avisos')}
      hitSlop={4}
      style={({ pressed }) => [st.bell, pressed && { backgroundColor: C.soft }]}
    >
      <Icon name="bell" size={23} />
      {unread ? (
        <View style={st.badge}>
          <Text style={st.badgeT}>{unread > 9 ? '9+' : unread}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

/**
 * O que vai para a coluna da direita no computador. No celular não muda nada: o
 * conteúdo fica onde está, na ordem normal. `sticky`: acompanha a rolagem.
 */
export function Side({ children }: { children: ReactNode; sticky?: boolean }) {
  return <>{children}</>;
}

/** Conteúdo empilhado no celular; no computador, os {@link Side} vão para a direita. */
export function Columns({ children, gap, sideWidth = 340, even }: { children: ReactNode; gap: number; sideWidth?: number; even?: boolean }) {
  const desktop = useDesktop();
  if (!desktop) return <View style={{ gap }}>{children}</View>;
  const all = Children.toArray(children);
  const isSide = (c: ReactNode) => isValidElement(c) && c.type === Side;
  const side = all.filter(isSide);
  const main = all.filter((c) => !isSide(c));
  if (!side.length || !main.length) return <View style={{ gap }}>{all}</View>;
  const sticky = side.some((c) => isValidElement<{ sticky?: boolean }>(c) && c.props.sticky);
  return (
    <View style={{ flexDirection: 'row', gap: 32 }}>
      <View style={{ flex: 1, minWidth: 0, gap }}>{main}</View>
      <View style={even ? { flex: 1, minWidth: 0 } : { width: sideWidth }}>
        <View style={[{ gap }, sticky && ({ position: 'sticky', top: 24 } as unknown as ViewStyle)]}>{side}</View>
      </View>
    </View>
  );
}

/** Opções uma embaixo da outra no celular e em duas colunas no computador. */
export function OptionGrid({ children }: { children: ReactNode }) {
  const desktop = useDesktop();
  if (!desktop) return <>{children}</>;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
      {Children.map(children, (c) => (
        <View style={{ width: '48%', flexGrow: 1 }}>{c}</View>
      ))}
    </View>
  );
}

/** Tela de aba: cabeçalho com o logo + nome do espaço, sino e avatar. */
export function TabScreen({ title, subtitle, children, action, avatarRef }: { title: string; subtitle?: string; children: ReactNode; action?: ReactNode; avatarRef?: React.Ref<React.ComponentRef<typeof View>> }) {
  const name = useMimo((s) => s.settings.businessName);
  const owner = useMimo((s) => s.settings.ownerName);
  const desktop = useDesktop();
  if (desktop) {
    // o logo, os avisos e os ajustes ficam no menu lateral
    return (
      <View style={st.root}>
        <ScrollView contentContainerStyle={st.wide}>
          <View style={st.titleRow}>
            <View style={st.titleBox}>
              <Text accessibilityRole="header" style={T.display}>{title}</Text>
              {subtitle ? <Text style={[T.sub, st.subtitle]}>{subtitle}</Text> : null}
            </View>
            {action}
          </View>
          <Columns gap={28}>{children}</Columns>
        </ScrollView>
      </View>
    );
  }
  return (
    <SafeAreaView edges={['top']} style={st.root}>
      <View style={st.col}>
        <View style={st.brand}>
          <Pressable accessibilityLabel={`Me Mimei, início. ${name}`} onPress={() => router.navigate('/')} style={st.brandLeft}>
            <Wordmark blink />
            <Text style={st.brandSpace} numberOfLines={1}>{name}</Text>
          </Pressable>
          <Bell />
          <Pressable ref={avatarRef} accessibilityRole="button" accessibilityLabel="Ajustes e conta" onPress={() => router.push('/ajustes')} hitSlop={6} style={({ pressed }) => [st.avatar, pressed && { opacity: 0.8 }]}>
            <Text style={st.avatarT}>{owner.slice(0, 1).toUpperCase()}</Text>
          </Pressable>
        </View>
        <ScrollView contentContainerStyle={[st.scroll, { paddingBottom: 112 }]}>
          <Appear style={st.titleRow}>
            <View style={st.titleBox}>
              <Text style={T.display}>{title}</Text>
              {subtitle ? <Text style={[T.sub, st.subtitle]}>{subtitle}</Text> : null}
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

const WIDE = 1080;
const FORM = 640;

/** Avisa a tela que ela começou a preencher alguma coisa. */
const Touched = createContext<() => void>(() => {});

/**
 * Tela interna (com voltar) e o menu das abas embaixo. O título vai no cabeçalho
 * da pilha. `draft`: o que ela preenche só vale depois de salvar, então o menu
 * pergunta antes de sair. `saves`: muda a cada salvar, nas telas que continuam
 * abertas depois disso. `wide`: no computador, usa duas colunas (com Columns).
 */
export function Page({ children, footer, draft, saves, wide }: { children: ReactNode; footer?: ReactNode; draft?: boolean; saves?: number; wide?: boolean }) {
  const touched = useRef(false);
  const [touch] = useState(() => () => {
    touched.current = true;
  });
  useEffect(() => {
    touched.current = false;
  }, [saves]);
  useEffect(() => watchUnsaved(() => !!draft && touched.current), [draft]);
  const desktop = useDesktop();
  const col: ViewStyle = desktop ? { ...COL, maxWidth: wide ? WIDE : FORM } : COL;
  return (
    <Touched.Provider value={touch}>
      <View style={st.root}>
        <ScrollView style={{ flex: 1 }} contentContainerStyle={[st.scroll, { paddingTop: 16 }, desktop && { paddingHorizontal: 32 }]} keyboardShouldPersistTaps="handled">
          <Appear style={col}>{children}</Appear>
        </ScrollView>
        {footer ? (
          <View style={st.footer}>
            <View style={[col, { gap: 8 }]}>{footer}</View>
          </View>
        ) : null}
        <InnerMenu unsaved={() => !!draft && touched.current} />
      </View>
    </Touched.Provider>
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
      <Icon name={name} size={20} color={C.lipText} stroke={1.7} />
    </View>
  );
}

type Tone = 'ok' | 'warn' | 'info' | 'bad' | 'neutral';
export function Status({ label, tone = 'neutral' }: { label: string; tone?: Tone }) {
  const c = C[tone];
  return (
    <View style={[st.status, { backgroundColor: c.bg }]}>
      <Text style={{ fontSize: 12.5, fontWeight: '600', color: c.fg }}>{label}</Text>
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
  const bg = { primary: C.lip, secondary: C.surface, ghost: C.soft, danger: C.bad.bg }[kind];
  const fg = { primary: C.onLip, secondary: C.ink, ghost: C.ink, danger: C.bad.fg }[kind];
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
        kind === 'secondary' && { borderWidth: 1.5, borderColor: C.line },
        press.style,
      ]}
    >
      {icon ? <Icon name={icon} size={18} color={fg} stroke={1.8} /> : null}
      <Text style={{ color: fg, fontWeight: '700', textAlign: 'center', flexShrink: 1, fontSize: small ? 14 : 15.5 }}>{label}</Text>
    </APress>
  );
}

export function Pill({ label, selected, onPress }: { label: string; selected?: boolean; onPress: () => void }) {
  const touch = useContext(Touched);
  const press = usePressScale(0.95);
  return (
    <APress
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected }}
      onPress={() => {
        touch();
        onPress();
      }}
      onPressIn={press.onPressIn}
      onPressOut={press.onPressOut}
      style={[st.pill, selected && st.pillSel, press.style]}
    >
      <Text style={{ fontSize: 14, fontWeight: '600', color: selected ? C.onWine : C.ink }}>{label}</Text>
    </APress>
  );
}

export function Option({ label, sub, selected, onPress, multi }: { label: string; sub?: string; selected: boolean; onPress: () => void; multi?: boolean }) {
  const touch = useContext(Touched);
  const press = usePressScale(0.98);
  // marcar dá um "pop" no check (1 → 1,15 → 1): feedback sem atrapalhar a lista
  const pop = useToggleAnim(selected, DUR.base);
  const popScale = pop.interpolate({ inputRange: [0, 0.6, 1], outputRange: [1, 1.15, 1] });
  return (
    <APress
      accessibilityRole={multi ? 'checkbox' : 'radio'}
      accessibilityState={multi ? { checked: selected } : { selected }}
      onPress={() => {
        touch();
        onPress();
      }}
      onPressIn={press.onPressIn}
      onPressOut={press.onPressOut}
      style={[st.opt, selected && st.optSel, press.style]}
    >
      <Animated.View style={[multi ? st.ck : st.rd, selected && (multi ? st.ckSel : st.rdSel), { transform: [{ scale: popScale }] }]}>
        {multi && selected ? <Icon name="check" size={13} color={C.onWine} stroke={2.4} /> : null}
      </Animated.View>
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: 15, fontWeight: '600', color: C.ink }}>{label}</Text>
        {sub ? <Text style={T.sub}>{sub}</Text> : null}
      </View>
    </APress>
  );
}

/** Escolha entre poucas opções. O fundo branco desliza até a escolhida (ease-in-out). */
export function Segmented<T extends string>({ value, options, onChange }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  const touch = useContext(Touched);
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
          onPress={() => {
            touch();
            onChange(o.value);
          }}
          style={[st.segB, !segW && value === o.value && st.segSel]}
        >
          <Text style={{ fontSize: 14, fontWeight: '600', textAlign: 'center', color: value === o.value ? C.onWine : C.muted }}>{o.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

/**
 * Campo de texto. Borda escura quando está digitando (foco visível) e, com
 * `error`, borda e texto vermelhos com a mensagem embaixo.
 */
export function Field({ label, hint, error, onFocus, onBlur, onChangeText, ...props }: TextInputProps & { label: string; hint?: string; error?: string }) {
  const touch = useContext(Touched);
  const [focus, setFocus] = useState(false);
  return (
    <View style={{ gap: 6 }}>
      <Text style={[T.label, error ? { color: C.bad.fg } : null]}>{label}</Text>
      <TextInput
        placeholderTextColor={C.faint}
        accessibilityLabel={label}
        {...props}
        onChangeText={(t) => {
          touch();
          onChangeText?.(t);
        }}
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
  const touch = useContext(Touched);
  const bad = parseTime(value) == null;
  return (
    <TextInput
      accessibilityLabel={label}
      value={value}
      onChangeText={(t) => {
        touch();
        onChange(t);
      }}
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
  const touch = useContext(Touched);
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: value }}
      onPress={() => {
        touch();
        onChange(!value);
      }}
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
    <Animated.View style={[st.sw, { backgroundColor: v.interpolate({ inputRange: [0, 1], outputRange: [C.fill2, C.wine] }) }]}>
      <Animated.View style={[st.swKnob, { left: 2, transform: [{ translateX: v.interpolate({ inputRange: [0, 1], outputRange: [0, 18] }) }] }]} />
    </Animated.View>
  );
}

/**
 * Folha que sobe de baixo (ajuste manual, compra...). O fundo escurece com
 * fade e só a folha sobe (ease-out ao entrar, ease-in mais curto ao sair).
 * No computador, a mesma folha abre como uma janela no meio da tela.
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
  const desktop = useDesktop();
  const slide = still ? [] : [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [desktop ? 16 : 420, 0] }) }];
  return (
    <Modal visible={mounted} transparent animationType="none" onRequestClose={onClose} statusBarTranslucent>
      <View style={[{ flex: 1 }, desktop && { justifyContent: 'center' }]}>
        <Animated.View style={[StyleSheet.absoluteFill, st.scrim, { opacity: v }]} />
        <Pressable accessibilityLabel="Fechar" accessibilityRole="button" style={desktop ? StyleSheet.absoluteFill : { flex: 1 }} onPress={onClose} />
        <Animated.View style={[st.sheet, desktop && st.dialog, { opacity: still || desktop ? v : 1, transform: slide }]}>
          <SafeAreaView edges={['bottom']}>
            <ScrollView contentContainerStyle={[st.col, { gap: 14, padding: desktop ? 24 : 16 }]} keyboardShouldPersistTaps="handled">
              {desktop ? null : <View style={st.grab} />}
              <View style={[{ gap: 4 }, desktop && { paddingRight: 44 }]}>
                <Text style={[T.title, { fontSize: 22, lineHeight: 28 }]}>{title}</Text>
                {sub ? <Text style={T.sub}>{sub}</Text> : null}
              </View>
              {children}
            </ScrollView>
          </SafeAreaView>
          {desktop ? (
            <Pressable accessibilityRole="button" accessibilityLabel="Fechar" onPress={onClose} style={st.close}>
              <Icon name="x" size={20} color={C.ink2} />
            </Pressable>
          ) : null}
        </Animated.View>
      </View>
    </Modal>
  );
}

export function Kpis({ items }: { items: { label: string; value: string }[] }) {
  return (
    <View style={st.kpis}>
      {items.map((k, i) => (
        <View key={k.label} style={[st.kpi, i > 0 && { borderLeftWidth: HAIR, borderLeftColor: C.line }]}>
          {/* valores longos descem um tamanho para caber sem cortar */}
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
          <Icon name={icon} size={22} color={C.lipText} />
        </View>
      ) : null}
      <Text style={[T.sub, { textAlign: 'center', maxWidth: 320 }]}>{text}</Text>
    </Card>
  );
}

/** Bloco vinho: a informação mais importante da tela. Um só por tela. */
export function Hero({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  return <View style={[st.hero, style]}>{children}</View>;
}

export function SumLine({ label, value, bold }: { label: string; value: string; bold?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
      <Text style={[T.body, bold && { fontWeight: '700' }]}>{label}</Text>
      <Text style={[T.body, bold && { fontWeight: '700' }]}>{value}</Text>
    </View>
  );
}

const COL: ViewStyle = { width: '100%', maxWidth: MAX_W, alignSelf: 'center', flex: 1 };

export const st = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg },
  col: COL,
  brand: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingTop: 10, paddingBottom: 8, gap: 8 },
  brandLeft: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 10 },
  brandSpace: { flex: 1, fontSize: 13, color: C.muted, marginTop: 5 },
  bell: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', top: 4, right: 3, minWidth: 18, height: 18, paddingHorizontal: 4, borderRadius: 9, backgroundColor: C.lip, borderWidth: 2, borderColor: C.bg, alignItems: 'center', justifyContent: 'center' },
  badgeT: { fontSize: 10, lineHeight: 12, fontWeight: '700', color: C.onLip },
  avatar: { width: 38, height: 38, borderRadius: 19, backgroundColor: C.blush, alignItems: 'center', justifyContent: 'center' },
  avatarT: { fontFamily: F.title, fontSize: 16, color: C.onBlush },
  scroll: { paddingHorizontal: 20, paddingTop: 14, paddingBottom: 48, gap: 28 },
  // sem espaço para o título inteiro, os botões descem: a palavra nunca quebra no meio
  titleRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12 },
  titleBox: { flexGrow: 1, flexShrink: 1, flexBasis: 'auto', maxWidth: '100%' },
  // largura 0 + mínimo de 100%: quem mede a coluna é o título, não o subtítulo
  subtitle: { marginTop: 3, fontSize: 14.5, width: 0, minWidth: '100%' },
  wide: { width: '100%', maxWidth: 1240, alignSelf: 'center', paddingHorizontal: 32, paddingTop: 30, paddingBottom: 56, gap: 26 },
  footer: { backgroundColor: C.bg, borderTopWidth: HAIR, borderTopColor: C.line, padding: 16 },
  secH: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 12 },
  link: { fontSize: 14, fontWeight: '600', color: C.lipText },
  hero: { backgroundColor: C.wine, borderRadius: R.hero, padding: 18, gap: 14 },
  card: { backgroundColor: C.surface, borderWidth: HAIR, borderColor: C.line, borderRadius: R.card, padding: 16 },
  list: { backgroundColor: C.surface, borderWidth: HAIR, borderColor: C.line, borderRadius: R.card, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 62, paddingHorizontal: 14, paddingVertical: 12 },
  rowBorder: { borderTopWidth: HAIR, borderTopColor: C.lineSoft },
  rowT: { fontSize: 15.5, fontWeight: '600', color: C.ink },
  rowV: { fontFamily: F.title2, fontSize: 15.5, color: C.ink },
  av: { width: 42, height: 42, borderRadius: 21, backgroundColor: C.blush, alignItems: 'center', justifyContent: 'center' },
  avT: { fontFamily: F.title2, fontSize: 14.5, color: C.onBlush },
  ic: { width: 42, height: 42, borderRadius: 13, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' },
  status: { paddingVertical: 4, paddingHorizontal: 9, borderRadius: 8, alignSelf: 'flex-start' },
  btn: { minHeight: 50, paddingHorizontal: 18, paddingVertical: 8, borderRadius: R.btn, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  btnSm: { minHeight: 44, paddingHorizontal: 14, borderRadius: 12 },
  pill: { minHeight: 46, paddingHorizontal: 15, borderRadius: R.pill, borderWidth: 1.5, borderColor: C.line, backgroundColor: C.surface, alignItems: 'center', justifyContent: 'center' },
  pillSel: { backgroundColor: C.wine, borderColor: C.wine },
  opt: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, paddingVertical: 12, paddingHorizontal: 14, borderRadius: R.input, borderWidth: 1.5, borderColor: C.line, backgroundColor: C.surface },
  optSel: { borderColor: C.lipText, backgroundColor: C.soft },
  rd: { width: 20, height: 20, borderRadius: 10, borderWidth: 1.5, borderColor: C.faint },
  rdSel: { borderWidth: 6, borderColor: C.wine2 },
  ck: { width: 22, height: 22, borderRadius: 7, borderWidth: 1.5, borderColor: C.faint, alignItems: 'center', justifyContent: 'center' },
  ckSel: { backgroundColor: C.wine2, borderColor: C.wine2 },
  seg: { flexDirection: 'row', backgroundColor: C.soft, borderRadius: R.pill, padding: 3, gap: 3 },
  segB: { flex: 1, minHeight: 42, borderRadius: 11, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center' },
  segInd: { position: 'absolute', top: 3, bottom: 3, left: 3, borderRadius: 11, backgroundColor: C.wine },
  segSel: { backgroundColor: C.wine },
  input: { minHeight: 50, borderRadius: R.input, borderWidth: 1.5, borderColor: C.line, paddingHorizontal: 14, fontFamily: F.text, fontSize: 16, color: C.ink, backgroundColor: C.surface },
  inputFocus: { borderColor: C.lipText, outlineWidth: 1, outlineStyle: 'solid', outlineColor: C.lipText },
  inputBad: { borderColor: C.bad.fg },
  emptyIc: { width: 48, height: 48, borderRadius: 15, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' },
  kpis: { flexDirection: 'row', backgroundColor: C.soft, borderRadius: R.card, paddingVertical: 14 },
  kpi: { flex: 1, paddingHorizontal: 12, gap: 1 },
  kpiV: { fontFamily: F.title, fontSize: 21, lineHeight: 27, letterSpacing: -0.4, color: C.ink },
  kpiVLong: { fontSize: 16 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  sw: { width: 46, height: 28, borderRadius: 14, flexShrink: 0 },
  swKnob: { position: 'absolute', top: 3, width: 22, height: 22, borderRadius: 11, backgroundColor: '#FFFFFF' },
  scrim: { backgroundColor: C.scrim },
  sheet: { backgroundColor: C.bg, borderTopLeftRadius: 24, borderTopRightRadius: 24, maxHeight: '88%', overflow: 'hidden' },
  dialog: { width: 520, alignSelf: 'center', borderRadius: 24 },
  close: { position: 'absolute', top: 16, right: 16, width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: C.bg },
  grab: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: C.fill2 },
  timeIn: { flex: 1, minWidth: 0, minHeight: 48, borderRadius: R.input, borderWidth: 1.5, borderColor: C.line, paddingHorizontal: 10, fontFamily: F.semi, fontSize: 16, color: C.ink, backgroundColor: C.surface, textAlign: 'center' },
});
