import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { formatDateBR, hhmm, nowMin, today } from '@/domain/dates';
import { parseTime } from '@/domain/hours';
import { brl, parseBRL } from '@/domain/money';
import { pastProblem } from '@/domain/outcome';
import type { Appointment, PayMethod } from '@/domain/types';
import { useMimo } from '@/store/useMimo';
import { FinalPriceFields, useFinalFields, useWithFinals } from '@/ui/FinalPrices';
import { BigTitle, Button, Empty, Field, Page, Section } from '@/ui/kit';
import { LabeledTime, MethodPills, moneyText, PastDayField, readPastDay } from '@/ui/pickers';
import { toast } from '@/ui/Toast';
import { Text } from '@/ui/Text';
import { C, T } from '@/ui/theme';

// "Atendi", preenchido depois: hora combinada, chegada e término reais. Em um
// atendimento já concluído, serve para corrigir só o dia e as horas.
export default function Acertar() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const a = useMimo((s) => s.appointments.find((x) => x.id === id));
  if (!a) return <Page><Empty text="Atendimento não encontrado." /></Page>;
  return <Form a={a} />;
}

function Form({ a }: { a: Appointment }) {
  const { clients, settle, correctTimes } = useMimo();
  const [fixing] = useState(a.status === 'concluido');
  // como estava ao abrir: salvar não pode mexer na conta que ainda está na tela
  const [before] = useState(a);
  const fields = useFinalFields(fixing ? [] : (before.prices ?? []));
  const { due } = useWithFinals(before, fields.finals);

  const [dayText, setDayText] = useState(formatDateBR(a.date <= today() ? a.date : today()));
  const [startText, setStartText] = useState(hhmm(a.startMin));
  const [arrivedText, setArrivedText] = useState(hhmm(a.arrivedAtMin ?? a.startMin));
  const [endText, setEndText] = useState(() => {
    if (a.finishedAtMin != null) return hhmm(a.finishedAtMin);
    const end = Math.min((a.arrivedAtMin ?? a.startMin) + a.durationMin, 1439);
    return hhmm(a.date === today() ? Math.min(end, nowMin()) : end);
  });
  // vazio = o que falta, acompanhando o valor final
  const [valueText, setValue] = useState<string | null>(null);
  const value = valueText ?? moneyText(due);
  const [method, setMethod] = useState<PayMethod>('pix');
  const [notes, setNotes] = useState(a.notes ?? '');

  const date = readPastDay(dayText);
  const start = parseTime(startText);
  const arrived = parseTime(arrivedText);
  const finished = parseTime(endText);
  const cents = parseBRL(value);
  const problem =
    start == null || start >= 1440
      ? 'Confira a hora combinada: use 14:00 ou 14h30.'
      : pastProblem({ date, arrivedAtMin: arrived, finishedAtMin: finished, today: today(), now: nowMin() });
  const ready = !problem && (fixing || (!!fields.finals && cents != null && cents >= 0));
  const late = start != null && arrived != null ? arrived - start : 0;

  // mudou o combinado e a chegada era igual: a chegada acompanha
  const changeStart = (t: string) => {
    if (arrivedText === startText) setArrivedText(t);
    setStartText(t);
  };

  const save = () => {
    if (!ready || !date || start == null || arrived == null || finished == null) return;
    const times = { date, startMin: start, arrivedAtMin: arrived, finishedAtMin: finished };
    if (fixing) correctTimes(a.id, times);
    else settle(a.id, { ...times, finals: fields.finals ?? {}, receivedCents: cents ?? 0, method, notes: notes.trim() });
    router.back();
    toast(fixing ? 'Horários corrigidos' : 'Atendimento registrado');
  };

  return (
    <Page draft
      footer={
        <>
          {problem ? <Text style={[T.sub, { color: C.bad.fg }]}>{problem}</Text> : null}
          <Button label={fixing ? 'Salvar horários' : `Atendi e recebi ${brl(cents ?? 0)}`} onPress={save} disabled={!ready} />
        </>
      }
    >
      <View style={{ gap: 28 }}>
        <BigTitle>{clients.find((c) => c.id === a.clientId)?.name ?? 'Cliente'}</BigTitle>

        <Section title="Horários de verdade">
          <PastDayField text={dayText} onChange={setDayText} />
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <LabeledTime label="Combinado" value={startText} onChange={changeStart} />
            <LabeledTime label="Chegou" value={arrivedText} onChange={setArrivedText} />
            <LabeledTime label="Terminou" value={endText} onChange={setEndText} />
          </View>
          <Text style={T.sub}>
            {late > 0
              ? `Vai ficar como ${late} min de atraso. Se vocês combinaram outro horário, mude o "Combinado".`
              : 'Chegou no horário.'}
          </Text>
        </Section>

        {fixing ? null : (
          <>
            <Section title="Recebimento">
              <FinalPriceFields fields={fields} />
              <Field
                label="Quanto recebeu no fim"
                value={value}
                onChangeText={setValue}
                keyboardType="decimal-pad"
                selectTextOnFocus
                error={cents == null ? 'Use só números, como 45,00.' : undefined}
                hint={cents != null && cents !== due ? `Faltavam ${brl(due)}. A diferença fica como ${cents < due ? 'desconto' : 'acréscimo'}.` : undefined}
              />
              <MethodPills value={method} onChange={setMethod} />
            </Section>
            <Field label="Observações" value={notes} onChangeText={setNotes} placeholder="Ex.: veio mais cedo" multiline />
          </>
        )}
      </View>
    </Page>
  );
}
