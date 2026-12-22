import { BodoniModa_500Medium, BodoniModa_500Medium_Italic, useFonts } from '@expo-google-fonts/bodoni-moda';
import { Stack } from 'expo-router/stack';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { supabaseConfigured } from '@/lib/supabase';
import { startAccount, useAccount } from '@/sync/engine';
import { EyeLogo } from '@/ui/Icon';
import { MimoIntro } from '@/ui/MimoIntro';
import { ToastHost } from '@/ui/Toast';
import { C, F, T } from '@/ui/theme';

SplashScreen.preventAutoHideAsync();

startAccount();

export default function RootLayout() {
  const ready = useAccount((a) => a.ready);
  const session = useAccount((a) => a.session);
  const firstSync = useAccount((a) => a.firstSync);
  // sem Supabase configurado o app roda só no aparelho, sem login
  const signedIn = !supabaseConfigured || !!session;
  // abertura "Me mimei" → "Meu mimo", uma vez por abertura do app
  const [intro, setIntro] = useState(true);
  // serifada dos títulos; se falhar, segue com a do sistema
  const [fontsLoaded, fontError] = useFonts({ BodoniModa_500Medium, BodoniModa_500Medium_Italic });
  const fontsReady = fontsLoaded || !!fontError;

  useEffect(() => {
    if (ready && fontsReady) SplashScreen.hideAsync();
  }, [ready, fontsReady]);

  if (!ready || !fontsReady) return null;

  return (
    <>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerTintColor: C.ink,
          headerStyle: { backgroundColor: C.bg },
          headerShadowVisible: false,
          headerTitleStyle: { fontFamily: F.serif, fontSize: 19 },
          headerBackButtonDisplayMode: 'minimal',
          contentStyle: { backgroundColor: C.bg },
        }}
      >
        <Stack.Protected guard={!signedIn}>
          <Stack.Screen name="entrar" options={{ headerShown: false }} />
        </Stack.Protected>
        <Stack.Protected guard={signedIn}>
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="novo-horario" options={{ title: 'Novo horário', presentation: 'modal' }} />
          <Stack.Screen name="ja-atendi" options={{ title: 'Já atendi', presentation: 'modal' }} />
          <Stack.Screen name="acertar" options={{ title: 'Como foi', presentation: 'modal' }} />
          <Stack.Screen name="nao-veio" options={{ title: 'Não veio ou remarcou', presentation: 'modal' }} />
          <Stack.Screen name="atendimento/[id]" options={{ title: 'Atendimento' }} />
          <Stack.Screen name="cliente/[id]" options={{ title: 'Cliente' }} />
          <Stack.Screen name="cliente/editar" options={{ title: 'Cliente', presentation: 'modal' }} />
          <Stack.Screen name="servicos/index" options={{ title: 'Serviços' }} />
          <Stack.Screen name="servicos/[id]" options={{ title: 'Serviço', presentation: 'modal' }} />
          <Stack.Screen name="lancamento" options={{ title: 'Novo lançamento', presentation: 'modal' }} />
          <Stack.Screen name="custos" options={{ title: 'Custos fixos' }} />
          <Stack.Screen name="horarios" options={{ title: 'Dias e horários' }} />
          <Stack.Screen name="estoque/index" options={{ title: 'Materiais e estoque' }} />
          <Stack.Screen name="estoque/[id]" options={{ title: 'Material', presentation: 'modal' }} />
          <Stack.Screen name="ajustes" options={{ title: 'Ajustes e conta' }} />
          <Stack.Screen name="mensagens" options={{ title: 'Mensagens' }} />
          <Stack.Screen name="link" options={{ title: 'Meu link de agendamento' }} />
          <Stack.Screen name="google-agenda" options={{ title: 'Ver no Google Agenda' }} />
          <Stack.Screen name="criar/horarios" options={{ title: 'Horários da semana' }} />
          <Stack.Screen name="criar/precos" options={{ title: 'Tabela de preços' }} />
          <Stack.Screen name="criar/antes-depois" options={{ title: 'Antes e depois' }} />
        </Stack.Protected>
        {/* link público da cliente: abre com ou sem login */}
        <Stack.Screen name="agendar/[slug]" options={{ headerShown: false, title: 'Agendar' }} />
      </Stack>
      {firstSync && signedIn ? (
        <View style={s.overlay}>
          <EyeLogo width={56} />
          <ActivityIndicator color={C.ink} />
          <Text style={T.sub}>Preparando seus dados…</Text>
        </View>
      ) : null}
      <ToastHost />
      {intro ? <MimoIntro onDone={() => setIntro(false)} /> : null}
    </>
  );
}

const s = StyleSheet.create({
  overlay: { ...StyleSheet.absoluteFill, backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center', gap: 16 },
});
