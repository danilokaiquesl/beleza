import { useState } from 'react';
import { View } from 'react-native';

import { authMessage, passkeyCancelled } from '@/domain/login';
import { registerPasskey } from '@/lib/passkey';
import { useFreshLoginOptions } from '@/store/useLoginOptions';
import { usePrefs } from '@/store/usePrefs';
import { useAccount } from '@/sync/engine';

import { Button, Card, IconBox } from './kit';
import { Text } from './Text';
import { C, T } from './theme';
import { toast } from './Toast';

/** Convite no Hoje para ativar a digital ou o rosto. Some quando ativa ou dispensa. */
export function PasskeyInvite() {
  const { passkey } = useFreshLoginOptions();
  const session = useAccount((a) => a.session);
  const { passkeyHere, passkeyInviteSeen, set } = usePrefs();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (!session || !passkey || passkeyHere || passkeyInviteSeen) return null;

  const activate = async () => {
    setBusy(true);
    setError(null);
    try {
      await registerPasskey();
      toast('Digital ou rosto ativado');
    } catch (e) {
      if (!passkeyCancelled(e)) setError(authMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card style={{ gap: 14 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <IconBox name="finger" />
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={{ fontSize: 15.5, fontWeight: '600', color: C.ink }}>Entre com a digital ou o rosto</Text>
          <Text style={T.sub}>Da próxima vez, sem digitar senha neste aparelho.</Text>
        </View>
      </View>
      {error ? <Text accessibilityRole="alert" style={[T.sub, { color: C.bad.fg }]}>{error}</Text> : null}
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Button small kind="secondary" label={busy ? 'Confirmando…' : 'Ativar'} onPress={activate} disabled={busy} />
        <Button small kind="ghost" label="Agora não" onPress={() => set({ passkeyInviteSeen: true })} disabled={busy} />
      </View>
    </Card>
  );
}
