import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { authMessage, passwordProblem } from '@/domain/login';
import { changePassword } from '@/lib/auth';
import { useAccount } from '@/sync/engine';
import { Button, Field, Page } from '@/ui/kit';
import { Text } from '@/ui/Text';
import { toast } from '@/ui/Toast';
import { C, T } from '@/ui/theme';

// Ajustes > Conta > Trocar senha.

export default function Senha() {
  const email = useAccount((a) => a.session?.user.email);
  const [pw, setPw] = useState('');
  const [again, setAgain] = useState('');
  const [show, setShow] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const short = passwordProblem(pw);
  const differ = !!again && again !== pw;

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      await changePassword(pw);
    } catch (e) {
      setSaving(false);
      return setError(authMessage(e));
    }
    toast('Senha trocada');
    if (router.canGoBack()) router.back();
    else router.replace('/ajustes');
  };

  return (
    <Page draft footer={<Button label={saving ? 'Salvando…' : 'Salvar nova senha'} onPress={save} disabled={saving || !!short || pw !== again} />}>
      <View style={{ gap: 14 }}>
        {email ? <Text style={T.sub}>Conta {email}</Text> : null}
        <Field
          label="Nova senha"
          value={pw}
          onChangeText={setPw}
          secureTextEntry={!show}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="new-password"
          textContentType="newPassword"
          error={pw && short ? short : undefined}
          hint="Pelo menos 8 caracteres."
        />
        <Field
          label="Repita a nova senha"
          value={again}
          onChangeText={setAgain}
          secureTextEntry={!show}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="new-password"
          textContentType="newPassword"
          error={differ ? 'As duas senhas estão diferentes.' : undefined}
        />
        <Button kind="ghost" small label={show ? 'Esconder senha' : 'Mostrar senha'} onPress={() => setShow(!show)} />
      </View>
      {error ? <Text accessibilityRole="alert" style={[T.sub, { color: C.bad.fg, marginTop: 12 }]}>{error}</Text> : null}
    </Page>
  );
}
