import { useState } from 'react';
import { Pressable, StyleSheet, View, type ViewStyle } from 'react-native';

import { blockTitle } from '@/domain/blocks';
import { hhmm, nowMin, shortWeekday, today, weekday } from '@/domain/dates';
import type { Appointment, Block, ISODate, Settings } from '@/domain/types';
import { lanes, weekSpan } from '@/domain/week';
import { Text } from '@/ui/Text';
import { C, F, HAIR } from '@/ui/theme';

import { HATCH, LEGEND, look } from './look';
import { p } from './parts';

/** Faixa `lane` de `of`, com 2 px de folga de cada lado. */
const inset = (lane: number, of: number) => ({ left: `calc(${(lane / of) * 100}% + 2px)`, width: `calc(${100 / of}% - 4px)` }) as unknown as ViewStyle;

const RAIL = 56;
const STEP = 30;

/** Grade de horas de um dia ou de uma semana. Clicar num espaço vazio marca ali. */
export function TimeGrid({ days, appointments, blocks, hours, name, detail, onDay, onAppt, onBlock, onSlot }: {
  days: ISODate[];
  appointments: Appointment[];
  blocks: Block[];
  hours: Settings['hours'];
  name: (clientId: string) => string;
  detail: (a: Appointment) => string;
  onDay?: (d: ISODate) => void;
  onAppt: (id: string) => void;
  onBlock: (b: Block) => void;
  onSlot: (d: ISODate, startMin: number) => void;
}) {
  const one = days.length === 1;
  const HOUR = one ? 76 : 62;
  const list = appointments.filter((a) => days.includes(a.date) && a.status !== 'desmarcado');
  const mine = blocks.filter((b) => days.includes(b.date));
  const { from, to } = weekSpan(days, hours, list, mine);
  const y = (min: number) => ((min - from) / 60) * HOUR;
  const marks = Array.from({ length: (to - from) / 60 }, (_, i) => from + i * 60);
  const now = nowMin();
  const [hover, setHover] = useState<{ d: ISODate; m: number } | null>(null);
  const canBook = (d: ISODate, m: number) => {
    const h = hours[weekday(d)];
    return !!h && m >= h.openMin && m < h.closeMin && (d > today() || (d === today() && m > now));
  };
  const at = (offsetY: number) => from + Math.floor(((offsetY / HOUR) * 60) / STEP) * STEP;

  return (
    <View style={p.panel}>
      {one ? null : (
        <View style={s.heads}>
          <View style={{ width: RAIL }} />
          {days.map((d) => {
            const isToday = d === today();
            const n = list.filter((a) => a.date === d).length;
            return (
              <Pressable
                key={d}
                accessibilityRole="button"
                accessibilityLabel={`Abrir ${shortWeekday(d)} ${d.slice(8)}, ${n} ${n === 1 ? 'atendimento' : 'atendimentos'}`}
                onPress={() => onDay?.(d)}
                style={s.head}
              >
                <Text style={{ fontSize: 13, fontWeight: '500', color: isToday ? C.lipText : C.muted }}>{shortWeekday(d)}</Text>
                <View style={[s.num, isToday && { backgroundColor: C.lip }]}>
                  <Text style={{ fontFamily: F.title, fontSize: 15.5, color: isToday ? C.onLip : C.ink }}>{Number(d.slice(8))}</Text>
                </View>
              </Pressable>
            );
          })}
        </View>
      )}

      <View style={{ flexDirection: 'row', height: y(to), marginTop: one ? 14 : 0 }}>
        <View style={{ width: RAIL }}>
          {marks.map((m, i) => (
            <Text key={m} style={[s.hour, { top: y(m) - (i === 0 && !one ? -4 : 8) }]}>{hhmm(m)}</Text>
          ))}
        </View>
        {days.map((d) => {
          const h = hours[weekday(d)];
          const off = !h ? [[from, to]] : [[from, h.openMin], ...(h.lunchStartMin != null && h.lunchEndMin != null ? [[h.lunchStartMin, h.lunchEndMin]] : []), [h.closeMin, to]].filter(([a, b]) => b > a);
          const here = list.filter((a) => a.date === d);
          const side = lanes(here.map((a) => ({ id: a.id, start: a.startMin, end: a.startMin + a.durationMin })));
          return (
            <Pressable
              key={d}
              accessibilityElementsHidden
              tabIndex={-1}
              onPress={(e) => {
                const m = at((e.nativeEvent as unknown as { offsetY: number }).offsetY);
                if (canBook(d, m)) onSlot(d, m);
              }}
              onPointerMove={(e) => {
                const ev = e.nativeEvent as unknown as { offsetY: number; target: unknown; currentTarget: unknown };
                // em cima de um horário marcado o mouse está nele, não no espaço vazio
                const m = e.target === e.currentTarget ? at(ev.offsetY) : -1;
                const next = m >= 0 && canBook(d, m) ? { d, m } : null;
                if (next?.d !== hover?.d || next?.m !== hover?.m) setHover(next);
              }}
              onPointerLeave={() => setHover(null)}
              style={[s.col, { cursor: hover?.d === d ? 'pointer' : 'auto' }]}
            >
              {marks.map((m, i) => (
                <View key={m} pointerEvents="none" style={[s.rule, { top: y(m), opacity: i === 0 && one ? 0 : 1 }]} />
              ))}
              {off.map(([a, b]) => (
                <View key={a} pointerEvents="none" style={[s.off, HATCH, { top: y(a), height: y(b) - y(a) }]} />
              ))}
              {hover?.d === d ? (
                <View pointerEvents="none" style={[s.ghost, { top: y(hover.m) + 1, height: (STEP / 60) * HOUR - 2 }]}>
                  <Text style={{ fontSize: 12.5, fontWeight: '600', color: C.lipText }}>Marcar às {hhmm(hover.m)}</Text>
                </View>
              ) : null}
              {mine
                .filter((b) => b.date === d)
                .map((b) => (
                  <Pressable
                    key={b.id}
                    accessibilityRole="button"
                    accessibilityLabel={`${blockTitle(b)}, ${hhmm(b.startMin)} a ${hhmm(b.endMin)}, bloqueado`}
                    onPress={(e) => {
                      e.stopPropagation();
                      onBlock(b);
                    }}
                    style={[s.item, { left: 2, right: 2, top: y(b.startMin) + 1, height: Math.max(20, y(b.endMin) - y(b.startMin) - 2), backgroundColor: C.doneBg }]}
                  >
                    <Text style={{ fontSize: 12.5, color: C.muted }} numberOfLines={1}>{blockTitle(b)}</Text>
                  </Pressable>
                ))}
              {here.map((a) => {
                const l = look(a);
                const height = Math.max(22, (a.durationMin / 60) * HOUR - 2);
                const { lane, of } = side.get(a.id) ?? { lane: 0, of: 1 };
                const flat = height < 40;
                return (
                  <Pressable
                    key={a.id}
                    accessibilityRole="link"
                    accessibilityLabel={`${name(a.clientId)}, ${hhmm(a.startMin)}`}
                    onPress={(e) => {
                      e.stopPropagation();
                      onAppt(a.id);
                    }}
                    style={[
                      s.item,
                      {
                        ...inset(lane, of),
                        top: y(a.startMin) + 1,
                        height,
                        backgroundColor: l.bg,
                        borderColor: l.border,
                        borderStyle: l.dashed ? 'dashed' : 'solid',
                        borderWidth: 1,
                      },
                      flat && { paddingVertical: 1, justifyContent: 'center' },
                    ]}
                  >
                    {l.dashed ? null : <View style={[s.bar, { backgroundColor: l.bar }]} />}
                    <Text style={{ fontSize: one ? 14 : 13, lineHeight: 17, fontWeight: '600', color: l.fg }} numberOfLines={1}>
                      {one ? name(a.clientId) : name(a.clientId).split(' ')[0]}
                      <Text style={{ fontFamily: F.text, fontSize: 12.5, color: l.fg2 }}>  {hhmm(a.startMin)}{one ? ` às ${hhmm(a.startMin + a.durationMin)}` : ''}{one && flat ? `  ${detail(a)}` : ''}</Text>
                    </Text>
                    {flat ? null : <Text style={{ fontSize: one ? 13 : 12.5, lineHeight: 16, color: l.fg2 }} numberOfLines={height > 56 && !one ? 2 : 1}>{detail(a)}</Text>}
                  </Pressable>
                );
              })}
              {d === today() && now >= from && now <= to ? (
                <View pointerEvents="none" style={[s.now, { top: y(now) }]}>
                  <View style={s.dot} />
                </View>
              ) : null}
            </Pressable>
          );
        })}
      </View>

      <View style={s.legend}>
        {LEGEND.map((k) => (
          <View key={k.text} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <View style={{ width: 12, height: 12, borderRadius: 4, borderWidth: 1, borderStyle: k.look.dashed ? 'dashed' : 'solid', borderColor: k.look.border, backgroundColor: k.look.bg }} />
            <Text style={{ fontSize: 12.5, color: C.muted }}>{k.text}</Text>
          </View>
        ))}
        <Text style={{ fontSize: 12.5, color: C.muted, marginLeft: 'auto' }}>Clique num horário vazio para marcar.</Text>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  heads: { position: 'sticky' as 'absolute', top: 0, zIndex: 3, flexDirection: 'row', backgroundColor: C.surface, borderBottomWidth: HAIR, borderBottomColor: C.line, borderTopLeftRadius: 13, borderTopRightRadius: 13 },
  head: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, minHeight: 46 },
  num: { minWidth: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  hour: { position: 'absolute', right: 10, fontSize: 12, lineHeight: 16, color: C.muted, fontVariant: ['tabular-nums'] },
  col: { flex: 1, minWidth: 0, borderLeftWidth: HAIR, borderLeftColor: C.lineSoft },
  rule: { position: 'absolute', left: 0, right: 0, height: 1, backgroundColor: C.lineSoft },
  off: { position: 'absolute', left: 0, right: 0, backgroundColor: C.thead },
  ghost: { position: 'absolute', left: 2, right: 2, borderRadius: 7, borderWidth: 1, borderColor: C.lipText, backgroundColor: C.soft, paddingHorizontal: 9, justifyContent: 'center' },
  item: { position: 'absolute', borderRadius: 7, paddingLeft: 10, paddingRight: 6, paddingVertical: 5, overflow: 'hidden' },
  bar: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 3 },
  now: { position: 'absolute', left: 0, right: 0, height: 2, marginTop: -1, backgroundColor: C.lip },
  dot: { position: 'absolute', left: -4, top: -3, width: 8, height: 8, borderRadius: 4, backgroundColor: C.lip },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 16, paddingHorizontal: 18, paddingVertical: 12, borderTopWidth: HAIR, borderTopColor: C.lineSoft },
});
