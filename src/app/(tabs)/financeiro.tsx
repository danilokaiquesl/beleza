import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Platform, View } from 'react-native';

import { addMonths, dayMonth, monthKey, monthName, today } from '@/domain/dates';
import { fixedCostsTotal, monthSummary, unpaidFixedCosts } from '@/domain/finance';
import { vouchersToServe } from '@/domain/vouchers';
import { brl } from '@/domain/money';
import { useMimo } from '@/store/useMimo';
import { Button, Card, Empty, Hero, IconBox, List, Row, Section, Side, SumLine, TabScreen } from '@/ui/kit';
import { FinanceiroDesk } from '@/ui/desk/Financeiro';
import { useDesktop } from '@/ui/desktop';
import { Text } from '@/ui/Text';
import { C, F, T } from '@/ui/theme';

function confirmRemove(onYes: () => void) {
  if (Platform.OS === 'web') {
    if (globalThis.confirm?.('Apagar este lançamento?')) onYes();
    return;
  }
  Alert.alert('Apagar lançamento?', 'Isso não pode ser desfeito.', [
    { text: 'Cancelar', style: 'cancel' },
    { text: 'Apagar', style: 'destructive', onPress: onYes },
  ]);
}

export default function Financeiro() {
  return useDesktop() ? <FinanceiroDesk /> : <FinanceiroMobile />;
}

function FinanceiroMobile() {
  const { transactions, fixedCosts, vouchers, voucherUses, removeTransaction } = useMimo();
  const [month, setMonth] = useState(monthKey(today()));
  const toServe = vouchersToServe(vouchers, voucherUses, today());
  const sum = monthSummary(transactions, month);
  const list = transactions.filter((t) => monthKey(t.date) === month).sort((a, b) => b.date.localeCompare(a.date));
  const unpaid = month === monthKey(today()) ? unpaidFixedCosts(fixedCosts, transactions, month) : [];

  return (
    <TabScreen
      title="Financeiro"
      subtitle={monthName(month)}
      action={<Button small kind="secondary" icon="plus" label="Lançar" onPress={() => router.push('/lancamento')} />}
    >
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Button small kind="ghost" label="Mês anterior" onPress={() => setMonth(addMonths(month, -1))} />
        <Button small kind="ghost" label="Próximo mês" onPress={() => setMonth(addMonths(month, 1))} />
      </View>

      <Hero style={{ gap: 14 }}>
        <View>
          <Text style={{ fontSize: 14, fontWeight: '600', color: C.onWine2 }}>{sum.profitCents < 0 ? 'Prejuízo do mês' : 'Lucro do mês'}</Text>
          <Text style={{ fontFamily: F.title, fontSize: 36, lineHeight: 42, letterSpacing: -1, color: C.onWine }}>{brl(sum.profitCents)}</Text>
        </View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
          <Text style={{ fontSize: 14.5, fontWeight: '600', color: C.onWine }}>Entrou {brl(sum.inCents)}</Text>
          <Text style={{ fontSize: 14.5, fontWeight: '600', color: C.onWine }}>Saiu {brl(sum.outCents)}</Text>
        </View>
      </Hero>

      <Side>
      <List>
        <Row first left={<IconBox name="chart" />} title="Relatório do mês" sub="Quem voltou, quem faltou e quem marcou sozinha" onPress={() => router.push('/relatorio')} />
        <Row
          left={<IconBox name="gift" />}
          title="Vale-mimo"
          sub={toServe > 0 ? 'Vendidos e ainda por atender' : 'Venda um presente e receba agora'}
          value={toServe > 0 ? brl(toServe) : undefined}
          onPress={() => router.push('/vales')}
        />
      </List>
      </Side>

      {unpaid.length > 0 ? (
        <Side>
        <Section title="Contas do mês" link="Custos fixos" onLink={() => router.push('/custos')}>
          <List>
            {unpaid.map((c, i) => (
              <Row
                key={c.id}
                first={i === 0}
                left={<IconBox name="clock" />}
                title={c.name}
                sub={`vence dia ${c.dueDay} · toque para confirmar o valor pago`}
                value={brl(c.amountCents)}
                onPress={() =>
                  router.push({
                    pathname: '/lancamento',
                    params: {
                      kind: 'saida',
                      category: 'custo fixo',
                      description: c.name,
                      value: (c.amountCents / 100).toFixed(2).replace('.', ','),
                    },
                  })
                }
              />
            ))}
          </List>
        </Section>
        </Side>
      ) : null}

      <Side>
      <Section title="Fechamento">
        <Card style={{ gap: 8 }}>
          {sum.byCategory.length === 0 ? <Text style={T.sub}>Sem lançamentos neste mês.</Text> : null}
          {sum.byCategory.map((c) => (
            <SumLine key={c.kind + c.category} label={`${c.kind === 'entrada' ? '+' : '−'} ${c.category}`} value={brl(c.cents)} />
          ))}
          <SumLine bold label="Lucro" value={brl(sum.profitCents)} />
          <Text style={T.sub}>Custos fixos cadastrados: {brl(fixedCostsTotal(fixedCosts))}/mês</Text>
        </Card>
      </Section>
      </Side>

      <Section title="Lançamentos">
        {list.length === 0 ? (
          <Empty icon="wallet" text="Os atendimentos concluídos e sinais recebidos entram aqui sozinhos." />
        ) : (
          <List>
            {list.map((t, i) => (
              <Row
                key={t.id}
                first={i === 0}
                left={<IconBox name={t.kind === 'entrada' ? 'trend' : 'tag'} />}
                title={t.description || t.category}
                sub={`${dayMonth(t.date)} · ${t.category}${t.method ? ` · ${t.method}` : ''}`}
                value={`${t.kind === 'entrada' ? '+' : '−'}${brl(t.amountCents)}`}
                onPress={() => confirmRemove(() => removeTransaction(t.id))}
                chevron={false}
              />
            ))}
          </List>
        )}
      </Section>
    </TabScreen>
  );
}
