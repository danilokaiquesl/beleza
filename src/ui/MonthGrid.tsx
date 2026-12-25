import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { addDays, addMonths, longDay, monthKey, monthName, today } from '@/domain/dates';
import type { ISODate } from '@/domain/types';
import { weekOf } from '@/domain/week';

import { Icon } from './Icon';
import { usePaint } from './paint';
import { Text } from './Text';
import { C, F, HAIR } from './theme';

const HEAD = ['seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom'];

/** Mês inteiro à vista, para o computador (no celular os dias ficam em fila). */
export function MonthGrid({ value, onChange, canPick = () => true, count }: {
  value: ISODate;
  onChange: (d: ISODate) => void;
  canPick?: (d: ISODate) => boolean;
  /** quantos atendimentos o dia tem: vira um ponto embaixo do número */
  count?: (d: ISODate) => number;
}) {
  const P = usePaint();
  const [month, setMonth] = useState(monthKey(value));
  // a data mudou por fora (ex.: "Hoje"): mostra o mês dela
  const [seen, setSeen] = useState(value);
  if (seen !== value) {
    setSeen(value);
    setMonth(monthKey(value));
  }
  const first = weekOf(`${month}-01`)[0];
  const weeks = Array.from({ length: 6 }, (_, w) => Array.from({ length: 7 }, (_, d) => addDays(first, w * 7 + d))).filter((w) => w.some((d) => monthKey(d) === month));

  return (
    <View style={s.box}>
      <View style={s.top}>
        <Text style={s.month}>{monthName(month).replace(/^./, (l) => l.toUpperCase())}</Text>
        <Arrow label="Mês anterior" onPress={() => setMonth(addMonths(month, -1))} />
        <Arrow label="Próximo mês" next onPress={() => setMonth(addMonths(month, 1))} />
      </View>
      <View style={s.week}>
        {HEAD.map((h) => (
          <Text key={h} style={s.head}>{h}</Text>
        ))}
      </View>
      {weeks.map((w) => (
        <View key={w[0]} style={s.week}>
          {w.map((d) => {
            if (monthKey(d) !== month) return <View key={d} style={s.cell} />;
            const on = d === value;
            const ok = canPick(d);
            const n = count?.(d) ?? 0;
            return (
              <Pressable
                key={d}
                accessibilityRole="button"
                accessibilityLabel={`${longDay(d)}${n ? `, ${n} ${n === 1 ? 'atendimento' : 'atendimentos'}` : ''}`}
                accessibilityState={{ selected: on, disabled: !ok }}
                disabled={!ok}
                onPress={() => onChange(d)}
                style={[s.cell, on && { backgroundColor: P.wine }]}
              >
                <Text style={[s.num, { color: on ? P.onWine : !ok ? C.faint : d === today() ? P.lipText : C.ink }, !ok && { fontFamily: F.text, opacity: 0.6 }]}>{Number(d.slice(8))}</Text>
                {count ? <View style={[s.dot, n > 0 && { backgroundColor: on ? C.blush : C.lip }]} /> : null}
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

function Arrow({ label, next, onPress }: { label: string; next?: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={s.arrow}>
      <Icon name={next ? 'chev' : 'back'} size={18} color={C.ink2} />
    </Pressable>
  );
}

const s = StyleSheet.create({
  box: { borderWidth: HAIR, borderColor: C.line, borderRadius: 14, padding: 12, gap: 2, backgroundColor: C.surface },
  top: { flexDirection: 'row', alignItems: 'center', paddingLeft: 8, marginBottom: 4 },
  month: { flex: 1, fontFamily: F.title2, fontSize: 15, color: C.ink },
  arrow: { width: 32, height: 32, borderRadius: 9, alignItems: 'center', justifyContent: 'center', backgroundColor: C.surface },
  week: { flexDirection: 'row', gap: 2 },
  head: { flex: 1, textAlign: 'center', fontSize: 12, color: C.muted, paddingVertical: 4 },
  cell: { flex: 1, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  num: { fontFamily: F.semi, fontSize: 13.5, lineHeight: 17 },
  dot: { width: 5, height: 5, borderRadius: 3, marginTop: 2 },
});
