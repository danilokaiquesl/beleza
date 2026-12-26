import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { subscribePush } from '@/lib/push';
import { enableNotify } from '@/lib/webNotify';
import { usePrefs } from '@/store/usePrefs';

import { isDesktop } from './desktop';
import { Icon } from './Icon';
import { Button, Card, IconBox } from './kit';
import { Text } from './Text';
import { C, T } from './theme';
import { toast } from './Toast';

/** Convite no Hoje para receber os pedidos com o app fechado. Quem chama decide com usePushInvite. */
export function PushInvite() {
  const set = usePrefs((s) => s.set);
  const [busy, setBusy] = useState(false);
  const turnOn = async () => {
    setBusy(true);
    const ok = await enableNotify().catch(() => false);
    if (ok) await subscribePush();
    toast(ok ? `Avisos ligados neste ${isDesktop() ? 'computador' : 'celular'}` : 'Para ligar depois, toque no sino');
    setBusy(false);
    set(ok ? { notify: true, pushInviteSeen: true } : { pushInviteSeen: true });
  };
  return (
    <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingRight: 6 }}>
      <IconBox name="bell" />
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Text style={{ fontSize: 15.5, fontWeight: '600', color: C.ink }}>Pedido novo, na hora</Text>
        <Text style={T.sub}>Avisa mesmo com o app fechado.</Text>
      </View>
      <Button small label={busy ? 'Ligando…' : 'Ligar'} disabled={busy} onPress={turnOn} />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Dispensar o convite para ligar os avisos"
        onPress={() => {
          set({ pushInviteSeen: true });
          toast('Para ligar depois, toque no sino');
        }}
        style={{ width: 36, height: 44, alignItems: 'center', justifyContent: 'center' }}
      >
        <Icon name="x" size={18} color={C.muted} />
      </Pressable>
    </Card>
  );
}
