import { router } from 'expo-router';
import { Text, View } from 'react-native';

import { hhmm } from '@/domain/dates';
import type { Weekday } from '@/domain/types';
import { useMimo } from '@/store/useMimo';
import { Button, Card, Field, IconBox, List, Page, Row, Section } from '@/ui/kit';
import { T } from '@/ui/theme';

const DAYS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];

export default function Ajustes() {
  const { settings, updateSettings, resetDemo } = useMimo();

  return (
    <Page>
      <View style={{ gap: 28 }}>
        <Section title="Meu negócio">
          <Card style={{ gap: 14 }}>
            <Field label="Nome do espaço" value={settings.businessName} onChangeText={(businessName) => updateSettings({ businessName })} />
            <Field label="Seu nome" value={settings.ownerName} onChangeText={(ownerName) => updateSettings({ ownerName })} />
            <Field label="Chave Pix (para o sinal)" value={settings.pixKey ?? ''} onChangeText={(pixKey) => updateSettings({ pixKey })} autoCapitalize="none" />
          </Card>
        </Section>

        <Section title="Cadastros">
          <List>
            <Row first left={<IconBox name="tag" />} title="Serviços" sub="Preço, tempo, material e cuidados pós" onPress={() => router.push('/servicos')} />
            <Row left={<IconBox name="clock" />} title="Custos fixos" sub="Aluguel, internet, DAS..." onPress={() => router.push('/custos')} />
          </List>
        </Section>

        <Section title="Horário de trabalho">
          <List>
            {DAYS.map((d, i) => {
              const h = settings.hours[i as Weekday];
              return (
                <Row
                  key={d}
                  first={i === 0}
                  title={d}
                  sub={h ? `${hhmm(h.openMin)}–${hhmm(h.closeMin)}${h.lunchStartMin != null ? ` · almoço ${hhmm(h.lunchStartMin)}–${hhmm(h.lunchEndMin ?? h.lunchStartMin)}` : ''}` : 'Fechado'}
                />
              );
            })}
          </List>
          <Text style={T.sub}>Editar horários por dia chega na próxima etapa.</Text>
        </Section>

        <Section title="Sinal e cancelamento">
          <Card style={{ gap: 6 }}>
            <Text style={T.body}>Sinal sugerido: {settings.depositPercent}% (descontado no final)</Text>
            <Text style={T.body}>Devolve o sinal se desmarcar com {settings.refundNoticeHours}h</Text>
          </Card>
        </Section>

        <Button kind="ghost" label="Apagar dados de teste deste aparelho" onPress={resetDemo} />
      </View>
    </Page>
  );
}
