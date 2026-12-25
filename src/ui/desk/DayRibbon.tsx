import { Pressable, StyleSheet, View } from 'react-native';

import { blockTitle } from '@/domain/blocks';
import { hhmm } from '@/domain/dates';
import type { Appointment, Block, DayHours } from '@/domain/types';
import { Text } from '@/ui/Text';
import { C, F } from '@/ui/theme';

import { HATCH, look } from './look';

/** O dia inteiro numa faixa: onde tem cliente, onde está livre e que horas são. */
export function DayRibbon({ hours, appts, blocks, now, name, onAppt }: {
  hours?: DayHours;
  appts: Appointment[];
  blocks: Block[];
  now: number;
  name: (clientId: string) => string;
  onAppt: (id: string) => void;
}) {
  const starts = [hours?.openMin, ...appts.map((a) => a.startMin), ...blocks.map((b) => b.startMin)].filter((x) => x != null);
  const ends = [hours?.closeMin, ...appts.map((a) => a.startMin + a.durationMin), ...blocks.map((b) => b.endMin)].filter((x) => x != null);
  if (!starts.length) return null;
  const from = Math.floor(Math.min(...starts) / 60) * 60;
  const to = Math.ceil(Math.max(...ends) / 60) * 60;
  const pct = (m: number) => `${((m - from) / (to - from)) * 100}%` as const;
  const box = (a: number, b: number) => ({ left: pct(a), width: `${((b - a) / (to - from)) * 100}%` as const });
  const marks = Array.from({ length: (to - from) / 60 + 1 }, (_, i) => from + i * 60);
  /** alguém marcado em cima: a etiqueta ficaria cortada */
  const busy = (x: number, y: number) => appts.some((a) => a.startMin < y && x < a.startMin + a.durationMin);
  const lunch = hours?.lunchStartMin != null && hours.lunchEndMin != null ? { a: hours.lunchStartMin, b: hours.lunchEndMin } : null;

  return (
    <View>
      <View style={s.track}>
        {marks.slice(1, -1).map((m) => (
          <View key={m} style={[s.tick, { left: pct(m) }]} />
        ))}
        {lunch ? (
          <View style={[s.off, HATCH, box(lunch.a, lunch.b)]}>
            {busy(lunch.a, lunch.b) ? null : <Text style={s.offT} numberOfLines={1}>Almoço</Text>}
          </View>
        ) : null}
        {blocks.map((b) => (
          <View key={b.id} style={[s.off, HATCH, box(b.startMin, b.endMin)]}>
            <Text style={s.offT} numberOfLines={1}>{blockTitle(b)}</Text>
          </View>
        ))}
        {appts.map((a) => {
          const l = look(a);
          return (
            <View key={a.id} style={[s.slot, box(a.startMin, a.startMin + a.durationMin)]}>
              <Pressable
                accessibilityRole="link"
                accessibilityLabel={`${hhmm(a.startMin)}, ${name(a.clientId)}`}
                onPress={() => onAppt(a.id)}
                style={[s.item, { backgroundColor: l.bg, borderColor: l.border, borderStyle: l.dashed ? 'dashed' : 'solid' }]}
              >
                <Text style={{ fontSize: 12.5, fontWeight: '600', color: l.fg }} numberOfLines={1}>{a.durationMin < 45 ? name(a.clientId).slice(0, 1) : name(a.clientId).split(' ')[0]}</Text>
                {a.durationMin < 45 ? null : <Text style={{ fontSize: 11.5, color: l.fg2 }} numberOfLines={1}>{hhmm(a.startMin)}</Text>}
              </Pressable>
            </View>
          );
        })}
        {now > from && now < to ? (
          <View pointerEvents="none" style={[s.now, { left: pct(now) }]}>
            <View style={s.nowTag}>
              <Text style={s.nowT}>{hhmm(now)}</Text>
            </View>
          </View>
        ) : null}
      </View>
      <View style={{ height: 18, marginTop: 6 }}>
        {marks.map((m, i) => (
          <Text key={m} style={[s.hour, { left: pct(m), transform: [{ translateX: i === 0 ? '0%' : i === marks.length - 1 ? '-100%' : '-50%' }] }]}>{m / 60}h</Text>
        ))}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  track: { height: 64, borderRadius: 10, backgroundColor: C.soft, marginTop: 12 },
  tick: { position: 'absolute', top: 0, bottom: 0, width: 1, backgroundColor: C.fill2 },
  off: { position: 'absolute', top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  offT: { fontSize: 11.5, color: C.muted, backgroundColor: C.soft, paddingHorizontal: 5, borderRadius: 4 },
  slot: { position: 'absolute', top: 5, bottom: 5, paddingHorizontal: 1.5 },
  item: { flex: 1, borderRadius: 7, borderWidth: 1, paddingHorizontal: 5, justifyContent: 'center', overflow: 'hidden' },
  now: { position: 'absolute', top: -6, bottom: 0, width: 2, marginLeft: -1, borderRadius: 1, backgroundColor: C.lip },
  nowTag: { position: 'absolute', top: -13, left: -20, width: 42, alignItems: 'center', borderRadius: 6, backgroundColor: C.lip, paddingVertical: 1 },
  nowT: { fontFamily: F.bold, fontSize: 11, lineHeight: 15, color: C.onLip },
  hour: { position: 'absolute', top: 0, fontSize: 11.5, color: C.muted, fontVariant: ['tabular-nums'] },
});
