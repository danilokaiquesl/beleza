import { router, useNavigation } from 'expo-router';
import type React from 'react';
import { Children, createContext, isValidElement, useContext, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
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
import { setHeadAction } from './deskHead';
import { useDense, useDesktop } from './desktop';
import { DUR, EASE, NATIVE, STAGGER, usePressScale, useReducedMotion, useToggleAnim } from './motion';
import { usePaint } from './paint';
import type { IconName } from './svgData';
import { Text } from './Text';
import { C, F, HAIR, MAX_W, R, T } from './theme';
import { watchUnsaved } from './unsaved';

/** No computador o botão tem a largura do texto; dentro de coluna estreita ou janela, ocupa a linha. */
const Fill = createContext(false);
export const Wide = ({ children }: { children: ReactNode }) => <Fill.Provider value>{children}</Fill.Provider>;

/** Rodapé do computador: os botões ficam em fila, com o de apagar longe do principal. */
const Bar = createContext(false);
const APART = { order: -1, marginRight: 'auto' } as unknown as ViewStyle;

/** Botões lado a lado que dividem a largura; no computador, cada um fica com a sua. */
export function Share({ children, flex = 1 }: { children: ReactNode; flex?: number }) {
  return <View style={useDense() ? undefined : { flex }}>{children}</View>;
}

/** Nome grande no alto de uma tela interna. */
export function BigTitle({ children }: { children: ReactNode }) {
  return <Text style={useDense() ? dk.big : T.display}>{children}</Text>;
}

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
  const dense = useDense();
  if (!desktop) return <View style={{ gap }}>{children}</View>;
  const all = Children.toArray(children);
  const isSide = (c: ReactNode) => isValidElement(c) && c.type === Side;
  const side = all.filter(isSide);
  const main = all.filter((c) => !isSide(c));
  if (!side.length || !main.length) return <View style={{ gap }}>{all}</View>;
  const sticky = side.some((c) => isValidElement<{ sticky?: boolean }>(c) && c.props.sticky);
  return (
    <View style={{ flexDirection: 'row', gap: dense ? 24 : 32 }}>
      <View style={{ flex: 1, minWidth: 0, gap }}>{main}</View>
      <View style={even ? { flex: 1, minWidth: 0 } : { width: sideWidth }}>
        <View style={[{ gap }, sticky && ({ position: 'sticky', top: 24 } as unknown as ViewStyle)]}>
          <Fill.Provider value>{side}</Fill.Provider>
        </View>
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
      <View style={dk.root}>
        <ScrollView contentContainerStyle={dk.wide}>
          <View style={dk.head}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text accessibilityRole="header" style={dk.title}>{title}</Text>
              {subtitle ? <Text style={T.sub}>{subtitle}</Text> : null}
            </View>
            {action}
          </View>
          {children}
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

export const WIDE = 1080;
export const FORM = 640;

/** Avisa a tela que ela começou a preencher alguma coisa. */
const Touched = createContext<() => void>(() => {});
/** Para controles próprios de uma tela: chame ao mudar algo que precisa ser salvo. */
export const useTouch = () => useContext(Touched);

/**
 * Tela interna (com voltar) e o menu das abas embaixo. O título vai no cabeçalho
 * da pilha. `draft`: o que ela preenche só vale depois de salvar, então o menu
 * pergunta antes de sair. `saves`: muda a cada salvar, nas telas que continuam
 * abertas depois disso. `wide`: no computador, usa duas colunas (com Columns).
 * `headAction`: no computador, os botões do rodapé vão para o cabeçalho. `panel`:
 * no computador, o conteúdo fica num painel branco (o `draft` já fica).
 */
export function Page({ children, footer, draft, saves, wide, headAction, panel = draft, title }: { children: ReactNode; footer?: ReactNode; draft?: boolean; saves?: number; wide?: boolean; headAction?: boolean; panel?: boolean; title?: string }) {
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
  // o cabeçalho do computador alinha o título com a coluna da tela
  const nav = useNavigation();
  const headId = useId();
  useLayoutEffect(() => {
    if (desktop) nav.setOptions({ wide: !!wide, headId, ...(title ? { title } : {}) } as object);
  }, [desktop, nav, wide, headId, title]);
  const inHead = desktop && headAction;
  useLayoutEffect(() => {
    if (inHead) setHeadAction(headId, footer);
  });
  useEffect(() => () => setHeadAction(headId, null), [headId]);
  return (
    <Touched.Provider value={touch}>
      <View style={[st.root, desktop && dk.root]}>
        <ScrollView style={{ flex: 1 }} contentContainerStyle={[st.scroll, { paddingTop: 16 }, desktop && dk.page]} keyboardShouldPersistTaps="handled">
          {desktop ? <View style={panel && !wide ? [col, dk.panel] : col}>{children}</View> : <Appear style={col}>{children}</Appear>}
        </ScrollView>
        {footer && !inHead ? (
          <View style={[st.footer, desktop && dk.footer]}>
            <View style={[col, { gap: 8 }, desktop && dk.footerRow]}>{desktop ? <Bar.Provider value>{footer}</Bar.Provider> : footer}</View>
          </View>
        ) : null}
        <InnerMenu unsaved={() => !!draft && touched.current} />
      </View>
    </Touched.Provider>
  );
}

export function Section({ title, note, link, onLink, children }: { title?: string; note?: string; link?: string; onLink?: () => void; children: ReactNode }) {
  const dense = useDense();
  const P = usePaint();
  return (
    <View style={{ gap: dense ? 10 : 12 }}>
      {title ? (
        <View style={st.secH}>
          <Text accessibilityRole={dense ? 'header' : undefined} style={dense ? dk.section : T.title}>{title}</Text>
          {note ? <Text style={T.sub}>{note}</Text> : null}
          {link ? (
            <Pressable onPress={onLink} hitSlop={12} style={({ pressed }) => pressed && { opacity: 0.5 }}>
              <Text style={[st.link, { color: P.lipText }, dense && { fontSize: 13.5 }]}>{link}</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
      {children}
    </View>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  const dense = useDense();
  return <View style={[st.card, dense && dk.card, style]}>{children}</View>;
}

export function List({ children }: { children: ReactNode }) {
  const dense = useDense();
  return <View style={[st.list, dense && dk.list]}>{children}</View>;
}

export function Row({
  title,
  sub,
  value,
  valueNote,
  left,
  onPress,
  first,
  chevron = !!onPress,
}: {
  title: string;
  sub?: string;
  value?: string;
  /** palavra pequena em cima do valor */
  valueNote?: string;
  left?: ReactNode;
  onPress?: () => void;
  first?: boolean;
  chevron?: boolean;
}) {
  const dense = useDense();
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      style={({ pressed }) => [st.row, dense && dk.row, !first && st.rowBorder, pressed && { backgroundColor: C.press }]}
    >
      {left}
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Text style={[st.rowT, dense && dk.rowT]} numberOfLines={1}>{title}</Text>
        {sub ? <Text style={[T.sub, dense && dk.sub]}>{sub}</Text> : null}
      </View>
      {value ? (
        <View style={{ alignItems: 'flex-end' }}>
          {valueNote ? <Text style={{ fontSize: 12.5, lineHeight: 16, color: C.muted }}>{valueNote}</Text> : null}
          <Text style={[st.rowV, dense && dk.rowV]}>{value}</Text>
        </View>
      ) : null}
      {chevron ? <Icon name="chev" size={dense ? 15 : 18} color={C.faint} /> : null}
    </Pressable>
  );
}

export function Avatar({ name }: { name: string }) {
  const dense = useDense();
  const ini = name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('');
  return (
    <View style={[st.av, dense && dk.av]}>
      <Text style={[st.avT, dense && dk.avT]}>{ini}</Text>
    </View>
  );
}

export function IconBox({ name }: { name: IconName }) {
  const dense = useDense();
  const P = usePaint();
  return (
    <View style={[st.ic, { backgroundColor: P.soft }, dense && dk.ic]}>
      <Icon name={name} size={dense ? 17 : 20} color={P.lipText} stroke={1.7} />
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
  kind: asked = 'primary',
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
  const dense = useDense();
  const P = usePaint();
  // no fundo rosado do computador, o botão claro precisa da borda para aparecer
  const kind = dense && asked === 'ghost' ? 'secondary' : asked;
  const bg = { primary: P.lip, secondary: C.surface, ghost: P.soft, danger: C.bad.bg }[kind];
  const fg = { primary: P.onLip, secondary: C.ink, ghost: C.ink, danger: C.bad.fg }[kind];
  const press = usePressScale(0.96);
  const fill = useContext(Fill);
  const bar = useContext(Bar);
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
        dense && [dk.btn, small && dk.btnSm, !fill && dk.hug, bar && kind === 'danger' && APART],
        { backgroundColor: bg, opacity: disabled ? 0.4 : 1 },
        kind === 'secondary' && { borderWidth: dense ? 1 : 1.5, borderColor: dense ? C.fill2 : P.line },
        press.style,
      ]}
    >
      {icon ? <Icon name={icon} size={dense ? 16 : 18} color={fg} stroke={1.8} /> : null}
      <Text style={{ color: fg, fontWeight: dense ? '600' : '700', textAlign: 'center', flexShrink: 1, fontSize: dense ? (small ? 13.5 : 14) : small ? 14 : 15.5 }}>{label}</Text>
    </APress>
  );
}

export function Pill({ label, selected, onPress }: { label: string; selected?: boolean; onPress: () => void }) {
  const touch = useContext(Touched);
  const press = usePressScale(0.95);
  const dense = useDense();
  const P = usePaint();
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
      style={[st.pill, dense && dk.pill, { borderColor: P.line }, selected && { backgroundColor: P.wine, borderColor: P.wine }, press.style]}
    >
      <Text style={{ fontSize: dense ? 13.5 : 14, fontWeight: dense ? '500' : '600', color: selected ? P.onWine : C.ink }}>{label}</Text>
    </APress>
  );
}

export function Option({ label, about, sub, selected, onPress, multi }: { label: string; about?: string; sub?: string; selected: boolean; onPress: () => void; multi?: boolean }) {
  const touch = useContext(Touched);
  const press = usePressScale(0.98);
  const dense = useDense();
  const P = usePaint();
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
      style={[st.opt, dense && dk.opt, { borderColor: P.line }, selected && { borderColor: P.lipText, backgroundColor: P.soft }, press.style]}
    >
      <Animated.View style={[multi ? st.ck : st.rd, selected && [multi ? { backgroundColor: P.wine2 } : st.rdSel, { borderColor: P.wine2 }], { transform: [{ scale: popScale }] }]}>
        {multi && selected ? <Icon name="check" size={13} color={P.onWine} stroke={2.4} /> : null}
      </Animated.View>
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: dense ? 14 : 15, fontWeight: '600', color: C.ink }}>{label}</Text>
        {about ? <Text style={[T.sub, dense && dk.sub, { marginTop: 2, marginBottom: 6 }]}>{about}</Text> : null}
        {sub ? <Text style={[T.sub, dense && dk.sub, about ? { color: C.ink2, fontWeight: '500' } : null]}>{sub}</Text> : null}
      </View>
    </APress>
  );
}

