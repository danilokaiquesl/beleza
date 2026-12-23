import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { authMessage, sendPasswordReset, signInWithEmail, signInWithProvider, signUpWithEmail, type Provider } from '@/lib/auth';
import { EyeLogo } from '@/ui/Icon';
import { Button, Field, Segmented } from '@/ui/kit';
import { Text } from '@/ui/Text';
import { C, F, MAX_W, R, T } from '@/ui/theme';

type Mode = 'entrar' | 'criar';

export default function Entrar() {
  const [mode, setMode] = useState<Mode>('entrar');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const emailOk = /^\S+@\S+\.\S+$/.test(email.trim());

  async function go(what: string, fn: () => Promise<void>) {
    setBusy(what);
    setError(null);
    setNotice(null);
    try {
      await fn();
    } catch (e) {
      setError(authMessage(e));
    } finally {
      setBusy(null);
    }
  }

  const provider = (p: Provider) => go(p, () => signInWithProvider(p));

  const submit = () =>
    go('email', async () => {
      if (!emailOk) throw new Error('Digite um e-mail válido.');
      if (mode === 'entrar') return signInWithEmail(email, password);
      if (password.length < 8) throw new Error('A senha precisa ter pelo menos 8 caracteres.');
      const mustConfirm = await signUpWithEmail(email, password);
      if (mustConfirm) setNotice(`Enviamos um link para ${email.trim()}. Abra o e-mail neste aparelho para ativar a conta.`);
    });

  const forgot = () =>
    go('reset', async () => {
      if (!emailOk) throw new Error('Digite seu e-mail acima para receber o link.');
      await sendPasswordReset(email);
      setNotice('Se esse e-mail tiver conta, enviamos um link para entrar. Depois troque a senha em Ajustes e conta.');
    });

  return (
    <SafeAreaView style={s.root}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled">
          <View style={s.col}>
            <View style={s.brand}>
              <EyeLogo width={84} blink />
              <Text style={s.name}>mimo</Text>
              <Text style={[T.sub, { textAlign: 'center' }]}>Agenda, clientes e dinheiro do seu espaço, num lugar só.</Text>
            </View>

            <View style={{ gap: 10 }}>
              <Button kind="secondary" label={busy === 'google' ? 'Abrindo o Google…' : 'Continuar com Google'} onPress={() => provider('google')} disabled={!!busy} />
              {Platform.OS !== 'android' ? (
                <Button kind="secondary" label={busy === 'apple' ? 'Abrindo a Apple…' : 'Continuar com Apple'} onPress={() => provider('apple')} disabled={!!busy} />
              ) : null}
            </View>

            <View style={s.or}>
              <View style={s.line} />
              <Text style={T.sub}>ou com e-mail</Text>
              <View style={s.line} />
            </View>

            <View style={{ gap: 14 }}>
              <Segmented<Mode>
                value={mode}
                onChange={(m) => {
                  setMode(m);
                  setError(null);
                  setNotice(null);
                }}
                options={[
                  { value: 'entrar', label: 'Entrar' },
                  { value: 'criar', label: 'Criar conta' },
                ]}
              />
              <Field label="E-mail" value={email} onChangeText={setEmail} autoCapitalize="none" autoComplete="email" keyboardType="email-address" textContentType="emailAddress" placeholder="voce@email.com" />
              <Field
                label="Senha"
                value={password}
                onChangeText={setPassword}
                secureTextEntry
                autoComplete={mode === 'criar' ? 'new-password' : 'current-password'}
                textContentType={mode === 'criar' ? 'newPassword' : 'password'}
                hint={mode === 'criar' ? 'Pelo menos 8 caracteres.' : undefined}
                onSubmitEditing={submit}
              />

              {error ? <Text style={[s.msg, { backgroundColor: C.bad.bg, color: C.bad.fg }]}>{error}</Text> : null}
              {notice ? <Text style={[s.msg, { backgroundColor: C.ok.bg, color: C.ok.fg }]}>{notice}</Text> : null}

              <Button
                label={busy === 'email' ? 'Um momento…' : mode === 'entrar' ? 'Entrar' : 'Criar conta'}
                onPress={submit}
                disabled={!!busy || !email || !password}
              />
              {mode === 'entrar' ? (
                <Pressable onPress={forgot} disabled={!!busy} hitSlop={8} style={{ alignSelf: 'center' }}>
                  <Text style={s.link}>{busy === 'reset' ? 'Enviando…' : 'Esqueci a senha'}</Text>
                </Pressable>
              ) : null}
            </View>

            <Text style={[T.sub, { textAlign: 'center', fontSize: 12 }]}>
              Ao continuar você concorda com os Termos de uso e a Política de privacidade do Mimo.
            </Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg },
  scroll: { flexGrow: 1, justifyContent: 'center', padding: 24 },
  col: { width: '100%', maxWidth: MAX_W - 160, alignSelf: 'center', gap: 24 },
  brand: { alignItems: 'center', gap: 8, marginBottom: 8 },
  name: { fontFamily: F.brand, fontSize: 38, lineHeight: 46, letterSpacing: -1.6, color: C.ink },
  or: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  line: { flex: 1, height: 1, backgroundColor: C.line },
  msg: { fontSize: 14, lineHeight: 19, padding: 12, borderRadius: R.card, overflow: 'hidden' },
  link: { fontSize: 14, fontWeight: '500', color: C.ink2, textDecorationLine: 'underline' },
});
