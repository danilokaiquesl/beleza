import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Linking, View } from 'react-native';

import { whatsappShare } from '@/domain/clients';
import { dayMonth, formatDateBR, parseDateBR, today } from '@/domain/dates';
import { brl } from '@/domain/money';
import { voucherBalance, voucherState, voucherTitle } from '@/domain/vouchers';
import { giftUrl } from '@/lib/booking';
import { useMimo } from '@/store/useMimo';
import { syncNow, useAccount } from '@/sync/engine';
import { confirmAction } from '@/ui/confirm';
import { Button, Card, Empty, Field, List, Page, Row, Section, Status, SumLine } from '@/ui/kit';
import { Text } from '@/ui/Text';
import { toast } from '@/ui/Toast';
import { VoucherCard } from '@/ui/VoucherCard';
import { T } from '@/ui/theme';

const LABEL = {
  ativo: { label: 'A usar', tone: 'ok' },
  usado: { label: 'Usado', tone: 'neutral' },
  vencido: { label: 'Vencido', tone: 'warn' },
  cancelado: { label: 'Cancelado', tone: 'bad' },
} as const;

export default function Vale() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { vouchers, voucherUses, appointments, clients, settings, updateVoucher, cancelVoucher } = useMimo();
  const online = useAccount((a) => a.extras && !!a.session);
  const v = vouchers.find((x) => x.id === id);
  const [expires, setExpires] = useState(v ? formatDateBR(v.expiresAt) : '');
  if (!v) return <Page><Empty icon="gift" text="Vale não encontrado." /></Page>;

  const state = voucherState(v, voucherUses, today());
  const left = voucherBalance(v, voucherUses);
  const uses = voucherUses.filter((u) => u.voucherId === v.id).sort((a, b) => a.date.localeCompare(b.date));
  const newDate = parseDateBR(expires, new Date().getFullYear());

  const send = () => {
    // manda para a nuvem antes, para a página já existir quando a pessoa abrir
    if (online) syncNow();
    const first = v.toName.split(' ')[0];
    const from = v.fromName ? `${v.fromName} te deu um mimo` : 'você ganhou um mimo';
    const text = online
      ? `${first}, ${from}! Abra o seu presente aqui: ${giftUrl(v.id)}`
      : `${first}, ${from}: ${voucherTitle(v)} (${brl(v.amountCents)}) no ${settings.businessName}. Seu código é ${v.code} e vale até ${formatDateBR(v.expiresAt)}.`;
    Linking.openURL(whatsappShare(text));
  };

  return (
    <Page headAction footer={state === 'ativo' ? <Button icon="wa" label="Enviar pelo WhatsApp" onPress={send} /> : undefined}>
      <View style={{ gap: 24 }}>
        <VoucherCard
          color={v.color}
          business={settings.businessName}
          title={v.kind === 'servico' ? voucherTitle(v) : 'Para gastar como quiser'}
          cents={v.amountCents}
          toName={v.toName}
          fromName={v.fromName}
          message={v.message}
          code={v.code}
          expiresAt={v.expiresAt}
        />

        <Card style={{ gap: 8 }}>
          <Status label={LABEL[state].label} tone={LABEL[state].tone} />
          <SumLine label="Vendido" value={`${brl(v.amountCents)} em ${dayMonth(v.soldAt)}`} />
          <SumLine label="Saldo" value={brl(left)} bold />
          {state === 'ativo' ? (
            <Text style={T.sub}>Para usar, abra o atendimento da pessoa e toque em “Ela vai usar um vale”. O código é {v.code}.</Text>
          ) : null}
        </Card>

        {uses.length ? (
          <Section title="Onde foi usado">
            <List>
              {uses.map((u, i) => {
                const a = appointments.find((x) => x.id === u.appointmentId);
                return (
                  <Row
                    key={u.id}
                    first={i === 0}
                    title={clients.find((c) => c.id === a?.clientId)?.name ?? 'Atendimento'}
                    sub={dayMonth(a?.date ?? u.date)}
                    value={brl(u.amountCents)}
                    onPress={a ? () => router.push(`/atendimento/${a.id}`) : undefined}
                  />
                );
              })}
            </List>
          </Section>
        ) : null}

        {state === 'ativo' || state === 'vencido' ? (
          <Section title="Mudar a validade">
            <Field label="Vale até" value={expires} onChangeText={setExpires} keyboardType="numbers-and-punctuation" />
            <Button
              kind="secondary"
              label="Salvar validade"
              disabled={!newDate || newDate === v.expiresAt}
              onPress={() => {
                if (!newDate) return;
                updateVoucher(v.id, { expiresAt: newDate });
                toast('Validade mudada');
              }}
            />
            <Button
              kind="danger"
              label={`Cancelar e devolver ${brl(left)}`}
              onPress={() =>
                confirmAction('Cancelar este vale?', `O código ${v.code} deixa de valer e a devolução de ${brl(left)} sai do Financeiro.`, 'Cancelar o vale', () =>
                  cancelVoucher(v.id, true),
                )
              }
            />
          </Section>
        ) : null}
      </View>
    </Page>
  );
}
