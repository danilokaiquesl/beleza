import 'react-native-url-polyfill/auto';

import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';

// Endereço e chave PÚBLICA (publishable) do projeto "projetobeleza" no Supabase.
// A chave pública é feita para ir dentro do app: quem protege os dados é a RLS
// do banco. NUNCA coloque a chave secreta (secret / service_role) aqui.
// Um .env (veja .env.example) troca o projeto; EXPO_PUBLIC_SUPABASE_URL=off
// roda só no aparelho, sem login.
const DEFAULT_URL = 'https://jcrizzfkfhkkkypicgdw.supabase.co';
const DEFAULT_KEY = 'sb_publishable_UOGpowHVZCYMNY1-MrOrzQ_vcupXow4';

const envUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
const url = envUrl === 'off' ? '' : (envUrl || DEFAULT_URL).replace(/\/rest\/v1\/?$/, '').replace(/\/$/, '');
const key = process.env.EXPO_PUBLIC_SUPABASE_KEY || DEFAULT_KEY;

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