/** Escolha entre poucas opções. O fundo branco desliza até a escolhida (ease-in-out). */
export function Segmented<T extends string>({ value, options, onChange }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  const touch = useContext(Touched);
  const dense = useDense();
  const P = usePaint();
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
    <View style={[st.seg, { backgroundColor: P.soft }, dense && [dk.seg, { width: options.length * Math.max(96, Math.max(...options.map((o) => o.label.length)) * 7.5 + 28) }]]} accessibilityRole="tablist" onLayout={(e) => setW(e.nativeEvent.layout.width)}>
      {segW ? <Animated.View pointerEvents="none" style={[st.segInd, { backgroundColor: P.wine }, dense && dk.segInd, { width: segW, transform: [{ translateX: x }] }]} /> : null}
      {options.map((o) => (
        <Pressable
          key={o.value}
          accessibilityRole="tab"
          accessibilityState={{ selected: value === o.value }}
          onPress={() => {
            touch();
            onChange(o.value);
          }}
          style={[st.segB, dense && dk.segB, !segW && value === o.value && (dense ? dk.segSel : { backgroundColor: P.wine })]}
        >
          <Text style={{ fontSize: dense ? 13.5 : 14, fontWeight: '600', textAlign: 'center', color: value === o.value ? (dense ? C.ink : P.onWine) : C.muted }}>{o.label}</Text>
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
  const dense = useDense();
  const P = usePaint();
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
          { borderColor: P.line }, dense && dk.input,
          props.multiline && { minHeight: 88, paddingTop: 12, textAlignVertical: 'top' },
          focus && [st.inputFocus, { borderColor: P.lipText, outlineColor: P.lipText }],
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
  const dense = useDense();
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
      style={[st.timeIn, dense && dk.input, bad && { borderColor: C.bad.fg }]}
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
                <Text style={[T.title, desktop ? { fontSize: 18, lineHeight: 24 } : { fontSize: 22, lineHeight: 28 }]}>{title}</Text>
                {sub ? <Text style={T.sub}>{sub}</Text> : null}
              </View>
              <Fill.Provider value>{children}</Fill.Provider>
            </ScrollView>
          </SafeAreaView>
          {desktop ? (
            <Pressable accessibilityRole="button" accessibilityLabel="Fechar" onPress={onClose} style={st.close}>
              <Icon name="x" size={18} color={C.ink2} />
            </Pressable>
          ) : null}
        </Animated.View>
      </View>
    </Modal>
  );
}

export function Kpis({ items }: { items: { label: string; value: string }[] }) {
  const dense = useDense();
  return (
    <View style={[st.kpis, dense && dk.kpis]}>
      {items.map((k, i) => (
        <View key={k.label} style={[st.kpi, i > 0 && { borderLeftWidth: HAIR, borderLeftColor: C.line }]}>
          {/* valores longos descem um tamanho para caber sem cortar */}
          <Text style={[st.kpiV, k.value.length > 7 && !dense && st.kpiVLong]} numberOfLines={1} adjustsFontSizeToFit>{k.value}</Text>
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
  opt: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, paddingVertical: 12, paddingHorizontal: 14, borderRadius: R.input, borderWidth: 1.5, borderColor: C.line, backgroundColor: C.surface },
  rd: { width: 20, height: 20, borderRadius: 10, borderWidth: 1.5, borderColor: C.faint },
  rdSel: { borderWidth: 6 },
  ck: { width: 22, height: 22, borderRadius: 7, borderWidth: 1.5, borderColor: C.faint, alignItems: 'center', justifyContent: 'center' },
  seg: { flexDirection: 'row', backgroundColor: C.soft, borderRadius: R.pill, padding: 3, gap: 3 },
  segB: { flex: 1, minHeight: 42, borderRadius: 11, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center' },
  segInd: { position: 'absolute', top: 3, bottom: 3, left: 3, borderRadius: 11, backgroundColor: C.wine },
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
  dialog: { width: 480, alignSelf: 'center', borderTopLeftRadius: 18, borderTopRightRadius: 18, borderBottomLeftRadius: 18, borderBottomRightRadius: 18, boxShadow: '0 24px 60px rgba(42,10,20,0.28)' },
  close: { position: 'absolute', top: 18, right: 18, width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: C.bg },
  grab: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: C.fill2 },
  timeIn: { flex: 1, minWidth: 0, minHeight: 48, borderRadius: R.input, borderWidth: 1.5, borderColor: C.line, paddingHorizontal: 10, fontFamily: F.semi, fontSize: 16, color: C.ink, backgroundColor: C.surface, textAlign: 'center' },
});

/** Tamanhos de computador, por cima dos de celular (que não mudam). */
export const dk = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.ground },
  wide: { width: '100%', maxWidth: 1480, alignSelf: 'center', paddingHorizontal: 32, paddingTop: 24, paddingBottom: 48, gap: 20 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 16, minHeight: 44 },
  title: { fontFamily: F.title, fontSize: 25, lineHeight: 30, letterSpacing: -0.5, color: C.ink },
  section: { fontFamily: F.title2, fontSize: 16, lineHeight: 21, letterSpacing: -0.1, color: C.ink },
  page: { paddingHorizontal: 32, paddingTop: 8, paddingBottom: 40 },
  panel: { backgroundColor: C.surface, borderWidth: HAIR, borderColor: C.line, borderRadius: 16, padding: 24 },
  footer: { backgroundColor: C.surface, paddingVertical: 12, paddingHorizontal: 32 },
  footerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 12 },
  card: { borderRadius: 14 },
  big: { fontFamily: F.title, fontSize: 20, lineHeight: 26, letterSpacing: -0.3, color: C.ink },
  kpis: { backgroundColor: C.surface, borderWidth: HAIR, borderColor: C.line, borderRadius: 14, paddingHorizontal: 6 },
  list: { borderRadius: 14 },
  row: { minHeight: 54, gap: 12, paddingHorizontal: 14, paddingVertical: 8 },
  rowT: { fontSize: 14.5, lineHeight: 19 },
  rowV: { fontSize: 14.5 },
  sub: { fontSize: 13, lineHeight: 18 },
  av: { width: 34, height: 34, borderRadius: 17 },
  avT: { fontSize: 12.5 },
  ic: { width: 34, height: 34, borderRadius: 10 },
  btn: { minHeight: 40, paddingHorizontal: 16, paddingVertical: 6, borderRadius: 10, gap: 7 },
  btnSm: { minHeight: 36, paddingHorizontal: 13 },
  hug: { width: 'fit-content' } as unknown as ViewStyle,
  pill: { minHeight: 36, paddingHorizontal: 13, borderRadius: 10, borderWidth: 1 },
  opt: { minHeight: 48, paddingVertical: 8, borderRadius: 10, borderWidth: 1 },
  seg: { maxWidth: '100%', borderRadius: 10, backgroundColor: C.doneBg },
  segB: { minHeight: 32, borderRadius: 8 },
  segInd: { borderRadius: 8, backgroundColor: C.surface, boxShadow: '0 1px 3px rgba(42,10,20,0.16)' },
  segSel: { backgroundColor: C.surface },
  input: { minHeight: 42, borderRadius: 10, borderWidth: 1, fontSize: 14.5, paddingHorizontal: 12, borderColor: C.fill2 },
});
