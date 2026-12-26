import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { totalCents } from '@/domain/booking';
import { addDays, dayMonth, formatDateBR, hhmm, longDay, nowMin, today } from '@/domain/dates';
import { brl, parseBRL } from '@/domain/money';
import { heldDeposit, needsOutcome } from '@/domain/outcome';
import { isRequest } from '@/domain/reminders';
import { freeSlots } from '@/domain/slots';
import type { Appointment, PayMethod } from '@/domain/types';
import { useMimo } from '@/store/useMimo';
import { timeRange } from '@/ui/appt';
import { BigTitle, Button, Empty, Field, Option, Page, Section, Segmented } from '@/ui/kit';
import { MethodPills, moneyText, NextDays, PastDayField, readPastDay, SlotPills } from '@/ui/pickers';
import { toast } from '@/ui/Toast';
import { Text } from '@/ui/Text';
import { T } from '@/ui/theme';

// O horário não aconteceu: faltou ou remarcou, e às vezes a cliente paga mesmo
// assim. Num horário já desmarcado, serve só para lançar o valor recebido.
export default function NaoVeio() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const a = useMimo((s) => s.appointments.find((x) => x.id === id));
  if (!a) return <Page><Empty text="Atendimento não encontrado." /></Page>;
  return <Form a={a} />;
}

