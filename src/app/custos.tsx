import { useState } from 'react';
import { Text, View } from 'react-native';

import { fixedCostsTotal } from '@/domain/finance';
import { brl, parseBRL } from '@/domain/money';
import { uid, useMimo } from '@/store/useMimo';
import { Button, Card, Field, IconBox, List, Page, Row, SumLine } from '@/ui/kit';
import { T } from '@/ui/theme';

export default function Custos() {
  const { fixedCosts, saveFixedCost, removeFixedCost } = useMimo();
  const [name, setName] = useState('');
  const [value, setValue] = useState('');
  const [due, setDue] = useState('10');
  const cents = parseBRL(value);
  const day = parseInt(due, 10);
  const ok = name.trim().length > 1 && cents != null && cents > 0 && day >= 1 && day <= 31;

  const add = () => {
    if (!ok || cents == null) return;
    saveFixedCost({ id: uid('fc'), name: name.trim(), amountCents: cents, dueDay: day, remind: true });
    setName('');
    setValue('');
  };

  return (
    <Page>
      <View style={{ gap: 20 }}>
        <Text style={T.sub}>Contas que vencem todo mês (aluguel, internet, DAS do MEI...). Elas aparecem em Financeiro para você marcar como pagas.</Text>
        <List>
          {fixedCosts.map((c, i) => (
            <Row
              key={c.id}
              first={i === 0}
              left={<IconBox name="clock" />}
              title={c.name}
              sub={`vence dia ${c.dueDay} · toque para remover`}
              value={brl(c.amountCents)}
              onPress={() => removeFixedCost(c.id)}
              chevron={false}
            />
          ))}
        </List>
        <SumLine bold label="Total por mês" value={brl(fixedCostsTotal(fixedCosts))} />
        <Card style={{ gap: 14 }}>
          <Text style={T.title}>Novo custo fixo</Text>
          <Field label="Nome" value={name} onChangeText={setName} placeholder="Ex.: Aluguel da sala" />
          <Field label="Valor" value={value} onChangeText={setValue} placeholder="0,00" keyboardType="decimal-pad" />
          <Field label="Dia do vencimento" value={due} onChangeText={setDue} keyboardType="number-pad" />
          <Button label="Adicionar" onPress={add} disabled={!ok} />
        </Card>
      </View>
    </Page>
  );
}
