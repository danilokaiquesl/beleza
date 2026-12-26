import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { sumServices } from '@/domain/booking';
import { formatDateBR, hhmm, nowMin, today } from '@/domain/dates';
import { parseTime } from '@/domain/hours';
import { brl, parseBRL } from '@/domain/money';
import { pastProblem } from '@/domain/outcome';
import { pricesOf } from '@/domain/prices';
import type { PayMethod, Place } from '@/domain/types';
import { useMimo } from '@/store/useMimo';
import { FinalPriceFields, useFinalFields } from '@/ui/FinalPrices';
import { Button, Field, Page, Section, Segmented, SumLine } from '@/ui/kit';
import { ClientPicker, LabeledTime, MethodPills, moneyText, PastDayField, readPastDay, ServicePicker } from '@/ui/pickers';
import { toast } from '@/ui/Toast';
import { Text } from '@/ui/Text';
import { C, T } from '@/ui/theme';

// Registra o que já aconteceu e não estava na agenda (encaixe, cliente em cima
// da hora). Aceita qualquer dia e hora passados, mesmo fora do expediente.
export default function JaAtendi() {
  const params = useLocalSearchParams<{ date?: string; clientId?: string }>();
  const { services, book, settle } = useMimo();

  const [came, setCame] = useState<'sim' | 'nao'>('sim');
  const [clientId, setClientId] = useState(params.clientId ?? '');
  const [serviceIds, setServiceIds] = useState<string[]>([]);
  const [place, setPlace] = useState<Place>('salao');
  const [feeText, setFeeText] = useState('');
  const [dayText, setDayText] = useState(formatDateBR(params.date && params.date <= today() ? params.date : today()));
  const [startText, setStartText] = useState('');
  // vazio = sugestão calculada (tempo e preço dos serviços)
  const [endText, setEndText] = useState<string | null>(null);
  const [valueText, setValueText] = useState<string | null>(null);
  const [method, setMethod] = useState<PayMethod>('pix');
  const [notes, setNotes] = useState('');

  const { priceCents, durationMin } = sumServices(services.filter((s) => serviceIds.includes(s.id)));
  const prices = pricesOf(services.filter((s) => serviceIds.includes(s.id)));
  const fields = useFinalFields(prices);
  const fee = place === 'domicilio' ? parseBRL(feeText) ?? 0 : 0;
  const total = priceCents + fee + prices.reduce((n, p) => n + (fields.finals?.[p.serviceId] ?? p.minCents) - p.minCents, 0);

  const date = readPastDay(dayText);
  const start = parseTime(startText);
  const cap = date === today() ? nowMin() : 1439;
  const end = endText ?? (start != null && durationMin ? hhmm(Math.max(start, Math.min(start + durationMin, cap))) : '');
  const value = valueText ?? moneyText(total);
  const cents = parseBRL(value);

  const chosen = !!clientId && serviceIds.length > 0;
  // sem atendimento só importa o horário que estava combinado
  const problem = !startText
    ? null
    : pastProblem({
        date,
        arrivedAtMin: start,
        finishedAtMin: came === 'sim' ? parseTime(end) : start == null ? null : start + 1,
        today: today(),
        now: came === 'sim' ? nowMin() : 1440,
      });
  const ready = chosen && start != null && !problem && (came === 'nao' || (!!fields.finals && cents != null && cents >= 0));

  const save = () => {
    if (!ready || !date || start == null) return;
    const finished = parseTime(end) ?? start + durationMin;
    const a = book({
      clientId,
      serviceIds,
      date,
      startMin: start,
      durationMin: came === 'sim' ? finished - start : durationMin,
      place,
      travelMin: 0,
      servicesCents: priceCents,
      ...(prices.length && { prices }),
      travelFeeCents: fee,
      discountCents: 0,
      depositCents: 0,
      depositStatus: 'sem_sinal',
      notes: notes.trim() || undefined,
    });
    if (came === 'nao') {
      router.replace({ pathname: '/nao-veio', params: { id: a.id } });
      return;
    }
    settle(a.id, { date, startMin: start, arrivedAtMin: start, finishedAtMin: finished, finals: fields.finals ?? {}, receivedCents: cents ?? 0, method });
    router.replace(`/atendimento/${a.id}`);
    toast('Atendimento registrado');
  };

  return (
    <Page draft
      footer={
        <>
          {problem ? <Text style={[T.sub, { color: C.bad.fg }]}>{problem}</Text> : null}
          {came === 'sim' && chosen ? <SumLine bold label="Recebido" value={brl(cents ?? 0)} /> : null}
          <Button
            label={!chosen ? 'Escolha cliente e serviço' : !startText ? 'Coloque o horário' : came === 'sim' ? 'Registrar atendimento' : 'Continuar'}
            onPress={save}
            disabled={!ready}
          />
        </>
      }
    >
      <View style={{ gap: 28 }}>
        <Section title="O que aconteceu">
          <Segmented<'sim' | 'nao'>
            value={came}
            onChange={setCame}
            options={[
              { value: 'sim', label: 'Atendi' },
              { value: 'nao', label: 'Não atendi' },
            ]}
          />
          {came === 'nao' ? <Text style={T.sub}>Na próxima tela você diz se ela remarcou e quanto pagou.</Text> : null}
        </Section>

        <ClientPicker clientId={clientId} onChange={setClientId} />
        <ServicePicker
          serviceIds={serviceIds}
          onToggle={(id) => setServiceIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]))}
        />

        <Section title="Quando">
          <PastDayField text={dayText} onChange={setDayText} />
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <LabeledTime label={came === 'sim' ? 'Começou às' : 'Horário combinado'} value={startText} onChange={setStartText} />
            {came === 'sim' ? <LabeledTime label="Terminou às" value={end} onChange={setEndText} /> : null}
          </View>
        </Section>

        <Section title="Onde">
          <Segmented<Place>
            value={place}
            onChange={setPlace}
            options={[
              { value: 'salao', label: 'No espaço' },
              { value: 'domicilio', label: 'Domicílio' },
            ]}
          />
          {place === 'domicilio' ? (
            <Field label="Taxa de deslocamento" value={feeText} onChangeText={setFeeText} placeholder="0,00" keyboardType="decimal-pad" />
          ) : null}
        </Section>

        {came === 'sim' ? (
          <Section title="Recebimento">
            <FinalPriceFields fields={fields} />
            <Field
              label="Quanto recebeu"
              value={value}
              onChangeText={setValueText}
              keyboardType="decimal-pad"
              selectTextOnFocus
              error={cents == null ? 'Use só números, como 45,00.' : undefined}
              hint={cents != null && cents !== total ? `${prices.length ? 'O total seria' : 'Pela tabela seriam'} ${brl(total)}. A diferença fica como ${cents < total ? 'desconto' : 'acréscimo'}.` : undefined}
            />
            <MethodPills value={method} onChange={setMethod} />
          </Section>
        ) : null}

        <Field label="Observações" value={notes} onChangeText={setNotes} placeholder="Ex.: encaixe em cima da hora" multiline />
      </View>
    </Page>
  );
}
