import { useState } from 'react';
import { View } from 'react-native';

import { plural } from '@/domain/clients';
import { addMonths, monthKey, monthName, today } from '@/domain/dates';
import { brl } from '@/domain/money';
import { monthReport } from '@/domain/report';
import { useMimo } from '@/store/useMimo';
import { Button, Card, Empty, Page } from '@/ui/kit';
import { Text } from '@/ui/Text';
import { C, F, T } from '@/ui/theme';

export default function Relatorio() {
  const appointments = useMimo((s) => s.appointments);
  const [month, setMonth] = useState(monthKey(today()));
  const r = monthReport(appointments, month);

  return (
    <Page>
      <View style={{ gap: 16 }}>
        <View style={{ gap: 2 }}>
          <Text style={T.display}>{monthName(month).replace(/^./, (l) => l.toUpperCase())}</Text>
          <Text style={T.sub}>{plural(r.done, 'atendimento concluído', 'atendimentos concluídos')}</Text>
        </View>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Button small kind="ghost" label="Mês anterior" onPress={() => setMonth(addMonths(month, -1))} />
          {month < monthKey(today()) ? <Button small kind="ghost" label="Próximo mês" onPress={() => setMonth(addMonths(month, 1))} /> : null}
        </View>

        {r.done + r.missed + r.byHand + r.fromLink === 0 ? (
          <Empty icon="chart" text="Nada marcado neste mês. Os números aparecem conforme você atende." />
        ) : (
          <>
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
          </>
        )}
      </View>
    </Page>
  );
}

function Metric({ title, value, text, share }: { title: string; value: string; text: string; share: number }) {
  return (
    <Card style={{ gap: 10 }}>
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
