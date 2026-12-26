import { Linking } from 'react-native';

import { whatsappLink } from '@/domain/clients';
import { today } from '@/domain/dates';
import { askDepositMessage, missingDepositMessage, momentText, waitingText } from '@/domain/deposits';
import { brl } from '@/domain/money';
import type { Appointment } from '@/domain/types';
import { myBookingUrl } from '@/lib/booking';
import { useMimo } from '@/store/useMimo';
import { syncNow, useAccount } from '@/sync/engine';

import { confirmAction } from './confirm';
import { Button, Sheet } from './kit';
import { Message, ReplySheets } from './ReplySheets';
import { toast } from './Toast';

// O sinal que ainda não caiu: conferir o Pix que a cliente avisou, cobrar ou
// liberar o horário. O Me Mimei não vê a conta dela, então quem responde é ela.

export type DepositStep = 'conferir' | 'faltou' | 'cobrar' | 'aceito';

export function DepositSheets({ appt: a, step, onStep }: { appt: Appointment; step: DepositStep | null; onStep: (step: DepositStep | null) => void }) {
  const { clients, settings, depositArrived, depositMissing, cancel } = useMimo();
  const online = useAccount((s) => s.extras && !!s.session);
  const accepting = a.status === 'agendado';
  const client = clients.find((c) => c.id === a.clientId) ?? { name: 'Cliente', phone: '' };
  const first = client.name.split(' ')[0];
  const value = brl(a.depositCents);
  const close = () => onStep(null);

  const ask = askDepositMessage(a, client, settings, online ? myBookingUrl(a.id) : undefined);
  const missing = missingDepositMessage(a, client);
  const send = (text: string) => {
    if (online) syncNow(); // o horário precisa estar na nuvem quando ela abrir o link
    Linking.openURL(whatsappLink(client.phone, text));
    close();
  };
  const arrived = () => {
    depositArrived(a.id);
    if (accepting) return onStep('aceito');
    close();
    toast(`Sinal de ${value} recebido`);
  };
  const release = () =>
    confirmAction(`Liberar o horário de ${first}?`, 'O horário é desmarcado e volta a ficar livre na agenda.', 'Liberar', () => {
      cancel(a.id, 'dona');
      close();
      toast('Horário liberado');
    });

  return (
    <>
      <Sheet
        visible={step === 'conferir'}
        onClose={close}
        title={`O Pix de ${value} caiu?`}
        sub={`${first} avisou${a.depositClaimedAt ? ` ${momentText(a.depositClaimedAt)}` : ' que pagou'}. O Me Mimei não vê a sua conta: confira no banco antes de responder.`}
      >
        <Button icon="check" label={accepting ? 'Caiu, confirmar o horário' : 'Caiu, marcar como pago'} onPress={arrived} />
        <Button kind="secondary" label="Ainda não caiu" onPress={() => onStep('faltou')} />
        <Button kind="ghost" label="Ver depois" onPress={close} />
      </Sheet>

      <Sheet visible={step === 'faltou'} onClose={close} title="Avisar que o Pix não caiu?" sub="O sinal volta para em aberto, e ela pode avisar de novo.">
        <Message text={missing} />
        <Button
          icon="wa"
          label="Avisar no WhatsApp"
          onPress={() => {
            depositMissing(a.id);
            send(missing);
          }}
        />
        <Button
          kind="secondary"
          label="Só voltar para em aberto"
          onPress={() => {
            depositMissing(a.id);
            close();
          }}
        />
        <Button kind="ghost" label="Voltar" onPress={() => onStep('conferir')} />
      </Sheet>

      <Sheet visible={step === 'cobrar'} onClose={close} title={`Cobrar o sinal de ${first}`} sub={`${waitingText(a, today())}. O horário continua guardado até você liberar.`}>
        <Message text={ask} />
        <Button icon="wa" label="Mandar no WhatsApp" onPress={() => send(ask)} />
        <Button kind="secondary" label="Liberar o horário" onPress={release} />
        <Button kind="ghost" label="Voltar" onPress={close} />
      </Sheet>

      <ReplySheets appt={a} name={client.name} open={step === 'aceito' ? 'aceito' : null} onClose={close} />
    </>
  );
}
