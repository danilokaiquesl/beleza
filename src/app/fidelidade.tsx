import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { today } from '@/domain/dates';
import { DEFAULT_GOAL, loyaltyCard } from '@/domain/loyalty';
import { useMimo } from '@/store/useMimo';
import { Avatar, Button, Card, Field, List, Page, Pill, Row, Section, st, Toggle } from '@/ui/kit';
import { StampCard } from '@/ui/StampCard';
import { Text } from '@/ui/Text';
import { toast } from '@/ui/Toast';
import { T } from '@/ui/theme';

const GOALS = [5, 8, 10];
const REWARDS = ['um design de sobrancelha', '50% na próxima visita', 'um spa dos lábios'];

export default function Fidelidade() {
  const { settings, updateSettings, clients, appointments, loyaltyRewards } = useMimo();
  const [on, setOn] = useState(!!settings.loyaltyOn);
  const [goal, setGoal] = useState(settings.loyaltyGoal ?? DEFAULT_GOAL);
  const [other, setOther] = useState(GOALS.includes(goal) ? '' : String(goal));
  const [reward, setReward] = useState(settings.loyaltyReward ?? '');
  const goalOk = Number.isInteger(goal) && goal >= 2 && goal <= 50;
  const ok = !on || (goalOk && reward.trim().length > 2);

  const [saves, setSaves] = useState(0);
  const save = () => {
    updateSettings({
      loyaltyOn: on,
      loyaltyGoal: goalOk ? goal : DEFAULT_GOAL,
      loyaltyReward: reward.trim() || undefined,
      // os selos contam a partir do dia em que ela ligou pela primeira vez
      loyaltySince: settings.loyaltySince ?? (on ? today() : undefined),
    });
    setSaves((n) => n + 1);
    toast(on ? 'Cartão fidelidade ligado' : 'Cartão fidelidade desligado');
  };

  const cards = clients
    .filter((c) => c.active)
    .map((c) => ({ c, card: loyaltyCard(c.id, settings, appointments, loyaltyRewards) }))
    .filter((x) => x.card && x.card.stamps > 0)
    .sort((a, b) => b.card!.stamps / b.card!.goal - a.card!.stamps / a.card!.goal);

  return (
    <Page draft saves={saves} footer={<Button label="Salvar" onPress={save} disabled={!ok} />}>
      <View style={{ gap: 24 }}>
        <StampCard stamps={3} goal={goalOk ? Math.min(goal, 20) : DEFAULT_GOAL} title={settings.businessName} text={`Complete e ganhe ${reward.trim() || 'um mimo'}`} />
        <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ flex: 1 }}>
            <Text style={[T.body, { fontWeight: '600' }]}>Usar cartão fidelidade</Text>
            <Text style={T.sub}>Cada atendimento concluído vira um selo, sozinho.</Text>
          </View>
          <Toggle value={on} onChange={setOn} label="Usar cartão fidelidade" />
        </Card>

        {on ? (
          <>
            <Section title="Quantas visitas">
              <View style={st.wrap}>
                {GOALS.map((g) => (
                  <Pill key={g} label={`${g} visitas`} selected={!other && goal === g} onPress={() => { setGoal(g); setOther(''); }} />
                ))}
              </View>
              <Field
                label="Outro número"
                value={other}
                onChangeText={(t) => {
                  const d = t.replace(/\D/g, '').slice(0, 2);
                  setOther(d);
                  setGoal(d ? Number(d) : DEFAULT_GOAL);
                }}
                keyboardType="number-pad"
                error={goalOk ? undefined : 'Use de 2 a 50 visitas.'}
              />
            </Section>
            <Section title="O que ela ganha">
              <View style={st.wrap}>
                {REWARDS.map((r) => (
                  <Pill key={r} label={r} selected={reward === r} onPress={() => setReward(r)} />
                ))}
              </View>
              <Field label="Prêmio" value={reward} onChangeText={setReward} placeholder="Ex.: uma escova" maxLength={120} />
            </Section>
          </>
        ) : null}

        {cards.length ? (
          <Section title="Quem está mais perto">
            <List>
              {cards.slice(0, 20).map(({ c, card }, i) => (
                <Row
                  key={c.id}
                  first={i === 0}
                  left={<Avatar name={c.name} />}
                  title={c.name}
                  sub={card!.ready ? 'Completou: entregue o prêmio na ficha' : `Faltam ${card!.left}`}
                  value={`${card!.stamps}/${card!.goal}`}
                  onPress={() => router.push(`/cliente/${c.id}`)}
                />
              ))}
            </List>
          </Section>
        ) : null}
      </View>
    </Page>
  );
}
