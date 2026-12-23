import { Pressable, StyleSheet, View } from 'react-native';

import { blockTitle } from '@/domain/blocks';
import { hhmm, nowMin, shortWeekday, today, weekday } from '@/domain/dates';
import type { Appointment, Block, ISODate, Settings } from '@/domain/types';
import { weekSpan } from '@/domain/week';

import { Text } from './Text';
import { C, F } from './theme';

const HOUR_H = 52;
const RAIL = 34;

/** Sete dias lado a lado: cada bloco é um horário, na altura da hora em que acontece. */
export function WeekGrid({ days, appointments, blocks, hours, name, onDay, onAppt }: {
  days: ISODate[];
  appointments: Appointment[];
  blocks: Block[];
  hours: Settings['hours'];
  name: (clientId: string) => string;
  onDay: (d: ISODate) => void;
  onAppt: (id: string) => void;
}) {
  const list = appointments.filter((a) => days.includes(a.date) && a.status !== 'desmarcado');
  const mine = blocks.filter((b) => days.includes(b.date));
  const { from, to } = weekSpan(days, hours, list, mine);
  const y = (min: number) => ((min - from) / 60) * HOUR_H;
  const lines = Array.from({ length: (to - from) / 60 + 1 }, (_, i) => from + i * 60);
  const now = nowMin();

  return (
    <View style={{ marginHorizontal: -6 }}>
      <View style={{ flexDirection: 'row', paddingLeft: RAIL }}>
        {days.map((d) => {
          const isToday = d === today();
          const n = list.filter((a) => a.date === d).length;
          return (
            <Pressable
              key={d}
              accessibilityRole="button"
              accessibilityLabel={`Abrir ${shortWeekday(d)} ${d.slice(8)}, ${n} ${n === 1 ? 'atendimento' : 'atendimentos'}`}
              onPress={() => onDay(d)}
              style={s.head}
            >
              <Text style={{ fontSize: 12, color: C.muted }}>{shortWeekday(d)}</Text>
              <View style={[s.num, isToday && { backgroundColor: C.wine }]}>
                <Text style={{ fontFamily: F.title, fontSize: 16, color: isToday ? C.onWine : C.ink }}>{Number(d.slice(8))}</Text>
              </View>
            </Pressable>
          );
        })}
      </View>

      <View style={{ height: y(to) + 8 }}>
        {lines.map((m) => (
          <View key={m} style={[s.line, { top: y(m) }]}>
            <Text style={s.hour}>{Math.floor(m / 60)}h</Text>
            <View style={s.rule} />
          </View>
        ))}
        <View style={s.cols}>
          {days.map((d) => {
            const h = hours[weekday(d)];
            return (
              <View key={d} style={[s.col, !h && { backgroundColor: C.soft }]}>
                {mine
                  .filter((b) => b.date === d)
                  .map((b) => (
                    <View key={b.id} style={[s.item, { top: y(b.startMin), height: Math.max(20, y(b.endMin) - y(b.startMin) - 2), backgroundColor: C.fill2 }]}>
                      <Text style={[s.itemT, { color: C.muted }]} numberOfLines={2}>{blockTitle(b)}</Text>
                    </View>
                  ))}
                {list
                  .filter((a) => a.date === d)
                  .map((a) => {
                    const solid = a.status === 'confirmado' || a.status === 'chegou';
                    const past = a.status === 'concluido' || a.status === 'faltou';
                    return (
                      <Pressable
                        key={a.id}
                        accessibilityRole="button"
                        accessibilityLabel={`${name(a.clientId)}, ${hhmm(a.startMin)}`}
                        onPress={() => onAppt(a.id)}
                        style={[
                          s.item,
                          { top: y(a.startMin), height: Math.max(22, (a.durationMin / 60) * HOUR_H - 2) },
                          solid ? { backgroundColor: C.wine } : past ? { backgroundColor: C.fill2 } : { backgroundColor: C.blush },
                        ]}
                      >
                        <Text style={[s.itemT, { color: solid ? C.onWine : past ? C.ink2 : C.onBlush }]} numberOfLines={a.durationMin >= 45 ? 2 : 1}>
                          {name(a.clientId).split(' ')[0]}
                        </Text>
                      </Pressable>
                    );
                  })}
                {d === today() && now >= from && now <= to ? <View style={[s.now, { top: y(now) }]} /> : null}
              </View>
            );
          })}
        </View>
      </View>
      <View style={s.legend}>
        <Key color={C.blush} text="Falta confirmar" />
        <Key color={C.wine} text="Confirmado" />
        <Key color={C.fill2} text="Já passou ou bloqueado" />
      </View>
    </View>
  );
}

function Key({ color, text }: { color: string; text: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <View style={{ width: 12, height: 12, borderRadius: 4, backgroundColor: color }} />
      <Text style={{ fontSize: 12.5, color: C.muted }}>{text}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  head: { flex: 1, alignItems: 'center', gap: 2, paddingBottom: 10, minHeight: 44 },
  num: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  line: { position: 'absolute', left: 0, right: 0, flexDirection: 'row', alignItems: 'center', height: 1 },
  hour: { width: RAIL, fontSize: 11.5, color: C.muted },
  rule: { flex: 1, height: 1, backgroundColor: C.lineSoft },
  cols: { position: 'absolute', left: RAIL, right: 0, top: 0, bottom: 8, flexDirection: 'row', gap: 2 },
  col: { flex: 1, borderRadius: 6 },
  item: { position: 'absolute', left: 0, right: 0, borderRadius: 6, paddingHorizontal: 3, paddingTop: 2, overflow: 'hidden' },
  itemT: { fontSize: 11, lineHeight: 13, fontWeight: '600' },
  now: { position: 'absolute', left: 0, right: 0, height: 2, backgroundColor: C.lip },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 14, paddingTop: 14, paddingLeft: 6 },
});