function Form({ a }: { a: Appointment }) {
  const { clients, appointments, blocks, settings, notAttended, receiveForDay } = useMimo();
  const { from } = useLocalSearchParams<{ from?: string }>();
  const [moneyOnly] = useState(a.status === 'desmarcado');
  const [outcome, setOutcome] = useState<'faltou' | 'remarcou'>(a.date > today() || (isRequest(a) && !needsOutcome(a, today(), nowMin())) ? 'remarcou' : 'faltou');
  const [hasDate, setHasDate] = useState<'sim' | 'nao'>('sim');
  const [date, setDate] = useState(addDays(today(), 1));
  const [startMin, setStartMin] = useState<number | null>(null);
  const [paid, setPaid] = useState<'sim' | 'nao'>(moneyOnly ? 'sim' : 'nao');
  const [value, setValue] = useState(moneyText(totalCents(a)));
  const [method, setMethod] = useState<PayMethod>('pix');
  const [dayText, setDayText] = useState(formatDateBR(a.date < today() ? a.date : today()));
  const [use, setUse] = useState<'dia' | 'proximo' | null>(null);
  const [notes, setNotes] = useState(a.notes ?? '');

  const slots = useMemo(
    () =>
      freeSlots({
        date,
        durationMin: a.durationMin,
        place: a.place,
        travelMin: a.travelMin,
        settings,
        appointments,
        blocks,
        ignoreId: a.id,
        notBeforeMin: date === today() ? nowMin() : undefined,
      }),
    [date, a, settings, appointments, blocks],
  );

  const held = heldDeposit(a);
  const moving = !moneyOnly && outcome === 'remarcou';
  const withNext = moving && hasDate === 'sim';
  const next = withNext && startMin != null && slots.includes(startMin) ? { date, startMin } : undefined;
  const cents = parseBRL(value);
  const paidDay = readPastDay(dayText);
  const paidOk = paid === 'nao' || (cents != null && cents > 0 && !!paidDay && paidDay <= today());
  // só pergunta o destino quando há dinheiro e um próximo horário para abater
  const money = held + (paid === 'sim' ? cents ?? 0 : 0);
  const asksUse = withNext && money > 0;
  const ready = paidOk && (!withNext || !!next) && (!asksUse || use != null);
  const first = clients.find((c) => c.id === a.clientId)?.name.split(' ')[0] ?? 'Cliente';

  const save = () => {
    if (!ready) return;
    const received = paid === 'sim' && cents && paidDay ? { cents, method, date: paidDay } : undefined;
    if (moneyOnly) {
      if (received) receiveForDay(a.id, received);
      router.back();
      toast(`${brl(received?.cents ?? 0)} no Financeiro`);
      return;
    }
    const created = notAttended(a.id, {
      outcome,
      next,
      received,
      moneyUse: asksUse && use === 'proximo' ? 'proximo' : 'dia',
      notes: notes.trim() || undefined,
    });
    // no painel (TV ou tablet à vista das clientes), volta para ele em vez de abrir a ficha
    if (from === 'painel') router.back();
    // abre o que ficou combinado; quem veio de "Já atendi" não tem tela atrás para ver
    // com horário novo, a tela do atendimento oferece avisar a cliente
    else router.dismissTo({ pathname: '/atendimento/[id]', params: { id: created?.id ?? a.id, ...(created && { avisar: 'mudou' }) } });
    toast(created ? `Remarcado para ${dayMonth(created.date)} às ${hhmm(created.startMin)}` : outcome === 'faltou' ? 'Marcado como não veio' : 'Marcado como remarcado');
  };

  const label = !paidOk
    ? 'Confira o valor recebido'
    : withNext && !next
      ? 'Escolha o novo horário'
      : asksUse && !use
        ? 'Diga para que é o valor'
        : moneyOnly
          ? `Lançar ${brl(cents ?? 0)}`
          : 'Salvar';

  return (
    <Page draft footer={<Button label={label} onPress={save} disabled={!ready} />}>
      <View style={{ gap: 28 }}>
        <View style={{ gap: 8 }}>
          <BigTitle>{first}</BigTitle>
          <Text style={T.sub}>
            {longDay(a.date)} · {timeRange(a)}
          </Text>
        </View>

        {moneyOnly || a.date > today() ? null : (
          <Section title="O que aconteceu">
            <Segmented<'faltou' | 'remarcou'>
              value={outcome}
              onChange={setOutcome}
              options={[
                { value: 'faltou', label: 'Não veio' },
                { value: 'remarcou', label: 'Remarcou' },
              ]}
            />
          </Section>
        )}

        {moving ? (
          <Section title="Novo horário">
            <Segmented<'sim' | 'nao'>
              value={hasDate}
              onChange={setHasDate}
              options={[
                { value: 'sim', label: 'Já tem data' },
                { value: 'nao', label: 'Ainda não sabe' },
              ]}
            />
            {withNext ? (
              <>
                <NextDays date={date} onChange={(d) => { setDate(d); setStartMin(null); }} />
                <SlotPills slots={slots} value={startMin} onChange={setStartMin} durationMin={a.durationMin} />
              </>
            ) : null}
          </Section>
        ) : null}

        <Section title={moneyOnly ? 'Valor recebido' : 'Ela pagou algum valor?'}>
          {moneyOnly ? null : (
            <Segmented<'sim' | 'nao'>
              value={paid}
              onChange={setPaid}
              options={[
                { value: 'nao', label: 'Não' },
                { value: 'sim', label: 'Pagou' },
              ]}
            />
          )}
          {held > 0 ? <Text style={T.sub}>Além do sinal de {brl(held)}, que você já recebeu.</Text> : null}
          {paid === 'sim' ? (
            <>
              <Field
                label="Quanto"
                value={value}
                onChangeText={setValue}
                keyboardType="decimal-pad"
                selectTextOnFocus
                error={cents == null || cents <= 0 ? 'Use só números, como 45,00.' : undefined}
              />
              <MethodPills value={method} onChange={setMethod} />
              <PastDayField label="Dia em que recebeu" text={dayText} onChange={setDayText} />
            </>
          ) : null}
        </Section>

        {asksUse ? (
          <Section title={`Para que são os ${brl(money)}?`}>
            <Option
              label="Pagar o dia perdido"
              sub={`No próximo horário ela paga o valor cheio, ${brl(totalCents(a))}`}
              selected={use === 'dia'}
              onPress={() => setUse('dia')}
            />
            <Option
              label="Sinal do próximo horário"
              sub={`No próximo horário faltam ${brl(Math.max(0, totalCents(a) - money))}`}
              selected={use === 'proximo'}
              onPress={() => setUse('proximo')}
            />
          </Section>
        ) : null}

        {moneyOnly ? null : (
          <Field label="Observações" value={notes} onChangeText={setNotes} placeholder="Ex.: teve um imprevisto e fez questão de pagar" multiline />
        )}
      </View>
    </Page>
  );
}
