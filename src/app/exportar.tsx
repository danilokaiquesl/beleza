import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { plural } from '@/domain/clients';
import { canShareFile, downloadFile, exportFile, exportSupported, fetchCloudData, shareFile } from '@/lib/exportData';
import { NO_CLOUD, type CloudData } from '@/lib/exportSheets';
import { useMimo } from '@/store/useMimo';
import { currentData, syncNow, useAccount } from '@/sync/engine';
import { Button, Card, Page, Section, SumLine } from '@/ui/kit';
import { Text } from '@/ui/Text';
import { C, T } from '@/ui/theme';

// Planilha com tudo o que é dela. Montada no aparelho: os dados das clientes não
// passam por nenhum outro serviço.
export default function Exportar() {
  const session = useAccount((a) => a.session);
  const { clients, appointments, transactions, vouchers } = useMimo();
  const [cloud, setCloud] = useState<CloudData | null>(session ? null : NO_CLOUD);
  const [partial, setPartial] = useState(false);
  const [msg, setMsg] = useState<{ text: string; bad?: boolean } | null>(null);
  const [shares] = useState(canShareFile);

  // Busca antes do toque: o iPhone só abre a folha de compartilhar logo depois dele.
  useEffect(() => {
    if (!session) return;
    let alive = true;
    (async () => {
      let data = NO_CLOUD;
      let failed = false;
      try {
        await syncNow();
        const { status } = useAccount.getState();
        failed = status === 'offline' || status === 'error';
        data = await fetchCloudData();
      } catch {
        failed = true;
      }
      if (!alive) return;
      setCloud(data);
      setPartial(failed);
    })();
    return () => {
      alive = false;
    };
  }, [session]);

  const save = async (how: 'share' | 'download') => {
    setMsg(null);
    try {
      const file = exportFile(currentData(), cloud ?? NO_CLOUD);
      if (how === 'download') {
        downloadFile(file);
        setMsg({ text: `Planilha salva: ${file.name}. Procure na pasta de downloads.` });
      } else if (await shareFile(file)) {
        setMsg({ text: 'Planilha enviada.' });
      }
    } catch {
      setMsg({ text: how === 'share' ? 'Não deu para compartilhar daqui. Use "Baixar planilha".' : 'Não deu para montar a planilha. Tente de novo.', bad: true });
    }
  };

  return (
    <Page>
      <View style={{ gap: 28 }}>
        <Text style={T.sub}>Uma planilha com tudo o que você registrou. Abre no Excel, no Google Planilhas e no Numbers.</Text>
        <Section title="O que vai na planilha">
          <Card style={{ gap: 10 }}>
            <SumLine label="Clientes" value={String(clients.length)} />
            <SumLine label="Atendimentos" value={String(appointments.length)} />
            <SumLine label="Lançamentos do financeiro" value={String(transactions.length)} />
            {vouchers.length ? <SumLine label="Vale-mimo" value={plural(vouchers.length, 'vale', 'vales')} /> : null}
            <Text style={T.sub}>Também vão os serviços, os materiais, os custos fixos e os ajustes do seu espaço. As fotos do link não vão.</Text>
          </Card>
        </Section>
        {!exportSupported ? (
          <Card>
            <Text style={T.sub}>Para baixar a planilha, abra o Me Mimei pelo navegador.</Text>
          </Card>
        ) : cloud ? (
          <View style={{ gap: 10 }}>
            {partial ? (
              <Text style={T.sub}>Não deu para falar com a nuvem agora. A planilha sai com o que está neste aparelho, sem os ajustes do link e os pedidos de horário especial.</Text>
            ) : null}
            <Button icon="download" label="Baixar planilha" onPress={() => save('download')} />
            {shares ? <Button kind="secondary" icon="send" label="Enviar para outro lugar" onPress={() => save('share')} /> : null}
            {msg ? <Text accessibilityRole="alert" style={[T.sub, msg.bad ? { color: C.bad.fg } : null]}>{msg.text}</Text> : null}
          </View>
        ) : (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <ActivityIndicator color={C.lip} />
            <Text style={T.sub}>Conferindo a nuvem…</Text>
          </View>
        )}
        <Text style={T.sub}>A planilha tem telefone, alergias e outros dados das suas clientes. Guarde num lugar só seu e não mande para grupos.</Text>
      </View>
    </Page>
  );
}
