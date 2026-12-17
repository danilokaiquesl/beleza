import { Stack } from 'expo-router/stack';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';

import { C } from '@/ui/theme';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  useEffect(() => {
    SplashScreen.hideAsync();
  }, []);
  return (
    <>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerTintColor: C.ink,
          headerStyle: { backgroundColor: C.bg },
          headerShadowVisible: false,
          headerTitleStyle: { fontWeight: '600', fontSize: 17 },
          headerBackButtonDisplayMode: 'minimal',
          contentStyle: { backgroundColor: C.bg },
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="novo-horario" options={{ title: 'Novo horário', presentation: 'modal' }} />
        <Stack.Screen name="atendimento/[id]" options={{ title: 'Atendimento' }} />
        <Stack.Screen name="cliente/[id]" options={{ title: 'Cliente' }} />
        <Stack.Screen name="cliente/editar" options={{ title: 'Cliente', presentation: 'modal' }} />
        <Stack.Screen name="servicos/index" options={{ title: 'Serviços' }} />
        <Stack.Screen name="servicos/[id]" options={{ title: 'Serviço', presentation: 'modal' }} />
        <Stack.Screen name="lancamento" options={{ title: 'Novo lançamento', presentation: 'modal' }} />
        <Stack.Screen name="custos" options={{ title: 'Custos fixos' }} />
        <Stack.Screen name="ajustes" options={{ title: 'Ajustes e conta' }} />
      </Stack>
    </>
  );
}
