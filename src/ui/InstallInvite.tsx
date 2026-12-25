import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { INSTALL_STEPS } from '@/domain/install';
import { promptInstall, useInstallWay } from '@/lib/install';
import { usePrefs } from '@/store/usePrefs';

import { Icon, Mark, MarkLogo } from './Icon';
import { Button, Card, Sheet } from './kit';
import { Text } from './Text';
import { C, F, T } from './theme';
import { toast } from './Toast';

/** Convite para pôr o Me Mimei na tela inicial. Quem chama decide com useInstallInvite. */
export function InstallInvite() {
  const set = usePrefs((s) => s.set);
  const [open, setOpen] = useState(false);
  const later = () => {
    setOpen(false);
    set({ installSeen: true });
    toast('Para instalar depois, abra Ajustes');
  };
  return (
    <>
      <Card style={s.card}>
        <View style={s.icon}>
          <Mark width={25} color="#FFFFFF" />
        </View>
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <Text style={s.title}>Me Mimei à mão</Text>
          <Text style={T.sub}>Um ícone na sua tela inicial.</Text>
        </View>
        <Button small label="Instalar" onPress={() => setOpen(true)} />
        <Pressable accessibilityRole="button" accessibilityLabel="Dispensar o convite para instalar" onPress={later} style={s.x}>
          <Icon name="x" size={18} color={C.muted} />
        </Pressable>
      </Card>
      <InstallSheet visible={open} onClose={() => setOpen(false)} onLater={later} />
    </>
  );
}

const GAINS = ['Abre com um toque, sem procurar o endereço', 'Tela cheia, sem a barra do navegador', 'Não precisa de loja de aplicativos'];

/** Por que instalar e como: um botão onde o navegador deixa, passo a passo no resto. */
export function InstallSheet({ visible, onClose, onLater = onClose }: { visible: boolean; onClose: () => void; onLater?: () => void }) {
  const way = useInstallWay();
  const [busy, setBusy] = useState(false);
  const steps = way && way !== 'botao' ? INSTALL_STEPS[way] : null;

  const install = async () => {
    setBusy(true);
    try {
      const accepted = await promptInstall();
      onClose();
      if (accepted) toast('Instalando. O ícone já aparece na tela inicial');
    } catch {
      onClose();
      toast('Não deu para instalar agora. Tente pelo menu do navegador');
    } finally {
      setBusy(false);
    }
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(window.location.origin);
      toast('Endereço copiado');
    } catch {
      toast(window.location.host);
    }
  };

  return (
    <Sheet visible={visible} onClose={onClose} title="Me Mimei na tela inicial">
      <HomeScreen />
      <View style={{ gap: 8 }}>
        {GAINS.map((g) => (
          <View key={g} style={s.gain}>
            <Icon name="check" size={18} color={C.lipText} stroke={2.2} />
            <Text style={[T.body, { flex: 1 }]}>{g}</Text>
          </View>
        ))}
      </View>
      {steps ? (
        <View style={s.steps}>
          <Text accessibilityRole="header" style={s.title}>{way === 'fora' ? 'Primeiro, abra no navegador' : 'Como fazer'}</Text>
          {steps.map((x, i) => (
            <View key={x.text} style={s.step}>
              <View style={s.num}>
                <Text style={s.numT}>{i + 1}</Text>
              </View>
              <View style={{ flex: 1, gap: 1 }}>
                <Text style={T.body}>{x.text}</Text>
                {x.hint ? <Text style={T.sub}>{x.hint}</Text> : null}
              </View>
              {x.icon ? <Icon name={x.icon} size={22} color={C.lipText} /> : null}
            </View>
          ))}
          {way === 'safari' || way === 'iphone' ? <Text style={T.sub}>Depois, abra pelo ícone novo. Na primeira vez, ele pode pedir para você entrar na conta.</Text> : null}
        </View>
      ) : null}
      <View style={{ gap: 8 }}>
        {way === 'botao' || busy ? <Button label={busy ? 'Abrindo…' : 'Instalar'} onPress={install} disabled={busy} /> : null}
        {way === 'fora' ? <Button label="Copiar endereço" onPress={copy} /> : null}
        {steps && way !== 'fora' ? <Button label="Entendi" onPress={onClose} /> : null}
        <Button kind="ghost" label="Agora não" onPress={onLater} disabled={busy} />
      </View>
    </Sheet>
  );
}

/** Uma tela inicial de mentira, com o ícone do Me Mimei no meio dos outros. */
function HomeScreen() {
  const tile = (key: number) => (
    <View key={key} style={s.app}>
      <View style={[s.tile, { backgroundColor: C.wine2 }]} />
      <View style={s.nameBar} />
    </View>
  );
  return (
    <View aria-hidden style={s.scene}>
      <View style={s.row}>{[0, 1, 2, 3].map(tile)}</View>
      <View style={s.row}>
        {tile(4)}
        <View style={s.app}>
          <View style={[s.tile, s.ours]}>
            <MarkLogo width={34} color="#FFFFFF" />
          </View>
          <Text style={s.name} numberOfLines={1}>Me Mimei</Text>
        </View>
        {[6, 7].map(tile)}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12, paddingLeft: 14, paddingRight: 4 },
  // as cores do ícone de verdade, iguais no claro e no escuro
  icon: { width: 42, height: 42, borderRadius: 11, backgroundColor: '#CF1238', alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 15.5, fontWeight: '600', color: C.ink },
  x: { width: 40, height: 44, alignItems: 'center', justifyContent: 'center' },
  gain: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  steps: { gap: 14, backgroundColor: C.soft, borderRadius: 18, padding: 16 },
  step: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  num: { width: 28, height: 28, borderRadius: 14, backgroundColor: C.wine, alignItems: 'center', justifyContent: 'center' },
  numT: { fontFamily: F.title2, fontSize: 14, color: C.onWine },
  scene: { backgroundColor: C.wine, borderRadius: 18, paddingVertical: 18, paddingHorizontal: 12, gap: 14, overflow: 'hidden' },
  row: { flexDirection: 'row', justifyContent: 'space-evenly' },
  app: { width: 64, alignItems: 'center', gap: 6 },
  tile: { width: 50, height: 50, borderRadius: 13 },
  ours: { backgroundColor: '#CF1238', alignItems: 'center', justifyContent: 'center', boxShadow: '0 0 0 3px #FFC9C4' },
  name: { fontSize: 11.5, lineHeight: 14, fontWeight: '600', color: C.onWine },
  nameBar: { width: 32, height: 5, borderRadius: 3, marginTop: 4, backgroundColor: C.wine2 },
});
