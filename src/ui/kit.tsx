import { router } from 'expo-router';
import type { ReactNode } from 'react';
import {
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
import type { IconName } from './svgData';
import { C, MAX_W, R, T, WEB_BADGE_SPACE } from './theme';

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
          <Pressable accessibilityLabel="Ajustes e conta" onPress={() => router.push('/ajustes')} style={st.avatar}>
            <Text style={st.avatarT}>{owner.slice(0, 1).toUpperCase()}</Text>
          </Pressable>
        </View>
        <ScrollView contentContainerStyle={st.scroll}>
          <View style={st.titleRow}>
            <View style={{ flex: 1 }}>
              <Text style={T.display}>{title}</Text>
              {subtitle ? <Text style={[T.sub, { marginTop: 4 }]}>{subtitle}</Text> : null}
            </View>
            {action}
          </View>
          {children}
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
        <View style={st.col}>{children}</View>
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
            <Pressable onPress={onLink} hitSlop={8}>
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
      style={({ pressed }) => [st.row, !first && st.rowBorder, pressed && { backgroundColor: '#FAFAF8' }]}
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
      <Text style={{ fontWeight: '600', fontSize: 14, color: C.ink2 }}>{ini}</Text>
    </View>
  );
}

export function IconBox({ name }: { name: IconName }) {
  return (
    <View style={st.ic}>
      <Icon name={name} size={20} />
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
  const fg = { primary: '#fff', secondary: C.ink, ghost: C.ink, danger: C.bad.fg }[kind];
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        st.btn,
        small && st.btnSm,
        { backgroundColor: bg, opacity: disabled ? 0.4 : 1, transform: [{ scale: pressed ? 0.97 : 1 }] },
        kind === 'secondary' && { borderWidth: 1, borderColor: '#DEDBD6' },
      ]}
    >
      {icon ? <Icon name={icon} size={18} color={fg} stroke={2} /> : null}
      <Text style={{ color: fg, fontWeight: '600', fontSize: small ? 14 : 15 }}>{label}</Text>
    </Pressable>
  );
}

export function Pill({ label, selected, onPress }: { label: string; selected?: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={[st.pill, selected && st.pillSel]}>
      <Text style={{ fontSize: 14, fontWeight: '500', color: selected ? '#fff' : C.ink }}>{label}</Text>
    </Pressable>
  );
}

export function Option({ label, sub, selected, onPress, multi }: { label: string; sub?: string; selected: boolean; onPress: () => void; multi?: boolean }) {
  return (
    <Pressable onPress={onPress} style={[st.opt, selected && st.optSel]} accessibilityState={{ selected }}>
      <View style={[multi ? st.ck : st.rd, selected && (multi ? st.ckSel : st.rdSel)]}>
        {multi && selected ? <Icon name="check" size={14} color="#fff" stroke={2.5} /> : null}
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: 15, fontWeight: '500', color: C.ink }}>{label}</Text>
        {sub ? <Text style={T.sub}>{sub}</Text> : null}
      </View>
    </Pressable>
  );
}

