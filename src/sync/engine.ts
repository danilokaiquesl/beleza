import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Session } from '@supabase/supabase-js';
import { randomUUID } from 'expo-crypto';
import * as Linking from 'expo-linking';
import { AppState, Platform } from 'react-native';
import { create } from 'zustand';

import { finishOAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import { freshData, useMimo } from '@/store/useMimo';

import { fetchAll as fetchRemote, pushChanges as pushRemote } from './remote';
import { fromRows, toSnapshot, type AppData, type Row, type Snapshot } from './rows';

const fetchAll = () => fetchRemote(supabase!);
const pushChanges = (prev: Snapshot, next: Snapshot) => pushRemote(supabase!, prev, next);

// Sincronização "primeiro no aparelho": tudo é gravado no celular na hora (funciona
// sem internet) e, com login, as mudanças vão para o Supabase alguns segundos depois.
// Guardamos uma foto (snapshot) do que já está no banco; a diferença entre ela e o
// estado atual é o que falta enviar. Na abertura do app trazemos o que mudou lá
// (outro aparelho, por exemplo). Se as duas pontas mudarem a mesma coisa, vale a
// última a chegar no banco.

export type SyncStatus = 'off' | 'idle' | 'syncing' | 'offline' | 'error';

interface AccountState {
  /** já sabemos se tem login (evita piscar a tela de entrar) */
  ready: boolean;
  session: Session | null;
  status: SyncStatus;
  lastSyncAt?: number;
  error?: string;
  /** primeira sincronização depois do login (trazendo ou enviando tudo) */
  firstSync: boolean;
}

export const useAccount = create<AccountState>()(() => ({
  ready: false,
  session: null,
  status: 'off',
  firstSync: false,
}));

interface Meta {
  userId: string;
  businessId: string;
  snapshot: Snapshot;
}

const META_KEY = 'mimo-sync-v1';

let meta: Meta | null = null;
let unsubStore: (() => void) | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;
let running: Promise<void> | null = null;
let again = false;

const set = useAccount.setState;

function currentData(): AppData {
  const s = useMimo.getState();
  return {
    settings: s.settings,
    services: s.services,
    clients: s.clients,
    appointments: s.appointments,
    transactions: s.transactions,
    fixedCosts: s.fixedCosts,
    stock: s.stock,
    stockMoves: s.stockMoves,
    blocks: s.blocks,
  };
}

async function loadMeta(): Promise<Meta | null> {
  try {
    const raw = await AsyncStorage.getItem(META_KEY);
    return raw ? (JSON.parse(raw) as Meta) : null;
  } catch {
    return null;
  }
}

async function saveMeta(m: Meta | null) {
  meta = m;
  if (m) await AsyncStorage.setItem(META_KEY, JSON.stringify(m));
  else await AsyncStorage.removeItem(META_KEY);
}

function waitHydration(): Promise<void> {
  if (useMimo.persist.hasHydrated()) return Promise.resolve();
  return new Promise((resolve) => {
    const off = useMimo.persist.onFinishHydration(() => {
      off();
      resolve();
    });
  });
}

function isNetworkError(e: unknown) {
  const msg = e instanceof Error ? e.message : String(e);
  return /network|fetch|failed to fetch|timeout|offline/i.test(msg);
}

function fail(e: unknown) {
  const msg = e instanceof Error ? e.message : typeof e === 'object' && e && 'message' in e ? String((e as { message: unknown }).message) : String(e);
  set({ status: isNetworkError(e) ? 'offline' : 'error', error: msg });
}

/** Troca os dados do aparelho pelos do banco, sem disparar um novo envio. */
async function applyRemote(m: Meta, raw: Record<string, Row[]>) {
  const data = fromRows(raw, useMimo.getState().settings);
  await saveMeta({ ...m, snapshot: toSnapshot(data, m.businessId, m.userId) });
  useMimo.setState(data);
}

// ------------------------------------------------------------ ciclo

/** Envia o que mudou no aparelho e depois traz o que mudou no banco. */
async function cycle(pull: boolean) {
  const m = meta;
  if (!m || !supabase) return;
  set({ status: 'syncing', error: undefined });
  try {
    const next = toSnapshot(currentData(), m.businessId, m.userId);
    await pushChanges(m.snapshot, next);
    await saveMeta({ ...m, snapshot: next });

    if (pull) {
      const before = useMimo.getState();
      const raw = await fetchAll();
      // se ela mexeu em algo enquanto baixava, envia primeiro e traz depois
      if (useMimo.getState() === before) await applyRemote(meta!, raw);
      else again = true;
    }
    set({ status: 'idle', lastSyncAt: Date.now() });
  } catch (e) {
    fail(e);
  }
}

function run(pull: boolean): Promise<void> {
  if (running) {
    again = true;
    return running;
  }
  running = (async () => {
    do {
      again = false;
      await cycle(pull);
    } while (again && useAccount.getState().status === 'idle');
  })().finally(() => {
    running = null;
  });
  return running;
}

/** Botão "Sincronizar agora" e volta do app para a frente. */
export function syncNow() {
  return run(true);
}

function schedulePush() {
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => run(false), 1500);
}

