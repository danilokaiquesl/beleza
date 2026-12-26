import { useFonts } from 'expo-font';
import { router, usePathname } from 'expo-router';
import { Stack } from 'expo-router/stack';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, View } from 'react-native';

import { needsOnboarding } from '@/domain/onboarding';
import { openedOnPanel, rememberPanel, takePanel } from '@/lib/panelScreen';
import { supabaseConfigured } from '@/lib/supabase';
import { useMimo } from '@/store/useMimo';
import { useWelcome } from '@/store/usePrefs';
import { retrySignIn, startAccount, useAccount } from '@/sync/engine';
import { APP_FONTS } from '@/ui/fonts';
import { MarkLogo, Icon } from '@/ui/Icon';
import { DeskHeader } from '@/ui/DeskHeader';
import { Dense, useDesktop } from '@/ui/desktop';
import { Button } from '@/ui/kit';
import { Intro } from '@/ui/Intro';
import { NoticeHost } from '@/ui/NoticeHost';
import { Sidebar } from '@/ui/Sidebar';
import { ToastHost } from '@/ui/Toast';
import { hasSidebar } from '@/ui/tabs';
import { Text } from '@/ui/Text';
import { C, F, isDark, onPublicPage, T } from '@/ui/theme';

SplashScreen.preventAutoHideAsync();

startAccount();

/** Os dados salvos no aparelho já foram lidos? Antes disso, tudo parece conta nova. */
function useHydrated() {
  const [done, setDone] = useState(() => useMimo.persist.hasHydrated());
  useEffect(() => useMimo.persist.onFinishHydration(() => setDone(true)), []);
  return done;
}

