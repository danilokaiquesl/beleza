import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { plural } from '@/domain/clients';
import { formatDateBR, today } from '@/domain/dates';
import { brl } from '@/domain/money';
import { voucherBalance, voucherState, vouchersToServe, voucherTitle, type VoucherState } from '@/domain/vouchers';
import { useMimo } from '@/store/useMimo';
import { Button, Empty, Hero, IconBox, List, Page, Row, Section, Segmented } from '@/ui/kit';
import { Text } from '@/ui/Text';
import { C, F, T } from '@/ui/theme';

const TAG: Record<VoucherState, string> = { ativo: 'a usar', usado: 'usado', vencido: 'vencido', cancelado: 'cancelado' };

export default function Vales() {
  const { vouchers, voucherUses } = useMimo();
  const [tab, setTab] = useState<'abertos' | 'outros'>('abertos');
  const day = today();
  const rows = vouchers
    .map((v) => ({ v, state: voucherState(v, voucherUses, day), left: voucherBalance(v, voucherUses) }))
    .sort((a, b) => b.v.soldAt.localeCompare(a.v.soldAt));
  const open = rows.filter((r) => r.state === 'ativo');
  const list = tab === 'abertos' ? open : rows.filter((r) => r.state !== 'ativo');

  return (
    <Page headAction footer={<Button icon="gift" label="Vender um Vale-mimo" onPress={() => router.push('/vales/novo')} />}>
      <View style={{ gap: 24 }}>
        <Hero style={{ gap: 4 }}>
          <Text style={{ fontSize: 14, color: C.onWine2 }}>Vendido e a atender</Text>
          <Text style={{ fontFamily: F.title, fontSize: 32, lineHeight: 38, letterSpacing: -0.8, color: C.onWine }}>{brl(vouchersToServe(vouchers, voucherUses, day))}</Text>
          <Text style={{ fontSize: 14, color: C.onWine2 }}>
            {open.length ? `${plural(open.length, 'vale esperando', 'vales esperando')} para ser usado${open.length > 1 ? 's' : ''}` : 'Nenhum vale em aberto'}
          </Text>
        </Hero>

        {vouchers.length === 0 ? (
          <>
            <Empty icon="gift" text="Alguém compra, você manda o cartão bonito no WhatsApp e quem ganhou escolhe o horário no seu link." />
            <Button kind="secondary" icon="spark" label="Fazer um story para divulgar" onPress={() => router.push('/criar/vale')} />
          </>
        ) : (
          <Section>
            <Segmented
              value={tab}
              onChange={setTab}
              options={[
                { value: 'abertos', label: 'A usar' },
                { value: 'outros', label: 'Usados e vencidos' },
              ]}
            />
            {list.length ? (
              <List>
                {list.map(({ v, state, left }, i) => (
                  <Row
                    key={v.id}
                    first={i === 0}
                    left={<IconBox name="gift" />}
                    title={`Para ${v.toName || 'quem recebeu'}`}
                    sub={`${v.kind === 'valor' ? 'Valor' : voucherTitle(v)}, ${v.code}, ${state === 'ativo' ? `até ${formatDateBR(v.expiresAt)}` : TAG[state].toLowerCase()}`}
                    value={brl(state === 'ativo' ? left : v.amountCents)}
                    onPress={() => router.push(`/vales/${v.id}`)}
                  />
                ))}
              </List>
            ) : (
              <Text style={T.sub}>Nenhum vale aqui.</Text>
            )}
            <Button kind="ghost" icon="spark" label="Story para divulgar" onPress={() => router.push('/criar/vale')} />
          </Section>
        )}
      </View>
    </Page>
  );
}
