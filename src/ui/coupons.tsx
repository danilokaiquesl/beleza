import { useState } from 'react';
import { View } from 'react-native';

import { couponLabel, couponProblem, couponState, winBackCoupon } from '@/domain/coupons';
import { today } from '@/domain/dates';
import { brl } from '@/domain/money';
import type { Appointment } from '@/domain/types';
import { useMimo } from '@/store/useMimo';

import { confirmAction } from './confirm';
import { Button, Card, Pill, st } from './kit';
import { Text } from './Text';
import { toast } from './Toast';
import { T } from './theme';

/** O que oferecer na mensagem de reconquista de cada cliente, se houver cupom para isso. */
export function useWinBackOffer(): (clientId: string) => { code: string; label: string } | undefined {
  const { coupons, couponUses, appointments } = useMimo();
  return (clientId) => {
    const c = winBackCoupon(clientId, coupons, couponUses, appointments, today());
    return c && { code: c.code, label: couponLabel(c) };
  };
}

/** Cupom em um horário já marcado: mostra o que está valendo ou deixa escolher. */
export function ApplyCoupon({ appt }: { appt: Appointment }) {
  const { coupons, couponUses, appointments, voucherUses, applyCoupon, removeCoupon } = useMimo();
  const [asking, setAsking] = useState(false);
  const day = today();
  const use = couponUses.find((u) => u.appointmentId === appt.id);

  if (use) {
    const c = coupons.find((x) => x.id === use.couponId);
    return (
      <Card style={{ gap: 10 }}>
        <Text style={T.title}>Cupom aplicado</Text>
        <Text style={T.sub}>{c ? `${c.code}, ${couponLabel(c)}` : 'Cupom'}: tirou {brl(use.amountCents)} dos serviços.</Text>
        <Button small kind="ghost" label="Tirar o cupom" onPress={() => removeCoupon(appt.id)} />
      </Card>
    );
  }
  // com vale já usado, o valor do vale foi calculado sem o desconto
  if (voucherUses.some((u) => u.appointmentId === appt.id)) return null;
  const live = coupons.filter((c) => couponState(c, couponUses, appointments, day) === 'ativo');
  if (!live.length) return null;
  if (!asking) return <Button kind="ghost" icon="tag" label="Usar um cupom" onPress={() => setAsking(true)} />;

  const apply = (id: string) => {
    const c = coupons.find((x) => x.id === id)!;
    const go = () => toast(`Cupom aplicado: ${brl(applyCoupon(id, appt.id))} de desconto`);
    const problem = couponProblem(c, appt.clientId, couponUses, appointments, day, appt.id);
    // quem decide se aceita é ela
    if (problem) confirmAction('Usar mesmo assim?', problem, 'Usar', go);
    else go();
  };
  return (
    <Card style={{ gap: 12 }}>
      <Text style={T.title}>Qual cupom?</Text>
      <View style={st.wrap}>
        {live.map((c) => (
          <Pill key={c.id} label={`${c.code}, ${couponLabel(c)}`} onPress={() => apply(c.id)} />
        ))}
      </View>
    </Card>
  );
}
