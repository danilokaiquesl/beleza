import { useState } from 'react';
import { View } from 'react-native';

import type { CancelledBy } from '@/domain/booking';
import { nowMin, today } from '@/domain/dates';
import { brl } from '@/domain/money';
import { needsOutcome } from '@/domain/outcome';
import type { Appointment } from '@/domain/types';
import { useMimo } from '@/store/useMimo';

import { Button, Option, Sheet } from './kit';
import { Text } from './Text';
import { toast } from './Toast';
import { C, HAIR, T } from './theme';
import { useBookingUrl, useClientMessages } from './useClientMessages';

// As respostas da dona a um horário. Cada uma mostra a mensagem pronta e deixa
// resolver com ou sem avisar no WhatsApp.

export type Reply = 'aceito' | 'mudou' | 'recusar' | 'desmarcar';

export function Message({ text }: { text: string }) {
  return (
    <View style={{ backgroundColor: C.fill, borderWidth: HAIR, borderColor: C.line, borderRadius: 18, paddingHorizontal: 16, paddingVertical: 14 }}>
      <Text style={[T.body, { fontSize: 15, lineHeight: 22 }]}>{text}</Text>
    </View>
  );
}

export function ReplySheets({ appt: a, name, open, onClose }: { appt: Appointment; name: string; open: Reply | null; onClose: () => void }) {
  const cancel = useMimo((s) => s.cancel);
  const hours = useMimo((s) => s.settings.refundNoticeHours);
  const msg = useClientMessages(useBookingUrl());
  const [by, setBy] = useState<CancelledBy>('dona');
  const first = name.split(' ')[0];
  const paid = a.depositStatus === 'pago';
  // horário que já passou: não há o que avisar
  const past = needsOutcome(a, today(), nowMin());

  const close = () => {
    onClose();
    setBy('dona');
  };
  const told = (kind: 'accepted' | 'moved') => () => {
    msg.send(kind, a);
    close();
  };
  const drop = (kind: 'declined' | 'cancelled', who: CancelledBy, tell: boolean) => () => {
    if (tell) msg.send(kind, a);
    cancel(a.id, who);
    close();
    const done = kind === 'declined' ? 'Pedido recusado' : 'Horário desmarcado';
    toast(paid && who === 'dona' ? `${done}. Devolva o Pix de ${brl(a.depositCents)}` : done);
  };

  return (
    <>
      <Sheet visible={open === 'aceito'} onClose={close} title={`Horário de ${first} confirmado`} sub="Quer avisar? A mensagem já está pronta.">
        <Message text={msg.preview('accepted', a)} />
        <Button icon="wa" label="Avisar no WhatsApp" onPress={told('accepted')} />
        <Button kind="ghost" label="Agora não" onPress={close} />
      </Sheet>

      <Sheet visible={open === 'mudou'} onClose={close} title={`Horário de ${first} remarcado`} sub="Quer avisar? A mensagem já está pronta.">
        <Message text={msg.preview('moved', a)} />
        <Button icon="wa" label="Avisar no WhatsApp" onPress={told('moved')} />
        <Button kind="ghost" label="Agora não" onPress={close} />
      </Sheet>

      <Sheet visible={open === 'recusar'} onClose={close} title="Avisar que não consegue?" sub="O horário volta a ficar livre na agenda.">
        <Message text={msg.preview('declined', a)} />
        <Button icon="wa" label="Recusar e avisar no WhatsApp" onPress={drop('declined', 'dona', true)} />
        <Button kind="secondary" label="Só recusar" onPress={drop('declined', 'dona', false)} />
        <Button kind="ghost" label="Voltar" onPress={close} />
      </Sheet>

      <Sheet visible={open === 'desmarcar'} onClose={close} title={`Desmarcar o horário de ${first}?`} sub={paid ? undefined : 'O horário volta a ficar livre na agenda.'}>
        <Text style={T.label}>Quem desmarcou?</Text>
        <View style={{ gap: 8 }}>
          <Option
            label="Eu"
            sub={paid ? `O sinal de ${brl(a.depositCents)} volta para ela, em qualquer prazo` : undefined}
            selected={by === 'dona'}
            onPress={() => setBy('dona')}
          />
          <Option
            label="A cliente"
            sub={!paid ? undefined : hours > 0 ? `Vale o seu prazo de ${hours} horas para devolver o sinal` : 'O sinal volta se ela avisou até a hora marcada'}
            selected={by === 'cliente'}
            onPress={() => setBy('cliente')}
          />
        </View>
        {by === 'dona' && !past ? (
          <>
            <Button icon="wa" label="Desmarcar e avisar no WhatsApp" onPress={drop('cancelled', 'dona', true)} />
            <Button kind="secondary" label="Só desmarcar" onPress={drop('cancelled', 'dona', false)} />
          </>
        ) : (
          <Button label="Desmarcar" onPress={drop('cancelled', by, false)} />
        )}
        <Button kind="ghost" label="Voltar" onPress={close} />
      </Sheet>
    </>
  );
}
