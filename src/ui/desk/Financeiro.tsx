import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { plural } from '@/domain/clients';
import { addMonths, dayMonth, monthKey, monthName, today } from '@/domain/dates';
import { fixedCostsTotal, monthSummary, unpaidFixedCosts } from '@/domain/finance';
import { brl } from '@/domain/money';
import type { FixedCost } from '@/domain/types';
import { vouchersToServe } from '@/domain/vouchers';
import { useMimo } from '@/store/useMimo';
import { METHODS } from '@/ui/appt';
import { confirmAction } from '@/ui/confirm';
import { Icon } from '@/ui/Icon';
import { Button, Columns, IconBox, Segmented, Side, SumLine, TabScreen } from '@/ui/kit';
import { Text } from '@/ui/Text';
import { C, F, HAIR, T } from '@/ui/theme';

import { MonthsChart } from './MonthsChart';
import { IconButton, p, Panel, PanelLink, Stepper } from './parts';

const cap = (t: string) => t.replace(/^./, (l) => l.toUpperCase());

type Kind = 'tudo' | 'entrada' | 'saida';

/** Financeiro, no computador: o mês, os últimos seis e a lista completa. */
export function FinanceiroDesk() {
  const { transactions, fixedCosts, vouchers, voucherUses, removeTransaction } = useMimo();
  const now = monthKey(today());
  const [month, setMonth] = useState(now);
  const [kind, setKind] = useState<Kind>('tudo');
  const toServe = vouchersToServe(vouchers, voucherUses, today());
  const sum = monthSummary(transactions, month);
  const before = monthSummary(transactions, addMonths(month, -1));
  const months = Array.from({ length: 6 }, (_, i) => addMonths(month > now ? month : now, i - 5));
  const shown = months.includes(month) ? months : Array.from({ length: 6 }, (_, i) => addMonths(month, i - 5));
  const list = transactions
    .filter((t) => monthKey(t.date) === month && (kind === 'tudo' || t.kind === kind))
    .sort((a, b) => b.date.localeCompare(a.date));
  const unpaid = month === now ? unpaidFixedCosts(fixedCosts, transactions, month) : [];
  const last = monthName(addMonths(month, -1)).split(' ')[0];
  const pay = (c: FixedCost) =>
    router.push({ pathname: '/lancamento', params: { kind: 'saida', category: 'custo fixo', description: c.name, value: (c.amountCents / 100).toFixed(2).replace('.', ',') } });

  return (
    <TabScreen
      title="Financeiro"
      subtitle={cap(monthName(month))}
      action={
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Stepper label="Este mês" prev="Mês anterior" next="Próximo mês" onPrev={() => setMonth(addMonths(month, -1))} onNext={() => setMonth(addMonths(month, 1))} onLabel={() => setMonth(now)} />
          <Button small kind="secondary" icon="chart" label="Relatório do mês" onPress={() => router.push('/relatorio')} />
          <Button small kind="secondary" icon="plus" label="Lançar" onPress={() => router.push('/lancamento')} />
        </View>
      }
    >
      <View style={[p.panel, { flexDirection: 'row' }]}>
        <View style={st.lead}>
          <View>
            <Text style={{ fontSize: 13.5, fontWeight: '600', color: C.onWine2 }}>{sum.profitCents < 0 ? 'Prejuízo do mês' : 'Lucro do mês'}</Text>
            <Text style={st.profit}>{brl(Math.abs(sum.profitCents))}</Text>
            <Text style={{ fontSize: 13, color: C.onWine2 }}>Em {last}: {brl(before.profitCents)}</Text>
          </View>
          <View style={{ gap: 8 }}>
            <LeadLine label="Entrou" value={sum.inCents} was={before.inCents} last={last} />
            <LeadLine label="Saiu" value={sum.outCents} was={before.outCents} last={last} />
          </View>
        </View>
        <View style={{ flex: 1, minWidth: 0, padding: 20, justifyContent: 'center' }}>
          <MonthsChart months={shown.map((key) => ({ key, sum: monthSummary(transactions, key) }))} month={month} onMonth={setMonth} />
        </View>
      </View>

      <Columns gap={20} sideWidth={340}>
        <Panel
          title="Lançamentos"
          note={plural(list.length, 'no mês', 'no mês')}
          right={
            <Segmented<Kind>
              value={kind}
              onChange={setKind}
              options={[
                { value: 'tudo', label: 'Tudo' },
                { value: 'entrada', label: 'Entradas' },
                { value: 'saida', label: 'Saídas' },
              ]}
            />
          }
        >
          {list.length === 0 ? (
            <Text style={[T.sub, { paddingHorizontal: 18, paddingBottom: 20 }]}>
              {kind === 'saida' ? 'Nenhuma saída neste mês.' : 'Os atendimentos concluídos e os sinais recebidos entram aqui sozinhos.'}
            </Text>
          ) : (
            <>
              <View style={[p.th, { marginTop: 4 }]}>
                <Text style={[p.thT, st.cDate]}>Dia</Text>
                <Text style={[p.thT, st.cWhat]}>Descrição</Text>
                <Text style={[p.thT, st.cCat]}>Categoria</Text>
                <Text style={[p.thT, st.cPay]}>Pagamento</Text>
                <Text style={[p.thT, st.cValue]}>Valor</Text>
                <View style={{ width: 36 }} />
              </View>
              {list.map((t, i) => (
                <View key={t.id} style={[p.tr, { minHeight: 46, paddingVertical: 4 }, i > 0 && p.trLine, i === list.length - 1 && p.last]}>
                  <Text style={[p.tdNum, st.cDate, { color: C.muted }]}>{dayMonth(t.date)}</Text>
                  <Text style={[p.tdName, st.cWhat, { fontSize: 14 }]} numberOfLines={1}>{t.description || t.category}</Text>
                  <Text style={[p.tdSoft, st.cCat]} numberOfLines={1}>{cap(t.category)}</Text>
                  <Text style={[p.tdSoft, st.cPay]}>{METHODS.find((m) => m.value === t.method)?.label ?? '–'}</Text>
                  <Text style={[p.tdNum, st.cValue, { fontFamily: F.semi }, t.kind === 'entrada' ? { color: C.ok.fg } : null]}>{t.kind === 'entrada' ? '+ ' : '− '}{brl(t.amountCents)}</Text>
                  <IconButton bare icon="x" label="Apagar" onPress={() => confirmAction('Apagar este lançamento?', `${t.description || t.category}, ${brl(t.amountCents)}. Isso não pode ser desfeito.`, 'Apagar', () => removeTransaction(t.id))} />
                </View>
              ))}
            </>
          )}
        </Panel>

        <Side>
          {unpaid.length ? (
            <Panel title="Contas do mês" right={<PanelLink label="Custos fixos" onPress={() => router.push('/custos')} />}>
              {unpaid.map((c) => (
                <View key={c.id} style={[p.tr, p.trLine]}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={p.tdName} numberOfLines={1}>{c.name}</Text>
                    <Text style={{ fontSize: 13, color: C.muted }}>{brl(c.amountCents)}, vence dia {c.dueDay}</Text>
                  </View>
                  <View>
                    <Button small kind="secondary" label="Paguei" onPress={() => pay(c)} />
                  </View>
                </View>
              ))}
              <View style={{ height: 6 }} />
            </Panel>
          ) : null}

          <Panel title="Fechamento">
            <View style={{ paddingHorizontal: 18, paddingBottom: 16, gap: 7 }}>
              {sum.byCategory.length === 0 ? <Text style={T.sub}>Sem lançamentos neste mês.</Text> : null}
              {sum.byCategory.map((c) => (
                <SumLine key={c.kind + c.category} label={cap(c.category)} value={`${c.kind === 'entrada' ? '+' : '−'} ${brl(c.cents)}`} />
              ))}
              <View style={{ borderTopWidth: HAIR, borderTopColor: C.line, paddingTop: 8, marginTop: 2 }}>
                <SumLine bold label="Lucro" value={brl(sum.profitCents)} />
              </View>
              <Text style={T.sub}>Custos fixos cadastrados: {brl(fixedCostsTotal(fixedCosts))} por mês</Text>
            </View>
          </Panel>

          <Pressable accessibilityRole="link" onPress={() => router.push('/vales')} style={[p.panel, { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, paddingHorizontal: 18 }]}>
            <IconBox name="gift" />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={p.tdName}>Vale-mimo</Text>
              <Text style={{ fontSize: 13, lineHeight: 18, color: C.muted }}>{toServe > 0 ? `${brl(toServe)} vendidos e ainda por atender` : 'Venda um presente e receba agora'}</Text>
            </View>
            <Icon name="chev" size={15} color={C.faint} />
          </Pressable>
        </Side>
      </Columns>
    </TabScreen>
  );
}

function LeadLine({ label, value, was, last }: { label: string; value: number; was: number; last: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 10 }}>
      <Text style={{ width: 52, fontSize: 13.5, color: C.onWine2 }}>{label}</Text>
      <Text style={{ fontFamily: F.title2, fontSize: 16, color: C.onWine }}>{brl(value)}</Text>
      <Text style={{ fontSize: 12.5, color: C.onWine2 }}>{was ? `${last} ${brl(was)}` : ''}</Text>
    </View>
  );
}

const st = StyleSheet.create({
  lead: { width: 340, backgroundColor: C.wine, borderTopLeftRadius: 13, borderBottomLeftRadius: 13, padding: 20, gap: 20, justifyContent: 'space-between' },
  profit: { fontFamily: F.title, fontSize: 36, lineHeight: 44, letterSpacing: -1, color: C.onWine },
  cDate: { width: 48 },
  cWhat: { flex: 5, minWidth: 0 },
  cCat: { flex: 2, minWidth: 0 },
  cPay: { width: 88 },
  cValue: { width: 100, textAlign: 'right' },
});