// ------------------------------------------------------------ login e saída

async function onSignedIn(session: Session) {
  if (!supabase) return;
  await waitHydration();
  const userId = session.user.id;
  if (!meta) meta = await loadMeta();

  if (!meta || meta.userId !== userId) {
    set({ firstSync: true, status: 'syncing', error: undefined });
    try {
      const { data, error } = await supabase.from('businesses').select('id').eq('owner_id', userId).limit(1);
      if (error) throw error;
      const existing = data?.[0]?.id as string | undefined;

      if (existing) {
        // já tem conta: o banco manda (ex.: entrou num celular novo)
        const m = { userId, businessId: existing, snapshot: {} };
        await applyRemote(m, await fetchAll());
      } else {
        // primeira vez: leva o que já está no aparelho para o banco.
        // Se o aparelho tinha dados de outra conta, começa do zero.
        if (meta && meta.userId !== userId) useMimo.setState(freshData());
        await saveMeta({ userId, businessId: randomUUID(), snapshot: {} });
        await pushChanges({}, toSnapshot(currentData(), meta!.businessId, userId));
        await saveMeta({ ...meta!, snapshot: toSnapshot(currentData(), meta!.businessId, userId) });
      }
      set({ status: 'idle', lastSyncAt: Date.now() });
    } catch (e) {
      // sem internet, por exemplo. Se o negócio já foi criado, as próximas
      // mudanças reenviam tudo (upsert); senão tenta de novo na próxima abertura.
      fail(e);
    }
    set({ firstSync: false });
  } else {
    run(true);
  }

  if (meta?.userId !== userId) return;
  unsubStore?.();
  unsubStore = useMimo.subscribe(schedulePush);
}

function onSignedOut() {
  unsubStore?.();
  unsubStore = null;
  if (timer) clearTimeout(timer);
  set({ status: 'off', lastSyncAt: undefined, error: undefined });
}

/** Sair: envia o que falta, apaga os dados deste aparelho e desloga. */
export async function signOutAndClear() {
  if (meta) await run(false);
  onSignedOut();
  await saveMeta(null);
  useMimo.setState(freshData());
  await supabase?.auth.signOut();
}

// ------------------------------------------------------------ início

let started = false;

/** Chamado uma vez na abertura do app (src/app/_layout.tsx). */
export function startAccount() {
  if (started) return;
  started = true;
  if (!supabase) {
    set({ ready: true, status: 'off' });
    return;
  }

  supabase.auth.onAuthStateChange((event, session) => {
    const prev = useAccount.getState().session;
    set({ session, ready: true });
    if (session && (!prev || prev.user.id !== session.user.id)) {
      // fora do callback: o supabase pede para não chamar a API aqui dentro
      setTimeout(() => onSignedIn(session), 0);
    }
    if (!session && prev) onSignedOut();
  });

  // links de volta do e-mail (confirmar conta, nova senha) no celular
  if (Platform.OS !== 'web') {
    Linking.getInitialURL().then((url) => {
      if (url) finishOAuth(url).catch(fail);
    });
    Linking.addEventListener('url', ({ url }) => finishOAuth(url).catch(fail));
  }

  AppState.addEventListener('change', (state) => {
    if (state === 'active' && meta && useAccount.getState().session) syncNow();
  });

  // pedidos que chegam pelo link de agendamento: confere a cada minuto com o app aberto
  setInterval(() => {
    const acc = useAccount.getState();
    if (AppState.currentState === 'active' && meta && acc.session && acc.status === 'idle' && !acc.firstSync) syncNow();
  }, 60_000);
}