export default function RootLayout() {
  const ready = useAccount((a) => a.ready);
  const session = useAccount((a) => a.session);
  const firstSync = useAccount((a) => a.firstSync);
  const known = useAccount((a) => a.known);
  const status = useAccount((a) => a.status);
  const hydrated = useHydrated();
  const blank = useMimo((s) => needsOnboarding(s.settings));
  const welcoming = useWelcome((s) => s.open);
  // sem Supabase configurado o app roda só no aparelho, sem login
  const signedIn = !supabaseConfigured || !!session;
  const starting = blank || welcoming;
  // a tela de quem não pode ver a que pediu. Sem isto, o roteador escolhe a primeira página
  // aberta a todos, e quem entrava numa conta caía nos Termos de Uso
  const home = !signedIn ? 'entrar' : starting ? 'comecar' : '(tabs)';
  // conta em branco no aparelho: antes dos primeiros passos, confere se ela já existe na nuvem
  const checking = signedIn && blank && supabaseConfigured && !known;
  const stuck = checking && !firstSync && (status === 'offline' || status === 'error');
  // uma vez por abertura do app; a cliente que abre um link não vê
  const [intro, setIntro] = useState(!onPublicPage());
  const [fontsLoaded, fontError] = useFonts(APP_FONTS);
  const allReady = ready && hydrated && (fontsLoaded || !!fontError);

  // tamanhos de computador só nas telas dela, que têm o menu ao lado
  const desktop = useDesktop();
  const path = usePathname();
  const dense = desktop && signedIn && !starting && hasSidebar(path);

  // abriu o endereço do painel numa TV sem login: depois de entrar, volta para ele
  const inApp = allReady && signedIn && !starting && !firstSync;
  useEffect(() => {
    if (allReady && !signedIn && openedOnPanel) rememberPanel();
    if (inApp && takePanel()) router.replace('/painel');
  }, [allReady, signedIn, inApp]);

  useEffect(() => {
    if (allReady) SplashScreen.hideAsync();
  }, [allReady]);

  if (!allReady) return null;

  return (
    <Dense.Provider value={dense}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <View style={s.shell}>
        {signedIn && !starting ? <Sidebar /> : null}
        <View style={s.main}>
          <Stack
            screenOptions={({ navigation }) => ({
              ...(desktop
                ? {
                    header: ({ back, options, navigation: nav }) => <DeskHeader options={options} onBack={back ? nav.goBack : undefined} />,
                  }
                : {}),
              // na web a seta é sempre nossa: a da pilha é um PNG, que sumia em alguns aparelhos.
              // Só ao tocar dá para saber se há para onde voltar (página aberta direto vai ao início)
              ...(Platform.OS === 'web' || !navigation.canGoBack()
                ? { headerLeft: () => <Arrow onPress={() => (navigation.canGoBack() ? navigation.goBack() : router.replace('/'))} /> }
                : {}),
              headerTintColor: C.ink,
              headerStyle: { backgroundColor: C.bg },
              headerShadowVisible: false,
              headerTitleStyle: { fontFamily: F.title, fontSize: 19 },
              headerBackButtonDisplayMode: 'minimal',
              contentStyle: { backgroundColor: desktop ? C.ground : C.bg },
            })}
          >
            <Stack.Protected guard={!signedIn} redirectTo={home}>
              <Stack.Screen name="entrar" options={{ headerShown: false }} />
            </Stack.Protected>
            <Stack.Protected guard={signedIn && starting} redirectTo={home}>
              <Stack.Screen name="comecar" options={{ headerShown: false, title: 'Bem-vinda' }} />
            </Stack.Protected>
            <Stack.Protected guard={signedIn && !starting} redirectTo={home}>
              <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
              <Stack.Screen name="novo-horario" options={{ title: 'Novo horário', presentation: 'modal' }} />
              <Stack.Screen name="ja-atendi" options={{ title: 'Atendi sem marcar', presentation: 'modal' }} />
              <Stack.Screen name="acertar" options={{ title: 'Como foi', presentation: 'modal' }} />
              <Stack.Screen name="nao-veio" options={{ title: 'Não veio ou remarcou', presentation: 'modal' }} />
              <Stack.Screen name="atendimento/[id]" options={{ title: 'Atendimento' }} />
              <Stack.Screen name="pedido/[id]" options={{ title: 'Horário especial' }} />
              <Stack.Screen name="painel" options={{ headerShown: false, title: 'Painel de atendimento' }} />
              <Stack.Screen name="painel-link" options={{ title: 'Painel de atendimento' }} />
              <Stack.Screen name="cliente/[id]" options={{ title: 'Cliente' }} />
              <Stack.Screen name="cliente/editar" options={{ title: 'Cliente', presentation: 'modal' }} />
              <Stack.Screen name="cliente/importar" options={{ title: 'Importar contatos' }} />
              <Stack.Screen name="servicos/index" options={{ title: 'Serviços' }} />
              <Stack.Screen name="servicos/[id]" options={{ title: 'Serviço', presentation: 'modal' }} />
              <Stack.Screen name="lancamento" options={{ title: 'Novo lançamento', presentation: 'modal' }} />
              <Stack.Screen name="custos" options={{ title: 'Custos fixos' }} />
              <Stack.Screen name="horarios" options={{ title: 'Dias e horários' }} />
              <Stack.Screen name="estoque/index" options={{ title: 'Materiais e estoque' }} />
              <Stack.Screen name="estoque/[id]" options={{ title: 'Material', presentation: 'modal' }} />
              <Stack.Screen name="ajustes" options={{ title: 'Ajustes e conta' }} />
              <Stack.Screen name="espaco" options={{ title: 'Seu espaço' }} />
              <Stack.Screen name="sinal" options={{ title: 'Sinal e cancelamento' }} />
              <Stack.Screen name="senha" options={{ title: 'Trocar senha' }} />
              <Stack.Screen name="exportar" options={{ title: 'Exportar meus dados' }} />
              <Stack.Screen name="excluir-conta" options={{ title: 'Excluir minha conta' }} />
              <Stack.Screen name="mensagens" options={{ title: 'Mensagens' }} />
              <Stack.Screen name="link" options={{ title: 'Meu link de agendamento' }} />
              <Stack.Screen name="pagina" options={{ title: 'Minha página' }} />
              <Stack.Screen name="google-agenda" options={{ title: 'Ver no Google Agenda' }} />
              <Stack.Screen name="criar/horarios" options={{ title: 'Horários da semana' }} />
              <Stack.Screen name="criar/precos" options={{ title: 'Tabela de preços' }} />
              <Stack.Screen name="criar/antes-depois" options={{ title: 'Antes e depois' }} />
              <Stack.Screen name="criar/vale" options={{ title: 'Story do Vale-mimo' }} />
              <Stack.Screen name="avisos" options={{ title: 'Avisos' }} />
              <Stack.Screen name="vales/index" options={{ title: 'Vale-mimo' }} />
              <Stack.Screen name="vales/novo" options={{ title: 'Novo Vale-mimo', presentation: 'modal' }} />
              <Stack.Screen name="vales/[id]" options={{ title: 'Vale-mimo' }} />
              <Stack.Screen name="cupons/index" options={{ title: 'Cupons de desconto' }} />
              <Stack.Screen name="cupons/[id]" options={{ title: 'Cupom' }} />
              <Stack.Screen name="fidelidade" options={{ title: 'Cartão fidelidade' }} />
              <Stack.Screen name="relatorio" options={{ title: 'Relatório do mês' }} />
              <Stack.Screen name="fotos" options={{ title: 'Fotos do seu trabalho' }} />
              <Stack.Screen name="feedback" options={{ title: 'Enviar feedback' }} />
              <Stack.Screen name="feedbacks" options={{ title: 'Feedbacks recebidos' }} />
            </Stack.Protected>
            {/* páginas da cliente e textos legais: abrem com ou sem login */}
            <Stack.Screen name="agendar/[slug]" options={{ headerShown: false, title: 'Agendar' }} />
            <Stack.Screen name="meu-horario/[id]" options={{ headerShown: false, title: 'Seu horário' }} />
            <Stack.Screen name="vale/[id]" options={{ headerShown: false, title: 'Um mimo para você' }} />
            <Stack.Screen name="termos" options={{ title: 'Termos de Uso' }} />
            <Stack.Screen name="privacidade" options={{ title: 'Política de Privacidade' }} />
          </Stack>
        </View>
      </View>
      {(firstSync && signedIn) || (checking && !onPublicPage()) ? (
        <View style={s.overlay}>
          <MarkLogo width={64} />
          {stuck ? (
            <>
              <Text style={[T.body, { textAlign: 'center', maxWidth: 300 }]}>Não deu para buscar seus dados. Confira a internet e tente de novo.</Text>
              <Button label="Tentar de novo" onPress={retrySignIn} />
            </>
          ) : (
            <>
              <ActivityIndicator color={C.lip} />
              <Text style={T.sub}>Preparando seus dados…</Text>
            </>
          )}
        </View>
      ) : null}
      <NoticeHost />
      <ToastHost />
      {intro ? <Intro onDone={() => setIntro(false)} /> : null}
    </Dense.Provider>
  );
}

function Arrow({ onPress }: { onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel="Voltar" onPress={onPress} style={s.arrow}>
      <Icon name="back" size={24} />
    </Pressable>
  );
}

const s = StyleSheet.create({
  shell: { flex: 1, flexDirection: 'row' },
  main: { flex: 1, minWidth: 0 },
  arrow: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  overlay: { ...StyleSheet.absoluteFill, backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center', gap: 16 },
});
