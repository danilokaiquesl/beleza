import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { plural } from '@/domain/clients';
import { nowMin, today } from '@/domain/dates';
import { brl } from '@/domain/money';
import { vouchersToServe } from '@/domain/vouchers';
import { useMimo } from '@/store/useMimo';
import { deleteAccountAndClear, useAccount } from '@/sync/engine';
import { Button, Card, Field, Page, Section } from '@/ui/kit';
import { Text } from '@/ui/Text';
import { toast } from '@/ui/Toast';
import { C, T } from '@/ui/theme';

const WORD = 'EXCLUIR';

// Não tem volta e não depende de ninguém: o que segura o toque sem querer é
// escrever a palavra (quem entra com Google ou digital não tem senha para pedir).
export default function ExcluirConta() {
  const email = useAccount((a) => a.session?.user.email);
  const { clients, appointments, vouchers, voucherUses } = useMimo();
  const [word, setWord] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const day = today();
  const booked = appointments.filter((a) => (a.status === 'agendado' || a.status === 'confirmado') && (a.date > day || (a.date === day && a.startMin >= nowMin()))).length;
  const owed = vouchersToServe(vouchers, voucherUses, day);
  const ready = word.trim().toUpperCase() === WORD;

  const remove = async () => {
    setBusy(true);
    setError(null);
    try {
      await deleteAccountAndClear();
      toast('Conta excluída');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não deu para excluir a conta. Tente de novo.');
      setBusy(false);
    }
  };

  return (
    <Page>
      <View style={{ gap: 28 }}>
        <View style={{ gap: 6 }}>
          <Text style={T.body}>Isto apaga na hora a conta {email ? <Text style={{ fontWeight: '700' }}>{email}</Text> : null} e tudo o que está nela. Não dá para desfazer.</Text>
        </View>

        <Section title="O que é apagado">
          <Card style={{ gap: 8 }}>
            <Text style={T.body}>{plural(clients.length, 'cliente', 'clientes')} e {plural(appointments.length, 'atendimento', 'atendimentos')}, com todo o histórico</Text>
            <Text style={T.body}>Financeiro, serviços, materiais e vales</Text>
            <Text style={T.body}>Seu link de agendamento, com o site e as fotos</Text>
            <Text style={T.body}>Seu login, em todos os aparelhos</Text>
          </Card>
        </Section>

        {booked || owed ? (
          <Section title="Antes de excluir">
            <Card style={{ gap: 8, backgroundColor: C.warn.bg, borderColor: C.warn.bg }}>
              {booked ? <Text style={[T.body, { color: C.warn.fg }]}>Você tem {plural(booked, 'horário marcado', 'horários marcados')} daqui para a frente. As clientes não são avisadas, e a página do horário delas para de abrir.</Text> : null}
              {owed ? <Text style={[T.body, { color: C.warn.fg }]}>Há {brl(owed)} em Vale-mimo vendido e ainda não usado. A página do presente para de abrir.</Text> : null}
            </Card>
          </Section>
        ) : null}

        <Section title="Guarde uma cópia">
          <Card style={{ gap: 12 }}>
            <Text style={T.sub}>Baixe a planilha antes, principalmente se precisar dos valores para o imposto. Depois não dá mais.</Text>
            <Button small kind="secondary" icon="download" label="Exportar meus dados" onPress={() => router.push('/exportar')} disabled={busy} />
          </Card>
        </Section>

        <Section title="Confirmar">
          <Card style={{ gap: 12 }}>
            <Field label={`Escreva ${WORD} para confirmar`} value={word} onChangeText={setWord} autoCapitalize="characters" autoCorrect={false} autoComplete="off" editable={!busy} />
            {error ? <Text accessibilityRole="alert" style={[T.sub, { color: C.bad.fg }]}>{error}</Text> : null}
            <Button kind="danger" label={busy ? 'Excluindo…' : 'Excluir minha conta para sempre'} onPress={remove} disabled={!ready || busy} />
          </Card>
        </Section>
      </View>
    </Page>
  );
}
