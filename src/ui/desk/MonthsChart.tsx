import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { monthName } from '@/domain/dates';
import type { MonthSummary } from '@/domain/finance';
import { brl } from '@/domain/money';
import { Text } from '@/ui/Text';
import { C, HAIR } from '@/ui/theme';

const H = 132;

/** Teto redondo para o eixo (1, 2 ou 5 vezes uma potência de dez, em reais). */
function niceTop(cents: number): number {
  const reais = Math.max(cents / 100, 100);
  const pow = 10 ** Math.floor(Math.log10(reais));
  return [1, 2, 5, 10].map((k) => k * pow).find((v) => v >= reais)! * 100;
}

const whole = (cents: number) => `R$ ${Math.round(cents / 100).toLocaleString('pt-BR')}`;

/** Entrou e saiu, mês a mês. Clicar num mês abre ele na tela. */
export function MonthsChart({ months, month, onMonth }: { months: { key: string; sum: MonthSummary }[]; month: string; onMonth: (m: string) => void }) {
  const [over, setOver] = useState<string | null>(null);
  const top = niceTop(Math.max(...months.map((m) => Math.max(m.sum.inCents, m.sum.outCents))));
  const h = (cents: number) => (cents > 0 ? Math.max(2, (cents / top) * H) : 0);

  return (
    <View style={{ gap: 12 }}>
      <View style={{ flexDirection: 'row', gap: 16 }}>
        <Key color={C.chartIn} text="Entrou" />
        <Key color={C.chartOut} text="Saiu" />
      </View>
      <View style={{ flexDirection: 'row' }}>
        <View style={{ width: 66, height: H }}>
          {[1, 0.5, 0].map((f) => (
            <Text key={f} numberOfLines={1} style={[s.axis, { top: H * (1 - f) - 8 }]}>{whole(top * f)}</Text>
          ))}
        </View>
        <View style={{ flex: 1 }}>
          {[1, 0.5, 0].map((f) => (
            <View key={f} style={[s.rule, { top: H * (1 - f), backgroundColor: f ? C.lineSoft : C.fill2 }]} />
          ))}
          <View style={{ flexDirection: 'row' }}>
            {months.map(({ key, sum }) => (
              <Pressable
                key={key}
                accessibilityRole="button"
                accessibilityState={{ selected: key === month }}
                accessibilityLabel={`${monthName(key)}: entrou ${brl(sum.inCents)}, saiu ${brl(sum.outCents)}`}
                onPress={() => onMonth(key)}
                onPointerEnter={() => setOver(key)}
                onPointerLeave={() => setOver(null)}
                style={[s.month, over === key && { zIndex: 2 }]}
              >
                <View style={[s.bars, over === key && { backgroundColor: C.soft }]}>
                  <View style={[s.bar, { height: h(sum.inCents), backgroundColor: C.chartIn }]} />
                  <View style={[s.bar, { height: h(sum.outCents), backgroundColor: C.chartOut }]} />
                </View>
                <View style={[s.name, key === month && { backgroundColor: C.fill2 }]}>
                  <Text style={{ fontSize: 12.5, fontWeight: key === month ? '600' : '400', color: key === month ? C.ink : C.muted }}>{monthName(key).slice(0, 3)}</Text>
                </View>
                {over === key ? (
                  <View pointerEvents="none" style={s.tip}>
                    <Text style={[s.tipT, { fontWeight: '600' }]}>{monthName(key)}</Text>
                    <Text style={s.tipT}>Entrou {brl(sum.inCents)}</Text>
                    <Text style={s.tipT}>Saiu {brl(sum.outCents)}</Text>
                    <Text style={s.tipT}>{sum.profitCents < 0 ? 'Prejuízo' : 'Lucro'} {brl(Math.abs(sum.profitCents))}</Text>
                  </View>
                ) : null}
              </Pressable>
            ))}
          </View>
        </View>
      </View>
    </View>
  );
}

function Key({ color, text }: { color: string; text: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <View style={{ width: 11, height: 11, borderRadius: 3, backgroundColor: color }} />
      <Text style={{ fontSize: 12.5, color: C.muted }}>{text}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  axis: { position: 'absolute', left: 0, right: 10, textAlign: 'right', fontSize: 12, lineHeight: 16, color: C.muted, fontVariant: ['tabular-nums'] },
  rule: { position: 'absolute', left: 0, right: 0, height: HAIR },
  month: { flex: 1, alignItems: 'center' },
  bars: { width: '100%', maxWidth: 88, height: H, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center', gap: 2, borderTopLeftRadius: 8, borderTopRightRadius: 8 },
  bar: { width: 20, borderTopLeftRadius: 4, borderTopRightRadius: 4 },
  name: { marginTop: 6, paddingHorizontal: 10, paddingVertical: 2, borderRadius: 6 },
  tip: { position: 'absolute', top: 8, left: '50%', width: 168, marginLeft: -84, paddingHorizontal: 12, paddingVertical: 9, gap: 1, borderRadius: 9, backgroundColor: C.tip },
  tipT: { fontSize: 12.5, lineHeight: 17, color: C.onTip },
});
