import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { suggestedDeposit, sumServices } from '@/domain/booking';
import { plural } from '@/domain/clients';
import { dayMonth, hhmm, inMinutes, nowMin, today } from '@/domain/dates';
import { brl, parseBRL } from '@/domain/money';
import { freeSlots } from '@/domain/slots';
import type { Place } from '@/domain/types';
import { useMimo } from '@/store/useMimo';
import { Button, Card, Field, Page, Pill, Section, Segmented, SumLine, st } from '@/ui/kit';
import { ClientPicker, NextDays, ServicePicker, SlotPills } from '@/ui/pickers';
import { toast } from '@/ui/Toast';
import { Text } from '@/ui/Text';
import { T } from '@/ui/theme';

const TRAVEL = [15, 30, 45, 60];
const FEES = [0, 1000, 2000, 3000];

export default function NovoHorario() {
  const params = useLocalSearchParams<{ date?: string; clientId?: string }>();
  const { clients, services, appointments, blocks, settings, book } = useMimo();

  const [clientId, setClientId] = useState(params.clientId ?? '');
  const [serviceIds, setServiceIds] = useState<string[]>([]);
  const [place, setPlace] = useState<Place>(() => (useMimo.getState().settings.worksAt === 'domicilio' ? 'domicilio' : 'salao'));
  const [travelMin, setTravelMin] = useState(30);
  const [feeCents, setFeeCents] = useState(0);
  const [feeOther, setFeeOther] = useState('');
  const [address, setAddress] = useState('');
  const [date, setDate] = useState(params.date ?? today());
  const [startMin, setStartMin] = useState<number | null>(null);
  const [withDeposit, setWithDeposit] = useState(false);
  const [notes, setNotes] = useState('');

  const chosen = services.filter((s) => serviceIds.includes(s.id));
  const { priceCents, durationMin } = sumServices(chosen);
  const fee = place === 'domicilio' ? (feeOther ? parseBRL(feeOther) ?? 0 : feeCents) : 0;
  const total = priceCents + fee;
  const deposit = withDeposit ? suggestedDeposit(total, settings) : 0;

  const slots = useMemo(
    () =>
      durationMin > 0
        ? freeSlots({
            date,
            durationMin,
            place,
            travelMin,
            settings,
            appointments,
            blocks,
            notBeforeMin: date === today() ? nowMin() : undefined,
          })
        : [],
    [date, durationMin, place, travelMin, settings, appointments, blocks],
  );

  const client = clients.find((c) => c.id === clientId);
  const ready = !!client && chosen.length > 0 && startMin != null && slots.includes(startMin);

  const toggle = (id: string) => {
    setServiceIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));
    setStartMin(null);
  };

  const save = () => {
    if (!ready || startMin == null) return;
    const a = book({
      clientId,
      serviceIds,
      date,
      startMin,
      durationMin,
      place,
      address: place === 'domicilio' ? address : undefined,
      travelMin: place === 'domicilio' ? travelMin : 0,
      servicesCents: priceCents,
      travelFeeCents: fee,
      discountCents: 0,
      depositCents: deposit,
      depositStatus: deposit > 0 ? 'aguardando' : 'sem_sinal',
      notes: notes || undefined,
    });
    router.replace(`/atendimento/${a.id}`);
    toast('Horário marcado');
  };

  return (
    <Page draft
      footer={
        <>
          <SumLine label={chosen.length ? `${plural(chosen.length, 'serviço', 'serviços')} · ${inMinutes(durationMin)}` : 'Nenhum serviço'} value={brl(total)} bold />
          {deposit > 0 ? <Text style={T.sub}>Sinal de {settings.depositPercent}%: {brl(deposit)}, descontado no final</Text> : null}
          <Button label={ready ? `Marcar ${dayMonth(date)} às ${hhmm(startMin!)}` : 'Escolha cliente, serviço e horário'} onPress={save} disabled={!ready} />
        </>
      }
    >
      <View style={{ gap: 28 }}>
        <ClientPicker clientId={clientId} onChange={setClientId} />
        <ServicePicker serviceIds={serviceIds} onToggle={toggle} />

        <Section title="Onde">
          <Segmented<Place>
            value={place}
            onChange={(p) => {
              setPlace(p);
              setStartMin(null);
            }}
            options={[
              { value: 'salao', label: 'No espaço' },
              { value: 'domicilio', label: 'Domicílio' },
            ]}
          />
          {place === 'domicilio' ? (
            <Card style={{ gap: 14 }}>
              <Field label="Endereço" value={address} onChangeText={setAddress} placeholder="Rua, número, bairro" />
              <Text style={T.label}>Tempo de ida (a volta conta igual)</Text>
              <View style={st.wrap}>
                {TRAVEL.map((m) => (
                  <Pill key={m} label={`${m} min`} selected={travelMin === m} onPress={() => { setTravelMin(m); setStartMin(null); }} />
                ))}
              </View>
              <Text style={T.label}>Taxa de deslocamento</Text>
              <View style={st.wrap}>
                {FEES.map((f) => (
                  <Pill key={f} label={f ? brl(f) : 'Sem taxa'} selected={!feeOther && feeCents === f} onPress={() => { setFeeCents(f); setFeeOther(''); }} />
                ))}
              </View>
              <Field label="Outro valor" value={feeOther} onChangeText={setFeeOther} placeholder="R$ 0,00" keyboardType="decimal-pad" />
            </Card>
          ) : null}
        </Section>

        <Section title="Dia">
          <NextDays date={date} onChange={(d) => { setDate(d); setStartMin(null); }} />
        </Section>

        <Section title="Horário">
          {durationMin === 0 ? (
            <Text style={T.sub}>Escolha os serviços para ver os horários que cabem.</Text>
          ) : (
            <SlotPills slots={slots} value={startMin} onChange={setStartMin} durationMin={durationMin} />
          )}
        </Section>

        <Section title="Sinal">
          <Segmented<'nao' | 'sim'>
            value={withDeposit ? 'sim' : 'nao'}
            onChange={(v) => setWithDeposit(v === 'sim')}
            options={[
              { value: 'nao', label: 'Sem sinal' },
              { value: 'sim', label: `Pedir ${settings.depositPercent}%` },
            ]}
          />
          <Text style={T.sub}>
            Desmarcando com {settings.refundNoticeHours}h de antecedência, o sinal é devolvido.
          </Text>
        </Section>

        <Field label="Observações" value={notes} onChangeText={setNotes} placeholder="Ex.: noiva, evento às 16h" multiline />
      </View>
    </Page>
  );
}
