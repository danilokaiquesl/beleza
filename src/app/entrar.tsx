import { useState } from 'react';
import { Animated, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { authMessage, passkeyCancelled, passwordProblem, type LoginOptions } from '@/domain/login';
import { clearReturnError, lastReturnError, sendPasswordReset, signInWithEmail, signInWithProvider, signUpWithEmail, type Provider } from '@/lib/auth';
import { signInWithPasskey } from '@/lib/passkey';
import { useFreshLoginOptions } from '@/store/useLoginOptions';
import { usePrefs } from '@/store/usePrefs';
import { Brand, Icon, Mark, Wordmark } from '@/ui/Icon';
import { Button, Collapse, Field, Segmented, Tap } from '@/ui/kit';
import { TextLink } from '@/ui/Legal';
import { useDesktop } from '@/ui/desktop';
import { useToggleAnim } from '@/ui/motion';
import { Text } from '@/ui/Text';
import { C, F, MAX_W, R, T } from '@/ui/theme';

type Mode = 'entrar' | 'criar';

export default function Entrar() {
  const [mode, setMode] = useState<Mode>('entrar');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(lastReturnError);
  const [notice, setNotice] = useState<string | null>(null);

  const [fromEmail, setFromEmail] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const options = useFreshLoginOptions();
  const passkeyHere = usePrefs((p) => p.passkeyHere);
  // sem nenhum outro jeito de entrar, o e-mail já fica aberto
  const others = options.google || options.apple || options.passkey;
  const open = expanded || !others;
  const turn = useToggleAnim(open);

  const emailOk = /^\S+@\S+\.\S+$/.test(email.trim());

  async function go(what: string, fn: () => Promise<void>) {
    setBusy(what);
    setFromEmail(what === 'email' || what === 'reset');
    setError(null);
    clearReturnError();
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
      const problem = passwordProblem(password);
      if (problem) throw new Error(problem);
      const mustConfirm = await signUpWithEmail(email, password);
      if (mustConfirm) setNotice(`Enviamos um link para ${email.trim()}. Abra o e-mail neste aparelho para ativar a conta.`);
    });

  const forgot = () =>
    go('reset', async () => {
      if (!emailOk) throw new Error('Digite seu e-mail acima para receber o link.');
      await sendPasswordReset(email);
      setNotice('Se esse e-mail tiver conta, enviamos um link para entrar. Depois troque a senha em Ajustes > Trocar senha.');
    });

  const digital = () =>
    go('digital', async () => {
      try {
        await signInWithPasskey();
      } catch (e) {
        if (!passkeyCancelled(e)) throw e;
        setNotice(passkeyHere ? 'Sem problema. Tente de novo ou entre de outro jeito.' : 'Ainda não ativou neste aparelho? Entre de outro jeito e ative em Ajustes e conta.');
      }
    });

  const desktop = useDesktop();
  const passkeyButton = (
    <Button
      kind={passkeyHere ? 'primary' : 'secondary'}
      icon="finger"
      label={busy === 'digital' ? 'Confirmando…' : 'Entrar com digital ou rosto'}
      onPress={digital}
      disabled={!!busy}
    />
  );

  // o recado aparece perto de onde ela tocou: no celular pequeno, o topo já rolou para fora
  const messages =
    error || notice ? (
      <Text accessibilityRole="alert" style={[s.msg, error ? { backgroundColor: C.bad.bg, color: C.bad.fg } : { backgroundColor: C.ok.bg, color: C.ok.fg }]}>{error ?? notice}</Text>
    ) : null;

  return (
    <SafeAreaView style={[s.root, desktop && { flexDirection: 'row' }]}>
      {desktop ? (
        <View style={s.cover}>
          <View style={s.coverMark}>
            <Mark width={620} color={C.wine2} />
          </View>
          <Text style={s.coverT}>Seu espaço inteiro numa tela só.</Text>
          <Text style={s.coverP}>Agenda, clientes e dinheiro. O que você marca no celular aparece aqui, e o que marca aqui aparece no celular.</Text>
        </View>
      ) : null}
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled">
          <View style={s.col}>
            <View style={s.brand}>
              <Wordmark width={open ? 170 : 230} blink />
              <Collapse open={!open}>
                <Text style={[T.sub, { textAlign: 'center' }]}>Agenda, clientes e dinheiro do seu espaço, num lugar só.</Text>
              </Collapse>
            </View>

            {fromEmail ? null : messages}

            <View style={{ gap: 10 }}>
              {options.passkey && passkeyHere ? passkeyButton : null}
              {options.google ? (
                <BrandButton brand="google" label={busy === 'google' ? 'Abrindo o Google…' : 'Continuar com o Google'} onPress={() => provider('google')} disabled={!!busy} />
              ) : null}
              {options.apple ? (
                <BrandButton brand="apple" label={busy === 'apple' ? 'Abrindo a Apple…' : 'Continuar com a Apple'} onPress={() => provider('apple')} disabled={!!busy} />
              ) : null}
              {options.passkey && !passkeyHere ? passkeyButton : null}

              {others ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ expanded: open }}
                  aria-expanded={open}
                  onPress={() => setExpanded(!open)}
                  style={({ pressed }) => [s.email, pressed && { backgroundColor: C.press }]}
                >
                  <Icon name="mail" size={20} />
                  <Text style={s.emailT}>Entrar com e-mail</Text>
                  <Animated.View style={{ transform: [{ rotate: turn.interpolate({ inputRange: [0, 1], outputRange: ['90deg', '-90deg'] }) }] }}>
                    <Icon name="chev" size={18} color={C.muted} />
                  </Animated.View>
                </Pressable>
              ) : null}

              <Collapse open={open}>
                {/* a folga dos lados deixa a borda de foco dos campos aparecer inteira */}
                <View style={{ gap: 14, paddingTop: 6, paddingHorizontal: 2, paddingBottom: 2 }}>
                  <Segmented<Mode>
                    value={mode}
                    onChange={(m) => {
                      setMode(m);
                      setError(null);
                      setNotice(null);
                    }}
                    options={[
                      { value: 'entrar', label: 'Já tenho conta' },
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
                  {fromEmail ? messages : null}
                  <Button
                    label={busy === 'email' ? 'Um momento…' : mode === 'entrar' ? 'Entrar' : 'Criar conta'}
                    onPress={submit}
                    disabled={!!busy || !email || !password}
                  />
                  {mode === 'entrar' ? (
                    <Pressable accessibilityRole="button" onPress={forgot} disabled={!!busy} style={s.forgot}>
                      <Text style={s.link}>{busy === 'reset' ? 'Enviando…' : 'Esqueci a senha'}</Text>
                    </Pressable>
                  ) : null}
                </View>
              </Collapse>
            </View>

            <Text style={[T.sub, { textAlign: 'center', fontSize: 12 }]}>
              {others && !open ? `Primeira vez? ${newAccountHint(options)}\n` : ''}
              Ao continuar você concorda com os <TextLink href="/termos">Termos de Uso</TextLink> e a{' '}
              <TextLink href="/privacidade">Política de Privacidade</TextLink> do Me Mimei.
            </Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function newAccountHint({ google, apple }: LoginOptions): string {
  const who = google && apple ? 'O Google ou a Apple já criam' : google ? 'O Google já cria' : apple ? 'A Apple já cria' : 'O e-mail já cria';
  return `${who} a sua conta.`;
}

/** Botão claro nos dois temas: as marcas pedem o logo nas cores próprias sobre branco. */
function BrandButton({ brand, label, onPress, disabled }: { brand: 'google' | 'apple'; label: string; onPress: () => void; disabled: boolean }) {
  return (
    <Tap accessibilityRole="button" accessibilityState={{ disabled }} onPress={onPress} disabled={disabled} scaleTo={0.96} style={[s.brandB, disabled ? { opacity: 0.4 } : {}]}>
      <Brand name={brand} size={20} />
      <Text style={s.brandT}>{label}</Text>
    </Tap>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg },
  scroll: { flexGrow: 1, justifyContent: 'center', padding: 24 },
  col: { width: '100%', maxWidth: MAX_W - 160, alignSelf: 'center', gap: 24 },
  cover: { flex: 1, backgroundColor: C.wine, justifyContent: 'flex-end', gap: 14, padding: 56, overflow: 'hidden' },
  coverMark: { position: 'absolute', left: -60, top: -40 },
  coverT: { fontFamily: F.title, fontSize: 46, lineHeight: 50, letterSpacing: -1.4, color: C.onWine, maxWidth: 460 },
  coverP: { fontSize: 17, lineHeight: 26, color: C.onWine2, maxWidth: 440 },
  brand: { alignItems: 'center', gap: 14, marginBottom: 8 },
  brandB: { minHeight: 50, paddingHorizontal: 18, borderRadius: R.btn, borderWidth: 1, borderColor: '#747775', backgroundColor: '#FFFFFF', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  brandT: { fontSize: 15.5, fontWeight: '600', color: '#1F1F1F' },
  email: { minHeight: 50, borderRadius: R.btn, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  emailT: { fontSize: 15.5, fontWeight: '600', color: C.ink },
  forgot: { minHeight: 44, justifyContent: 'center', alignSelf: 'center' },
  msg: { fontSize: 14, lineHeight: 19, padding: 12, borderRadius: R.card, overflow: 'hidden' },
  link: { fontSize: 14, fontWeight: '500', color: C.ink2, textDecorationLine: 'underline' },
});
