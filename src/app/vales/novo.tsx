import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { formatDateBR, parseDateBR, today } from '@/domain/dates';
import { brl, parseBRL } from '@/domain/money';
import { fromBrl } from '@/domain/prices';
import type { PayMethod, Voucher } from '@/domain/types';
import { DEFAULT_VOUCHER_MONTHS, plusMonths } from '@/domain/vouchers';
import { useMimo } from '@/store/useMimo';
import { Button, Field, Page, Pill, Section, Segmented, st } from '@/ui/kit';
import { MethodPills } from '@/ui/pickers';
import { Text } from '@/ui/Text';
import { toast } from '@/ui/Toast';
import { VOUCHER_COLORS, VoucherCard } from '@/ui/VoucherCard';
import { T } from '@/ui/theme';

const VALUES = [5000, 10000, 15000, 20000];
const MONTHS = [3, 6, 12];
const COLORS = Object.keys(VOUCHER_COLORS) as Voucher['color'][];

export default function NovoVale() {
  const { services, settings, sellVoucher } = useMimo();
  const active = services.filter((s) => s.active);
  const [kind, setKind] = useState<Voucher['kind']>(active.length ? 'servico' : 'valor');
  const [serviceId, setServiceId] = useState(active[0]?.id ?? '');
  const [value, setValue] = useState(10000);
  const [other, setOther] = useState('');
  const [toName, setToName] = useState('');
  const [fromName, setFromName] = useState('');
  const [message, setMessage] = useState('');
  const [color, setColor] = useState<Voucher['color']>('vinho');
  const [method, setMethod] = useState<PayMethod>('pix');
  const [expires, setExpires] = useState(formatDateBR(plusMonths(today(), settings.voucherMonths ?? DEFAULT_VOUCHER_MONTHS)));

  const service = active.find((s) => s.id === serviceId);
  const cents = kind === 'servico' ? (service?.priceCents ?? 0) : other ? (parseBRL(other) ?? 0) : value;
  const expiresAt = parseDateBR(expires, new Date().getFullYear());
  const dateOk = !!expiresAt && expiresAt > today();
  const ok = cents > 0 && toName.trim().length > 1 && dateOk;

  const sell = () => {
    if (!ok || !expiresAt) return;
    const v = sellVoucher({
      kind,
      serviceId: kind === 'servico' ? service?.id : undefined,
      serviceName: kind === 'servico' ? service?.name : undefined,
      amountCents: cents,
      toName: toName.trim(),
      fromName: fromName.trim(),
      message: message.trim() || undefined,
      color,
      expiresAt,
      method,
    });
    router.replace(`/vales/${v.id}`);
    toast(`${brl(cents)} no Financeiro`);
  };

  return (
    <Page draft
      footer={
        <Button
          label={ok ? `Vender por ${brl(cents)}` : !cents ? 'Escolha o presente' : !dateOk ? 'Confira a validade' : 'Escreva para quem é'}
          onPress={sell}
          disabled={!ok}
        />
      }
    >
      <View style={{ gap: 24 }}>
        <VoucherCard
          color={color}
          business={settings.businessName}
          title={kind === 'servico' ? (service?.name ?? 'Serviço') : 'Para gastar como quiser'}
          cents={cents}
          toName={toName}
          fromName={fromName}
          message={message}
          expiresAt={dateOk ? expiresAt : undefined}
        />

        <Section title="O presente">
          <Segmented<Voucher['kind']>
            value={kind}
            onChange={setKind}
            options={[
              { value: 'servico', label: 'Um serviço' },
              { value: 'valor', label: 'Um valor' },
            ]}
          />
          {kind === 'servico' ? (
            active.length ? (
              <View style={st.wrap}>
                {active.map((s) => (
                  <Pill key={s.id} label={`${s.name} · ${fromBrl(s.priceCents, s.priceFrom)}`} selected={s.id === serviceId} onPress={() => setServiceId(s.id)} />
                ))}
              </View>
            ) : (
              <Text style={T.sub}>Cadastre um serviço ou venda um vale de valor livre.</Text>
            )
          ) : (
            <>
              <View style={st.wrap}>
                {VALUES.map((v) => (
                  <Pill key={v} label={brl(v)} selected={!other && value === v} onPress={() => { setValue(v); setOther(''); }} />
                ))}
              </View>
              <Field label="Outro valor" value={other} onChangeText={setOther} placeholder="R$ 0,00" keyboardType="decimal-pad" />
            </>
          )}
        </Section>

        <Section title="O cartão">
          <Field label="Para" value={toName} onChangeText={setToName} placeholder="Quem vai ganhar" maxLength={60} />
          <Field label="De" value={fromName} onChangeText={setFromName} placeholder="Quem está dando" maxLength={60} />
          <Field label="Recado (opcional)" value={message} onChangeText={setMessage} placeholder="Ex.: você merece um dia só seu" multiline maxLength={200} />
          <Text style={T.label}>Cor</Text>
          <View style={st.wrap}>
            {COLORS.map((c) => (
              <Pill key={c} label={VOUCHER_COLORS[c].label} selected={color === c} onPress={() => setColor(c)} />
            ))}
          </View>
        </Section>

        <Section title="Validade">
          <View style={st.wrap}>
            {MONTHS.map((m) => {
              const d = formatDateBR(plusMonths(today(), m));
              return <Pill key={m} label={`${m} meses`} selected={expires === d} onPress={() => setExpires(d)} />;
            })}
          </View>
          <Field
            label="Vale até"
            value={expires}
            onChangeText={setExpires}
            keyboardType="numbers-and-punctuation"
            error={dateOk ? undefined : 'Use uma data depois de hoje, como 23/06/2027.'}
            hint="Combine a validade antes de vender. Ela aparece no cartão."
          />
        </Section>

        <Section title="Pagamento">
          <MethodPills value={method} onChange={setMethod} />
          <Text style={T.sub}>O dinheiro entra hoje no Financeiro e fica marcado como vendido e a atender até o vale ser usado.</Text>
        </Section>
      </View>
    </Page>
  );
}
