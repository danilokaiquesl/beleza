import { ScrollView, View } from 'react-native';

import { dayMonth, hhmm, inMinutes, longDay, shortWeekday } from '@/domain/dates';
import { bookableDays, publicSlots, type SlotSource } from '@/domain/publicBooking';
import type { ISODate } from '@/domain/types';

import { useDesktop } from './desktop';
import { Card, Pill, st } from './kit';
import { MonthGrid } from './MonthGrid';
import { Text } from './Text';
import { T } from './theme';

/** Dias em fila e, embaixo, só os horários em que o atendimento cabe. */
export function SlotPicker({ source, durationMin, travelMin, date, onDate, time, onTime, hold }: {
  source: SlotSource;
  durationMin: number;
  travelMin: number;
  date: ISODate;
  onDate: (d: ISODate) => void;
  time: number | null;
  onTime: (m: number) => void;
  /** o que falta escolher antes de mostrar as horas */
  hold?: string;
}) {
  const desktop = useDesktop();
  const days = bookableDays(source);
  const slots = hold ? [] : publicSlots(source, date, durationMin, travelMin);
  if (!days.length) return <Text style={T.sub}>A agenda ainda não tem dias abertos.</Text>;
  const times = hold ? (
        <Text style={T.sub}>{hold}</Text>
      ) : slots.length ? (
        <View style={st.wrap}>
          {slots.map((m) => (
            <Pill key={m} label={hhmm(m)} selected={time === m} onPress={() => onTime(m)} />
          ))}
        </View>
      ) : (
        <Card>
          <Text style={T.body}>
            {longDay(date)} não tem {inMinutes(durationMin)} livres{travelMin ? ' contando o deslocamento' : ''}. Veja outro dia.
          </Text>
        </Card>
      );
  if (desktop) {
    return (
      <View style={{ flexDirection: 'row', gap: 24, alignItems: 'flex-start' }}>
        <View style={{ width: 312 }}>
          <MonthGrid value={date} onChange={onDate} canPick={(d) => days.includes(d)} />
        </View>
        <View style={{ flex: 1, gap: 12 }}>
          <Text style={T.label}>{longDay(date)}</Text>
          {times}
        </View>
      </View>
    );
  }
  return (
    <View style={{ gap: 12 }}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {days.map((d) => (
          <Pill key={d} label={`${shortWeekday(d)} ${dayMonth(d)}`} selected={d === date} onPress={() => onDate(d)} />
        ))}
      </ScrollView>
      {times}
    </View>
  );
}
