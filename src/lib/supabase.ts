import 'react-native-url-polyfill/auto';

import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';

// Endereço e chave pública do projeto no Supabase (Project Settings > API).
// Ficam no arquivo .env (veja .env.example). A chave pública pode ir no app:
// quem protege os dados é a RLS do banco. NUNCA coloque a chave secreta aqui.
const url = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
const key = process.env.EXPO_PUBLIC_SUPABASE_KEY ?? '';

/** Sem .env o app funciona só no aparelho, sem login (modo de teste). */
export const supabaseConfigured = Boolean(url && key);

const isServer = Platform.OS === 'web' && typeof window === 'undefined';

export const supabase: SupabaseClient | null = supabaseConfigured
  ? createClient(url, key, {
      auth: {
        storage: isServer ? undefined : AsyncStorage,
        autoRefreshToken: true,
        persistSession: !isServer,
        flowType: 'pkce',
        // na web o Google/Apple voltam com ?code= na própria página
        detectSessionInUrl: Platform.OS === 'web',
      },
    })
  : null;

// No celular, só renova o login com o app aberto.
if (supabase && Platform.OS !== 'web') {
  AppState.addEventListener('change', (state) => {
    if (state === 'active') supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  });
}
