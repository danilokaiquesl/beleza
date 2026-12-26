import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { dayMonth, hhmm, nowMin, today } from '@/domain/dates';
import { openDeposits, waitingText } from '@/domain/deposits';
import { brl } from '@/domain/money';
import type { Appointment } from '@/domain/types';
import { useMimo } from '@/store/useMimo';

import { DepositSheets, type DepositStep } from './DepositSheets';
import { p, Panel } from './desk/parts';
import { useDense } from './desktop';
import { Button, List, Section } from './kit';
import { Text } from './Text';
import { C, HAIR, T } from './theme';

/** Hoje: os sinais que ainda não caíram. Quem avisou que pagou vem primeiro. */
export function OpenDeposits() {
  const { appointments, clients } = useMimo();
  const dense = useDense();
  const [step, setStep] = useState<DepositStep | null>(null);
  // o horário sai da lista quando o Pix cai, e a mensagem ainda está na tela
  const [id, setId] = useState<string | null>(null);
  const day = today();
  const items = openDeposits(appointments, day, nowMin());
  const appt = appointments.find((a) => a.id === id);
  const sheets = appt ? <DepositSheets key={appt.id} appt={appt} step={step} onStep={setStep} /> : null;
  if (!items.length) return sheets;

  const total = brl(items.reduce((sum, a) => sum + a.depositCents, 0));
  const open = (a: Appointment, s: DepositStep) => {
    setId(a.id);
    setStep(s);
  };
  const line = (a: Appointment, i: number) => {
    const sub = dense ? st.deskSub : T.sub;
    return (
      <View key={a.id} style={[dense ? [p.tr, p.trLine, st.deskLine] : st.line, !dense && i > 0 && st.top]}>
        <Pressable
          accessibilityRole="link"
          onPress={() => router.push(`/atendimento/${a.id}`)}
          style={({ pressed }) => [{ flex: 1, minWidth: 0, gap: 1 }, pressed && { opacity: 0.6 }]}
        >
          <Text style={dense ? p.tdName : st.name} numberOfLines={1}>{clients.find((c) => c.id === a.clientId)?.name ?? 'Cliente'}</Text>
          <Text style={sub} numberOfLines={1}>{a.date === day ? 'hoje' : dayMonth(a.date)} às {hhmm(a.startMin)} · {brl(a.depositCents)}</Text>
          <Text style={[sub, { fontWeight: '600', color: a.depositClaimedAt ? C.ok.fg : C.warn.fg }]} numberOfLines={1}>
            {a.depositClaimedAt ? 'Avisou que pagou' : waitingText(a, day)}
          </Text>
        </Pressable>
        {a.depositClaimedAt ? (
          <Button small label="Conferir" onPress={() => open(a, 'conferir')} />
        ) : (
          <Button small kind="secondary" icon="wa" label="Cobrar" onPress={() => open(a, 'cobrar')} />
        )}
      </View>
    );
  };

  return (
    <>
      {dense ? (
        <Panel title="Sinais em aberto" note={total}>
          {items.map(line)}
          <View style={{ height: 6 }} />
        </Panel>
      ) : (
        <Section title="Sinais em aberto" note={total}>
          <List>{items.map(line)}</List>
        </Section>
      )}
      {sheets}
    </>
  );
}

const st = StyleSheet.create({
  line: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64, paddingHorizontal: 14, paddingVertical: 12 },
  deskLine: { gap: 12, paddingVertical: 10 },
  top: { borderTopWidth: HAIR, borderTopColor: C.lineSoft },
  name: { fontSize: 15.5, fontWeight: '600', color: C.ink },
  deskSub: { fontSize: 13, lineHeight: 18, color: C.muted },
});
