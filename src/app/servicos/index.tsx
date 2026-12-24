import { router } from 'expo-router';
import { View } from 'react-native';

import { costPerUse } from '@/domain/finance';
import { brl } from '@/domain/money';
import { useMimo } from '@/store/useMimo';
import { Button, IconBox, List, Page, Row } from '@/ui/kit';
import { Text } from '@/ui/Text';
import { T } from '@/ui/theme';

export default function Servicos() {
  const { services, stock } = useMimo();
  const active = services.filter((s) => s.active);
  const material = (sid: string) => {
    const s = services.find((x) => x.id === sid);
    return (s?.materials ?? []).reduce((sum, m) => {
      const it = stock.find((x) => x.id === m.itemId);
      return sum + (it ? costPerUse(it, m.qtyPerUse) : 0);
    }, 0);
  };

  return (
    <Page headAction footer={<Button icon="plus" label="Novo serviço" onPress={() => router.push('/servicos/novo')} />}>
      <View style={{ gap: 12 }}>
        <Text style={T.sub}>Preço, tempo e material de cada serviço. O tempo é usado para achar horários livres.</Text>
        <List>
          {active.map((s, i) => {
            const mat = material(s.id);
            return (
              <Row
                key={s.id}
                first={i === 0}
                left={<IconBox name="tag" />}
                title={s.name}
                sub={`${s.durationMin} min${mat ? ` · material ${brl(mat)}` : ''}`}
                value={brl(s.priceCents)}
                onPress={() => router.push(`/servicos/${s.id}`)}
              />
            );
          })}
        </List>
      </View>
    </Page>
  );
}
