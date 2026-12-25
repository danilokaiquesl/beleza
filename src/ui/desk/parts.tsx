import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View, type ViewStyle } from 'react-native';

import { Icon } from '@/ui/Icon';
import { dk } from '@/ui/kit';
import type { IconName } from '@/ui/svgData';
import { Text } from '@/ui/Text';
import { C, F, HAIR, T } from '@/ui/theme';

// Peças das telas de computador. O celular não usa nada daqui.

/** Painel branco com o título na primeira linha. */
export function Panel({ title, note, right, children, style }: { title?: string; note?: string; right?: ReactNode; children: ReactNode; style?: ViewStyle }) {
  return (
    <View style={[p.panel, { overflow: 'hidden' }, style]}>
      {title ? (
        <View style={p.head}>
          <Text accessibilityRole="header" style={dk.section}>{title}</Text>
          {note ? <Text style={[T.sub, { flex: 1 }]} numberOfLines={1}>{note}</Text> : <View style={{ flex: 1 }} />}
          {right}
        </View>
      ) : null}
      {children}
    </View>
  );
}

/** Texto que é um botão, para o canto dos painéis. */
export function PanelLink({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="link" onPress={onPress} hitSlop={8} style={{ borderRadius: 6 }}>
      <Text style={{ fontSize: 13.5, fontWeight: '600', color: C.lipText }}>{label}</Text>
    </Pressable>
  );
}

/** Botão quadrado só com ícone. O nome aparece ao parar o mouse. */
export function IconButton({ icon, label, onPress, bare }: { icon: IconName; label: string; onPress: () => void; bare?: boolean }) {
  return (
    <Tip text={label}>
      <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={[p.icon, bare && { borderColor: 'transparent', backgroundColor: 'transparent' }]}>
        <Icon name={icon} size={17} color={C.ink2} />
      </Pressable>
    </Tip>
  );
}

function Tip({ text, children }: { text: string; children: ReactNode }) {
  const [on, setOn] = useState(false);
  return (
    <View onPointerEnter={() => setOn(true)} onPointerLeave={() => setOn(false)} style={on ? { zIndex: 5 } : undefined}>
      {children}
      {on ? (
        <View style={p.tip} pointerEvents="none">
          <Text style={p.tipT} numberOfLines={1}>{text}</Text>
        </View>
      ) : null}
    </View>
  );
}

/** Voltar, hoje, avançar: um controle só. */
export function Stepper({ label, onPrev, onNext, onLabel, prev, next, width }: { label: string; onPrev: () => void; onNext: () => void; onLabel?: () => void; prev: string; next: string; width?: number }) {
  return (
    <View style={p.step}>
      <Pressable accessibilityRole="button" accessibilityLabel={prev} onPress={onPrev} style={p.stepB}>
        <Icon name="back" size={16} color={C.ink2} />
      </Pressable>
      <Pressable accessibilityRole={onLabel ? 'button' : undefined} disabled={!onLabel} onPress={onLabel} style={[p.stepL, width ? { width } : null]}>
        <Text style={{ fontSize: 13.5, fontWeight: '600', color: C.ink, textAlign: 'center' }}>{label}</Text>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={next} onPress={onNext} style={p.stepB}>
        <Icon name="chev" size={16} color={C.ink2} />
      </Pressable>
    </View>
  );
}

export const p = StyleSheet.create({
  panel: { backgroundColor: C.surface, borderWidth: HAIR, borderColor: C.line, borderRadius: 14 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 50, paddingHorizontal: 18 },
  icon: { width: 36, height: 36, borderRadius: 10, borderWidth: HAIR, borderColor: C.fill2, backgroundColor: C.surface, alignItems: 'center', justifyContent: 'center' },
  tip: { position: 'absolute', right: '100%', top: 5, marginRight: 6, paddingHorizontal: 9, paddingVertical: 5, borderRadius: 7, backgroundColor: C.tip },
  tipT: { fontSize: 12.5, color: C.onTip, whiteSpace: 'nowrap' } as object,
  step: { flexDirection: 'row', borderWidth: HAIR, borderColor: C.fill2, borderRadius: 10, backgroundColor: C.surface, overflow: 'hidden' },
  stepB: { width: 34, minHeight: 34, alignItems: 'center', justifyContent: 'center', backgroundColor: C.surface },
  stepL: { minHeight: 34, paddingHorizontal: 12, justifyContent: 'center', borderLeftWidth: HAIR, borderRightWidth: HAIR, borderColor: C.fill2, backgroundColor: C.surface },
  // tabela
  th: { flexDirection: 'row', alignItems: 'center', gap: 16, minHeight: 36, paddingHorizontal: 18, borderTopWidth: HAIR, borderBottomWidth: HAIR, borderColor: C.lineSoft, backgroundColor: C.thead },
  thT: { fontSize: 12.5, fontWeight: '600', color: C.muted },
  tr: { flexDirection: 'row', alignItems: 'center', gap: 16, minHeight: 52, paddingHorizontal: 18, paddingVertical: 7, backgroundColor: C.surface },
  trLine: { borderTopWidth: HAIR, borderTopColor: C.lineSoft },
  td: { fontSize: 14, lineHeight: 19, color: C.ink },
  tdSoft: { fontSize: 14, lineHeight: 19, color: C.muted },
  tdName: { fontSize: 14.5, lineHeight: 19, fontWeight: '600', color: C.ink },
  tdNum: { fontFamily: F.text, fontSize: 14, lineHeight: 19, color: C.ink, fontVariant: ['tabular-nums'] },
  last: { borderBottomLeftRadius: 13, borderBottomRightRadius: 13 },
});
