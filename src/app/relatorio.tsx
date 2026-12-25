import { useState } from 'react';
import { View } from 'react-native';

import { plural } from '@/domain/clients';
import { couponMonth } from '@/domain/coupons';
import { addMonths, monthKey, monthName, today } from '@/domain/dates';
import { brl } from '@/domain/money';
import { monthReport } from '@/domain/report';
import { useMimo } from '@/store/useMimo';
import { BigTitle, Button, Card, Empty, Page } from '@/ui/kit';
import { Stepper } from '@/ui/desk/parts';
import { useDense } from '@/ui/desktop';
import { Text } from '@/ui/Text';
import { C, F, T } from '@/ui/theme';

export default function Relatorio() {
  const { appointments, coupons, couponUses } = useMimo();
  const dense = useDense();
  const [month, setMonth] = useState(monthKey(today()));
  const r = monthReport(appointments, month);
  const cup = couponMonth(month, coupons, couponUses, appointments);

  return (
    <Page wide>
      <View style={{ gap: 16 }}>
        <View style={dense ? { flexDirection: 'row', alignItems: 'center', gap: 12 } : null}>
        <View style={dense ? { flex: 1 } : { gap: 2 }}>
          <BigTitle>{monthName(month).replace(/^./, (l) => l.toUpperCase())}</BigTitle>
          <Text style={T.sub}>{plural(r.done, 'atendimento concluído', 'atendimentos concluídos')}</Text>
        </View>
        {dense ? (
          <Stepper label="Este mês" prev="Mês anterior" next="Próximo mês" onPrev={() => setMonth(addMonths(month, -1))} onNext={() => setMonth(month < monthKey(today()) ? addMonths(month, 1) : month)} onLabel={() => setMonth(monthKey(today()))} />
        ) : null}
        </View>
        {dense ? null : (
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Button small kind="ghost" label="Mês anterior" onPress={() => setMonth(addMonths(month, -1))} />
          {month < monthKey(today()) ? <Button small kind="ghost" label="Próximo mês" onPress={() => setMonth(addMonths(month, 1))} /> : null}
        </View>
        )}

        {r.done + r.missed + r.byHand + r.fromLink === 0 ? (
          <Empty icon="chart" text="Nada marcado neste mês. Os números aparecem conforme você atende." />
        ) : (
          <View style={dense ? { flexDirection: 'row', gap: 20 } : { gap: 16 }}>
            <Metric
              title="Voltaram"
              value={`${r.returningPercent}%`}
              share={r.returningPercent}
              text={
                r.clients
                  ? `${r.returning} de ${plural(r.clients, 'cliente atendida', 'clientes atendidas')} já tinham vindo antes.`
                  : 'Ainda sem atendimento concluído neste mês.'
              }
            />
            <Metric
              title="Faltaram"
              value={`${r.missedPercent}%`}
              share={r.missedPercent}
              text={
                r.missed
                  ? `${plural(r.missed, 'falta', 'faltas')}, ${brl(r.missedCents)} que deixaram de ser atendidos. Pedir sinal e mandar o lembrete ajuda a diminuir.`
                  : 'Nenhuma falta marcada.'
              }
            />
            <Metric
              title="Marcaram sozinhas"
              value={`${r.fromLinkPercent}%`}
              share={r.fromLinkPercent}
              text={`${plural(r.fromLink, 'horário veio', 'horários vieram')} do seu link e ${r.byHand} você marcou.`}
            />
          </View>
        )}
        {cup.done ? (
          <Card style={{ gap: 4 }}>
            <Text style={T.title}>Cupons</Text>
            <Text style={T.sub}>{plural(cup.done, 'atendimento', 'atendimentos')} com cupom, {brl(cup.discountCents)} de desconto. O Financeiro já conta só o que você recebeu.</Text>
          </Card>
        ) : null}
      </View>
    </Page>
  );
}

function Metric({ title, value, text, share }: { title: string; value: string; text: string; share: number }) {
  const dense = useDense();
  return (
    <Card style={dense ? { flex: 1, gap: 12, padding: 20 } : { gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' }}>
        <Text style={T.title}>{title}</Text>
        <Text style={{ fontFamily: F.title, fontSize: 30, lineHeight: 36, letterSpacing: -0.8, color: C.ink }}>{value}</Text>
      </View>
      <View style={{ height: 8, borderRadius: 4, backgroundColor: C.fill2, overflow: 'hidden' }}>
        <View style={{ width: `${share}%`, height: 8, borderRadius: 4, backgroundColor: C.wine2 }} />
      </View>
      <Text style={T.sub}>{text}</Text>
    </Card>
  );
}