export function Segmented<T extends string>({ value, options, onChange }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <View style={st.seg}>
      {options.map((o) => (
        <Pressable key={o.value} onPress={() => onChange(o.value)} style={[st.segB, value === o.value && st.segSel]}>
          <Text style={{ fontSize: 14, fontWeight: '500', color: value === o.value ? C.ink : '#55514C' }}>{o.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

export function Field({ label, hint, ...props }: TextInputProps & { label: string; hint?: string }) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={T.label}>{label}</Text>
      <TextInput placeholderTextColor={C.faint} {...props} style={[st.input, props.multiline && { minHeight: 88, paddingTop: 12, textAlignVertical: 'top' }]} />
      {hint ? <Text style={T.sub}>{hint}</Text> : null}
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
      hitSlop={8}
      style={[st.sw, { backgroundColor: value ? C.ink : '#D9D6D1' }]}
    >
      <View style={[st.swKnob, { left: value ? 20 : 2 }]} />
    </Pressable>
  );
}

/** Folha que sobe de baixo (ajuste manual, compra...). */
export function Sheet({ visible, onClose, title, sub, children }: { visible: boolean; onClose: () => void; title: string; sub?: string; children: ReactNode }) {
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={st.scrim}>
        <Pressable accessibilityLabel="Fechar" style={{ flex: 1 }} onPress={onClose} />
        <SafeAreaView edges={['bottom']} style={st.sheet}>
          <ScrollView contentContainerStyle={[st.col, { gap: 14, padding: 16 }]} keyboardShouldPersistTaps="handled">
            <View style={st.grab} />
            <View style={{ gap: 4 }}>
              <Text style={[T.title, { fontSize: 19 }]}>{title}</Text>
              {sub ? <Text style={T.sub}>{sub}</Text> : null}
            </View>
            {children}
          </ScrollView>
        </SafeAreaView>
      </View>
    </Modal>
  );
}

export function Kpis({ items }: { items: { label: string; value: string }[] }) {
  return (
    <View style={st.kpis}>
      {items.map((k, i) => (
        <View key={k.label} style={[st.kpi, i > 0 && { borderLeftWidth: 1, borderLeftColor: C.lineSoft }]}>
          <Text style={st.kpiV} numberOfLines={1} adjustsFontSizeToFit>{k.value}</Text>
          <Text style={T.sub}>{k.label}</Text>
        </View>
      ))}
    </View>
  );
}

export function Empty({ text }: { text: string }) {
  return (
    <Card style={{ padding: 20, alignItems: 'center' }}>
      <Text style={[T.sub, { textAlign: 'center' }]}>{text}</Text>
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
  brand: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 8, gap: 8 },
  brandLeft: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 },
  brandName: { fontSize: 20, fontWeight: '700', letterSpacing: -0.6, color: C.ink, lineHeight: 22 },
  brandSpace: { fontSize: 11, fontWeight: '500', color: C.muted, letterSpacing: 0.4 },
  avatar: { width: 36, height: 36, borderRadius: 18, backgroundColor: C.fill2, alignItems: 'center', justifyContent: 'center' },
  avatarT: { fontWeight: '600', color: C.ink2 },
  scroll: { padding: 16, paddingBottom: 40, gap: 28 },
  titleRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 12 },
  footer: { backgroundColor: C.surface, borderTopWidth: 1, borderTopColor: C.line, padding: 16 },
  secH: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  link: { fontSize: 13, fontWeight: '500', color: C.ink, textDecorationLine: 'underline' },
  card: { backgroundColor: C.surface, borderWidth: 1, borderColor: C.line, borderRadius: R.card, padding: 16 },
  list: { backgroundColor: C.surface, borderWidth: 1, borderColor: C.line, borderRadius: R.card, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingHorizontal: 16, paddingVertical: 12 },
  rowBorder: { borderTopWidth: 1, borderTopColor: C.lineSoft },
  rowT: { fontSize: 15, fontWeight: '500', color: C.ink },
  rowV: { fontSize: 15, fontWeight: '600', color: C.ink },
  av: { width: 40, height: 40, borderRadius: 20, backgroundColor: C.fill2, alignItems: 'center', justifyContent: 'center' },
  ic: { width: 36, height: 36, borderRadius: 10, backgroundColor: C.fill, alignItems: 'center', justifyContent: 'center' },
  status: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 5, paddingHorizontal: 9, borderRadius: 999, alignSelf: 'flex-start' },
  dot: { width: 6, height: 6, borderRadius: 3 },
  btn: { minHeight: 48, paddingHorizontal: 18, borderRadius: R.btn, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  btnSm: { minHeight: 40, paddingHorizontal: 14, borderRadius: 10 },
  pill: { minHeight: 40, paddingHorizontal: 14, borderRadius: 999, borderWidth: 1, borderColor: '#E0DDD8', backgroundColor: C.surface, alignItems: 'center', justifyContent: 'center' },
  pillSel: { backgroundColor: C.ink, borderColor: C.ink },
  opt: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, padding: 12, paddingHorizontal: 14, borderRadius: 12, borderWidth: 1, borderColor: '#E4E2DE', backgroundColor: C.surface },
  optSel: { borderColor: C.ink, borderWidth: 2, padding: 11, paddingHorizontal: 13 },
  rd: { width: 18, height: 18, borderRadius: 9, borderWidth: 1.5, borderColor: '#C9C5BF' },
  rdSel: { borderWidth: 5, borderColor: C.ink },
  ck: { width: 20, height: 20, borderRadius: 6, borderWidth: 1.5, borderColor: '#C9C5BF', alignItems: 'center', justifyContent: 'center' },
  ckSel: { backgroundColor: C.ink, borderColor: C.ink },
  seg: { flexDirection: 'row', backgroundColor: C.fill2, borderRadius: 12, padding: 3, gap: 3 },
  segB: { flex: 1, minHeight: 38, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  segSel: { backgroundColor: C.surface, shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 2, shadowOffset: { width: 0, height: 1 } },
  input: { minHeight: 48, borderRadius: 12, borderWidth: 1, borderColor: '#DEDBD6', paddingHorizontal: 14, fontSize: 16, color: C.ink, backgroundColor: C.surface },
  kpis: { flexDirection: 'row', backgroundColor: C.surface, borderWidth: 1, borderColor: C.line, borderRadius: R.card },
  kpi: { flex: 1, padding: 14, gap: 4 },
  kpiV: { fontSize: 20, fontWeight: '600', letterSpacing: -0.5, color: C.ink },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  sw: { width: 44, height: 26, borderRadius: 13, flexShrink: 0 },
  swKnob: { position: 'absolute', top: 2, width: 22, height: 22, borderRadius: 11, backgroundColor: '#fff', shadowColor: '#000', shadowOpacity: 0.15, shadowRadius: 2, shadowOffset: { width: 0, height: 1 } },
  scrim: { flex: 1, backgroundColor: 'rgba(18,18,18,0.35)' },
  sheet: { backgroundColor: C.surface, borderTopLeftRadius: 20, borderTopRightRadius: 20, maxHeight: '88%' },
  grab: { alignSelf: 'center', width: 36, height: 4, borderRadius: 2, backgroundColor: '#DEDBD6' },
  timeIn: { flex: 1, minWidth: 0, minHeight: 40, borderRadius: 10, borderWidth: 1, borderColor: '#E4E2DE', paddingHorizontal: 10, fontSize: 15, fontWeight: '500', color: C.ink, backgroundColor: C.surface, textAlign: 'center' },
});
