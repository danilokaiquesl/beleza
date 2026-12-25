import { useEffect, useState } from 'react';
import { Linking, View } from 'react-native';

import { whatsappLink } from '@/domain/clients';
import { dayMonth, toISODate } from '@/domain/dates';
import { FEEDBACK_KINDS, replyMessage, type Feedback, type FeedbackKind } from '@/domain/feedback';
import { useFeedback } from '@/lib/feedback';
import { Button, Card, Empty, Page, Segmented, Status } from '@/ui/kit';
import { Text } from '@/ui/Text';
import { toast } from '@/ui/Toast';
import { C, T } from '@/ui/theme';

// Ajustes > Feedbacks recebidos: só para as contas de app_admins (migração 0013).

const TONE: Record<FeedbackKind, 'info' | 'bad' | 'ok'> = { ideia: 'info', problema: 'bad', elogio: 'ok' };

type Tab = 'abertos' | 'resolvidos';

export default function Feedbacks() {
  const { items, status, load } = useFeedback();
  const [tab, setTab] = useState<Tab>('abertos');

  useEffect(() => {
    load();
  }, [load]);

  if (!items) {
    const text = status === 'ready' ? 'Esta lista é só para quem cuida do Me Mimei.' : status === 'error' ? 'Não deu para buscar agora. Confira a internet e tente de novo.' : 'Buscando…';
    return (
      <Page>
        <Empty icon="mail" text={text} />
        {status === 'error' ? <Button kind="ghost" label="Tentar de novo" onPress={load} /> : null}
      </Page>
    );
  }

  const open = items.filter((f) => !f.resolved);
  const list = tab === 'abertos' ? open : items.filter((f) => f.resolved);
  return (
    <Page>
      <View style={{ gap: 16 }}>
        <Segmented<Tab>
          value={tab}
          onChange={setTab}
          options={[
            { value: 'abertos', label: open.length ? `Para ver (${open.length})` : 'Para ver' },
            { value: 'resolvidos', label: 'Resolvidos' },
          ]}
        />
        {status === 'error' ? <Text style={T.sub}>Sem internet: esta lista pode estar desatualizada.</Text> : null}
        {list.length ? (
          list.map((f) => <Item key={f.id} f={f} />)
        ) : (
          <Empty icon="mail" text={tab === 'abertos' ? 'Nenhum feedback esperando. Quando alguém enviar, aparece aqui.' : 'O que você marcar como resolvido fica guardado aqui.'} />
        )}
      </View>
    </Page>
  );
}

function Item({ f }: { f: Feedback }) {
  const setResolved = useFeedback((s) => s.setResolved);
  const [failed, setFailed] = useState(false);
  const at = new Date(f.created_at);
  const when = `${dayMonth(toISODate(at))}, ${at.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;
  const who = [f.owner_name, f.business_name].filter(Boolean).join(' · ') || 'Conta sem nome';

  const toggle = async () => {
    setFailed(false);
    if (await setResolved(f.id, !f.resolved)) toast(f.resolved ? 'Reaberto' : 'Marcado como resolvido');
    else setFailed(true);
  };

  return (
    <Card style={{ gap: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <Status label={FEEDBACK_KINDS.find((k) => k.value === f.kind)?.label ?? f.kind} tone={TONE[f.kind]} />
        <Text style={T.sub}>{when}</Text>
      </View>
      <Text selectable style={T.body}>{f.message}</Text>
      <Text style={T.sub}>{[who, f.device].filter(Boolean).join('\n')}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {f.contact ? <Button small kind="secondary" icon="wa" label="Responder" onPress={() => Linking.openURL(whatsappLink(f.contact!, replyMessage(f)))} /> : null}
        <Button small kind="ghost" icon={f.resolved ? undefined : 'check'} label={f.resolved ? 'Reabrir' : 'Resolvido'} onPress={toggle} />
      </View>
      {failed ? <Text style={[T.sub, { color: C.bad.fg }]}>Não deu para salvar. Confira a internet e tente de novo.</Text> : null}
    </Card>
  );
}
