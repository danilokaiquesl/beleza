import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { depositPercentOk, noticeText, refundNoticeOk, suggestedDeposit } from '@/domain/booking';
import { brl } from '@/domain/money';
import { loadLink, saveAskDeposit } from '@/lib/booking';
import { useMimo } from '@/store/useMimo';
import { useAccount } from '@/sync/engine';
import { Button, Card, Field, Page, Pill, Section, Segmented, st } from '@/ui/kit';
import { Text } from '@/ui/Text';
import { toast } from '@/ui/Toast';
import { C, T } from '@/ui/theme';

// Ajustes > Sinal e cancelamento. A % e o prazo valem no Novo horário, no link e
// na página da cliente; "pedir sinal no link" mora no link (nuvem).

const PERCENTS = [20, 30, 50];
const HOURS = [
  { v: 0, l: 'Sempre' },
  { v: 24, l: '24h' },
  { v: 48, l: '48h' },
  { v: 72, l: '72h' },
];
const EXAMPLE = 10000;

const digits = (t: string) => t.replace(/\D/g, '').slice(0, 3);

export default function Sinal() {
  const { settings, updateSettings } = useMimo();
  const session = useAccount((a) => a.session);
  const [percent, setPercent] = useState(settings.depositPercent);
  const [percentOther, setPercentOther] = useState(PERCENTS.includes(percent) ? '' : String(percent));
  const [hours, setHours] = useState(settings.refundNoticeHours);
  const [hoursOther, setHoursOther] = useState(HOURS.some((h) => h.v === hours) ? '' : String(hours));
  // null = sem internet, sem conta ou link ainda não criado: a opção não aparece
  const [link, setLink] = useState<{ id: string; ask: boolean } | null>(null);
  const [ask, setAsk] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!session) return;
    let alive = true;
    loadLink()
      .then((r) => {
        if (!alive || !r) return;
        setLink({ id: r.link.business_id, ask: r.link.ask_deposit });
        setAsk(r.link.ask_deposit);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [session]);

  const percentOk = depositPercentOk(percent);
  const hoursOk = refundNoticeOk(hours);
  const deposit = suggestedDeposit(EXAMPLE, { depositPercent: percent });

  const save = async () => {
    setError(null);
    if (link && ask !== link.ask) {
      setSaving(true);
      try {
        await saveAskDeposit(link.id, ask);
      } catch {
        setSaving(false);
        return setError('Não deu para salvar agora. Confira a internet e tente de novo.');
      }
      setSaving(false);
    }
    updateSettings({ depositPercent: percent, refundNoticeHours: hours });
    toast('Regras do sinal salvas');
    if (router.canGoBack()) router.back();
    else router.replace('/ajustes');
  };

  return (
    <Page draft footer={<Button label={saving ? 'Salvando…' : 'Salvar'} onPress={save} disabled={saving || !percentOk || !hoursOk} />}>
      <View style={{ gap: 24 }}>
        <Section title="Valor do sinal">
          <View style={st.wrap}>
            {PERCENTS.map((p) => (
              <Pill key={p} label={`${p}%`} selected={!percentOther && percent === p} onPress={() => { setPercent(p); setPercentOther(''); }} />
            ))}
          </View>
          <Field
            label="Outra porcentagem"
            value={percentOther}
            onChangeText={(t) => {
              const d = digits(t);
              setPercentOther(d);
              setPercent(d ? Number(d) : settings.depositPercent);
            }}
            keyboardType="number-pad"
            placeholder="Ex.: 40"
            error={percentOk ? undefined : 'Use de 1 a 100.'}
          />
          {percentOk ? (
            <Text style={T.sub}>
              {percent === 100
                ? `Em um serviço de ${brl(EXAMPLE)}, a cliente paga tudo antes.`
                : `Em um serviço de ${brl(EXAMPLE)}, ela paga ${brl(deposit)} antes e ${brl(EXAMPLE - deposit)} no dia.`}
            </Text>
          ) : null}
        </Section>

        <Section title="Quando devolver o sinal">
          <View style={st.wrap}>
            {HOURS.map((h) => (
              <Pill key={h.v} label={h.l} selected={!hoursOther && hours === h.v} onPress={() => { setHours(h.v); setHoursOther(''); }} />
            ))}
          </View>
          <Field
            label="Outro prazo, em horas"
            value={hoursOther}
            onChangeText={(t) => {
              const d = digits(t);
              setHoursOther(d);
              setHours(d ? Number(d) : settings.refundNoticeHours);
            }}
            keyboardType="number-pad"
            placeholder="Ex.: 12"
            error={hoursOk ? undefined : 'Use até 168 horas (7 dias).'}
          />
          {hoursOk ? (
            <Card style={{ gap: 6 }}>
              <Text style={T.body}>Desmarcou {noticeText(hours)}: você devolve o sinal.</Text>
              <Text style={T.body}>{hours > 0 ? 'Desmarcou depois disso' : 'Não veio e não avisou'}: o sinal fica com você.</Text>
            </Card>
          ) : null}
          <Text style={T.sub}>O prazo vale também para os horários que já estão marcados.</Text>
        </Section>

        {link ? (
          <Section title="No seu link de agendamento">
            <Segmented<'nao' | 'sim'>
              value={ask ? 'sim' : 'nao'}
              onChange={(v) => setAsk(v === 'sim')}
              options={[
                { value: 'nao', label: 'Paga no dia' },
                { value: 'sim', label: 'Pede sinal' },
              ]}
            />
            {ask && !settings.pixKey ? <Text style={[T.sub, { color: C.warn.fg }]}>Falta a sua chave Pix. Coloque em Ajustes &gt; Seu espaço para a cliente conseguir pagar.</Text> : null}
          </Section>
        ) : null}
        {error ? <Text accessibilityRole="alert" style={[T.sub, { color: C.bad.fg }]}>{error}</Text> : null}
      </View>
    </Page>
  );
}
