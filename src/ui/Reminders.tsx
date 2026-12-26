import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { hhmm, today } from '@/domain/dates';
import { isReminded, nextReminders, reminderDay } from '@/domain/reminders';
import type { Appointment } from '@/domain/types';
import { useMimo } from '@/store/useMimo';

import { p, Panel } from './desk/parts';
import { useDense } from './desktop';
import { Icon } from './Icon';
import { Button, List, Section } from './kit';
import { Text } from './Text';
import { C, F, HAIR, T } from './theme';
import { useClientMessages } from './useClientMessages';

/** Hoje: quem lembrar para o próximo dia com cliente. "Lembrada" é que ela abriu o WhatsApp dali. */
export function Reminders() {
  const { appointments, clients } = useMimo();
  const { remind } = useClientMessages();
  const dense = useDense();
  const day = today();
  const next = nextReminders(appointments, day);
  if (!next) return null;

  const title = `Lembrar para ${reminderDay(next.date, day)}`;
  const note = `${next.items.filter(isReminded).length} de ${next.items.length}`;
  const line = (a: Appointment, i: number) => (
    <View key={a.id} style={[dense ? [p.tr, p.trLine, s.deskLine] : s.line, !dense && i > 0 && s.top]}>
      <Pressable
        accessibilityRole="link"
        onPress={() => router.push(`/atendimento/${a.id}`)}
        style={({ pressed }) => [s.who, pressed && { opacity: 0.6 }]}
      >
        <Text style={dense ? [p.tdNum, { width: 44, fontFamily: F.semi }] : s.hour}>{hhmm(a.startMin)}</Text>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={dense ? p.tdName : s.name} numberOfLines={1}>{clients.find((c) => c.id === a.clientId)?.name ?? 'Cliente'}</Text>
          <Text style={dense ? s.deskSub : T.sub} numberOfLines={1}>{a.status === 'confirmado' ? 'Confirmada' : 'Falta confirmar'}</Text>
        </View>
      </Pressable>
      {isReminded(a) ? (
        <View style={s.done}>
          <Icon name="check" size={16} color={C.ok.fg} />
          <Text style={{ fontSize: 13.5, fontWeight: '600', color: C.ok.fg }}>Lembrada</Text>
        </View>
      ) : (
        <Button small kind="secondary" icon="wa" label="Lembrar" onPress={() => remind(a)} />
      )}
    </View>
  );

  return dense ? (
    <Panel title={title} note={note}>
      {next.items.map(line)}
      <View style={{ height: 6 }} />
    </Panel>
  ) : (
    <Section title={title} note={note}>
      <List>{next.items.map(line)}</List>
    </Section>
  );
}

const s = StyleSheet.create({
  line: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64, paddingHorizontal: 14, paddingVertical: 10 },
  deskLine: { gap: 12, paddingVertical: 10 },
  top: { borderTopWidth: HAIR, borderTopColor: C.lineSoft },
  who: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 12 },
  hour: { width: 48, fontFamily: F.title2, fontSize: 16, color: C.ink },
  name: { fontSize: 15.5, fontWeight: '600', color: C.ink },
  deskSub: { fontSize: 13, lineHeight: 18, color: C.muted },
  done: { flexDirection: 'row', alignItems: 'center', gap: 5 },
});
