import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { plural } from '@/domain/clients';
import { couponLabel, couponResult, couponState, type CouponState } from '@/domain/coupons';
import { formatDateBR, today } from '@/domain/dates';
import { useMimo } from '@/store/useMimo';
import { Button, Empty, IconBox, List, Page, Row, Section, Segmented } from '@/ui/kit';
import { Text } from '@/ui/Text';
import { T } from '@/ui/theme';

const TAG: Record<Exclude<CouponState, 'ativo'>, string> = { pausado: 'pausado', vencido: 'vencido', esgotado: 'chegou no limite' };

export default function Cupons() {
  const { coupons, couponUses, appointments } = useMimo();
  const [tab, setTab] = useState<'valendo' | 'outros'>('valendo');
  const day = today();
  const rows = coupons.map((c) => ({ c, state: couponState(c, couponUses, appointments, day), r: couponResult(c.id, couponUses, appointments) })).reverse();
  const list = rows.filter((x) => (x.state === 'ativo') === (tab === 'valendo'));

  return (
    <Page headAction footer={<Button icon="plus" label="Criar cupom" onPress={() => router.push('/cupons/novo')} />}>
      {coupons.length === 0 ? (
        <Empty icon="tag" text="Crie um código, como VOLTA10. A cliente escreve no seu link e o desconto já entra no valor do horário." />
      ) : (
        <Section>
          <Segmented
            value={tab}
            onChange={setTab}
            options={[
              { value: 'valendo', label: 'Valendo' },
              { value: 'outros', label: 'Pausados e vencidos' },
            ]}
          />
          {list.length ? (
            <List>
              {list.map(({ c, state, r }, i) => (
                <Row
                  key={c.id}
                  first={i === 0}
                  left={<IconBox name="tag" />}
                  title={c.code}
                  sub={[couponLabel(c), state !== 'ativo' ? TAG[state] : c.expiresAt ? `até ${formatDateBR(c.expiresAt)}` : ''].filter(Boolean).join(', ')}
                  value={plural(r.uses, 'uso', 'usos')}
                  onPress={() => router.push(`/cupons/${c.id}`)}
                />
              ))}
            </List>
          ) : (
            <Text style={T.sub}>Nenhum cupom aqui.</Text>
          )}
          <View>
            <Text style={T.sub}>Horário desmarcado ou falta não conta como uso.</Text>
          </View>
        </Section>
      )}
    </Page>
  );
}
