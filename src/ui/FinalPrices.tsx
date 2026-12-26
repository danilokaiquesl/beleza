import { useState } from 'react';
import { Linking } from 'react-native';

import { totalCents } from '@/domain/booking';
import { whatsappLink } from '@/domain/clients';
import { finalPriceMessage } from '@/domain/messages';
import { brl, parseBRL } from '@/domain/money';
import { dueNow } from '@/domain/outcome';
import { withFinals, type Finals } from '@/domain/prices';
import type { Appointment, AppointmentPrice } from '@/domain/types';
import { useMimo } from '@/store/useMimo';

import { Button, Card, Field, Sheet, SumLine } from './kit';
import { moneyText } from './pickers';
import { toast } from './Toast';

// Valor final dos serviços "a partir de". O campo já vem com o mínimo; com
// `blank`, começa vazio e pode ficar para combinar depois.

export interface FinalFields {
  prices: AppointmentPrice[];
  blank?: boolean;
  text: (p: AppointmentPrice) => string;
  change: (serviceId: string, text: string) => void;
  /** null = algum valor não dá para ler */
  finals: Finals | null;
}

const read = (text: string) => {
  const cents = parseBRL(text);
  return cents != null && cents >= 0 ? cents : null;
};

export function useFinalFields(prices: AppointmentPrice[], blank?: boolean): FinalFields {
  const [texts, setTexts] = useState<Record<string, string>>({});
  const text = (p: AppointmentPrice) => texts[p.serviceId] ?? (blank ? '' : moneyText(p.finalCents ?? p.minCents));
  const filled = prices.filter((p) => !blank || text(p).trim());
  const cents = filled.map((p) => [p.serviceId, read(text(p))] as const);
  return {
    prices,
    blank,
    text,
    change: (id, t) => setTexts((x) => ({ ...x, [id]: t })),
    finals: cents.some(([, v]) => v == null) ? null : (Object.fromEntries(cents) as Finals),
  };
}

export function FinalPriceFields({ fields: f }: { fields: FinalFields }) {
  const services = useMimo((s) => s.services);
  return f.prices.map((p) => {
    const text = f.text(p);
    const cents = read(text);
    const min = brl(p.minCents);
    return (
      <Field
        key={p.serviceId}
        label={`Valor final de ${services.find((s) => s.id === p.serviceId)?.name ?? 'Serviço'}`}
        value={text}
        onChangeText={(t) => f.change(p.serviceId, t)}
        placeholder={f.blank ? 'A combinar' : '0,00'}
        keyboardType="decimal-pad"
        selectTextOnFocus
        error={cents == null && (text.trim() || !f.blank) ? 'Use só números, como 45,00.' : undefined}
        hint={
          cents != null && cents < p.minCents
            ? `O mínimo é ${min}. A diferença fica como desconto.`
            : f.blank
              ? `O mínimo é ${min}. Se ainda não sabe, deixe vazio e combine depois.`
              : `O mínimo é ${min}. Mude se ficou outro valor.`
        }
      />
    );
  });
}

/** O atendimento e o que falta receber, com os valores que estão nos campos. */
export function useWithFinals(a: Appointment, finals: Finals | null): { appt: Appointment; due: number } {
  const { transactions, voucherUses, coupons, couponUses } = useMimo();
  const use = couponUses.find((u) => u.appointmentId === a.id);
  const { appt } = withFinals(a, finals ?? {}, use, coupons.find((c) => c.id === use?.couponId));
  return { appt, due: dueNow(appt, transactions, voucherUses) };
}

/** Combinar (ou mudar) o valor antes do fechamento, com a mensagem pronta para a cliente. */
export function FinalPriceSheet({ appt, visible, onClose }: { appt: Appointment; visible: boolean; onClose: () => void }) {
  return (
    <Sheet visible={visible} onClose={onClose} title="Combinar valor final" sub="Vale só para este horário. O preço da sua tabela não muda.">
      <FinalPriceForm a={appt} onClose={onClose} />
    </Sheet>
  );
}

function FinalPriceForm({ a, onClose }: { a: Appointment; onClose: () => void }) {
  const { clients, setFinals } = useMimo();
  const fields = useFinalFields(a.prices ?? []);
  const { appt, due } = useWithFinals(a, fields.finals);
  const client = clients.find((c) => c.id === a.clientId);

  const save = (tell: boolean) => {
    if (!fields.finals) return;
    setFinals(a.id, fields.finals);
    onClose();
    if (tell && client) Linking.openURL(whatsappLink(client.phone, finalPriceMessage(appt, client, due)));
    else toast('Valor final salvo');
  };
  return (
    <>
      <FinalPriceFields fields={fields} />
      <Card style={{ gap: 6 }}>
        <SumLine label="Total" value={brl(totalCents(appt))} />
        {a.depositStatus === 'pago' ? <SumLine label="Sinal já pago" value={`−${brl(a.depositCents)}`} /> : null}
        <SumLine bold label="Falta receber" value={brl(due)} />
      </Card>
      {client ? <Button icon="wa" label={`Salvar e avisar ${client.name.split(' ')[0]}`} onPress={() => save(true)} disabled={!fields.finals} /> : null}
      <Button kind="secondary" label="Só salvar" onPress={() => save(false)} disabled={!fields.finals} />
    </>
  );
}
