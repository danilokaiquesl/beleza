import 'react-native-url-polyfill/auto';

import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';

import { DEFAULT_SUPABASE_URL as DEFAULT_URL, DEFAULT_SUPABASE_KEY as DEFAULT_KEY } from './supabaseDefaults';

// Um .env (veja .env.example) troca o projeto; EXPO_PUBLIC_SUPABASE_URL=off
// roda só no aparelho, sem login.
const envUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
const url = envUrl === 'off' ? '' : (envUrl || DEFAULT_URL).replace(/\/rest\/v1\/?$/, '').replace(/\/$/, '');
const key = process.env.EXPO_PUBLIC_SUPABASE_KEY || DEFAULT_KEY;

export const supabaseConfigured = Boolean(url && key);

/** O que está ligado em Authentication no painel do Supabase (resposta pública). */
export async function fetchAuthSettings(): Promise<unknown> {
  const res = await fetch(`${url}/auth/v1/settings`, { headers: { apikey: key } });
  if (!res.ok) throw new Error(`settings ${res.status}`);
  return res.json();
}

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
