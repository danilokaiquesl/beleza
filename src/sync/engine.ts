import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Session } from '@supabase/supabase-js';
import { randomUUID } from 'expo-crypto';
import * as Linking from 'expo-linking';
import { AppState, Platform } from 'react-native';
import { create } from 'zustand';

import { needsOnboarding } from '@/domain/onboarding';
import { isUntouchedSeed } from '@/domain/seed';
import type { ISODate } from '@/domain/types';
import { finishOAuth } from '@/lib/auth';
import { deleteCloudAccount } from '@/lib/deleteAccount';
import { useFeedback } from '@/lib/feedback';
import { useNotices } from '@/lib/notices';
import { dropPush } from '@/lib/webNotify';
import { useSpecials } from '@/lib/special';
import { supabase } from '@/lib/supabase';
import { freshData, useMimo } from '@/store/useMimo';
import { usePrefs } from '@/store/usePrefs';
import { useStoryPrefs } from '@/store/useStoryPrefs';

import { fetchAll as fetchRemote, pushChanges as pushRemote } from './remote';
import { fromRows, TABLES, toSnapshot, withoutTables, type AppData, type Row, type Snapshot } from './rows';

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
  /** já sabemos se esta conta tem um negócio na nuvem ou se é nova */
  known: boolean;
  /** o banco tem as tabelas da migração 0008 (vale, fidelidade, página da cliente) */
  extras: boolean;
  /** o banco tem os cupons (migração 0015): o código já vale no link */
  coupons: boolean;
}

export const useAccount = create<AccountState>()(() => ({
  ready: false,
  session: null,
  status: 'off',
  firstSync: false,
  known: false,
  extras: false,
  coupons: false,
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
/** excluindo a conta: nada mais sobe nem desce */
let deleting = false;

const set = useAccount.setState;

/** As tabelas da 0008. Faltar uma mais nova não desliga a página da cliente. */
const PAGE_TABLES = ['business_extras', 'gift_vouchers', 'voucher_uses', 'loyalty_rewards'];
const hasExtras = (missing: Iterable<string>) => ![...missing].some((t) => PAGE_TABLES.includes(t));

export function currentData(): AppData {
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
    vouchers: s.vouchers,
    voucherUses: s.voucherUses,
    loyaltyRewards: s.loyaltyRewards,
    coupons: s.coupons,
    couponUses: s.couponUses,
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

/** O que dá para oferecer, conforme as tabelas que o banco ainda não tem. */
const features = (missing: string[]) => ({
  extras: hasExtras(missing),
  coupons: !missing.includes('coupons'),
});

/** Troca os dados do aparelho pelos do banco, sem disparar um novo envio. */
async function applyRemote(m: Meta, raw: Record<string, Row[]>) {
  const local = useMimo.getState();
  const data = fromRows(raw, local.settings, local);
  const missing = TABLES.filter((t) => t.optional && !raw[t.table]).map((t) => t.table);
  await saveMeta({ ...m, snapshot: withoutTables(toSnapshot(data, m.businessId, m.userId), missing) });
  useMimo.setState(data);
  set(features(missing));
}

// ------------------------------------------------------------ ciclo

/** Envia o que mudou no aparelho e depois traz o que mudou no banco. */
async function cycle(pull: boolean) {
  const m = meta;
  if (!m || !supabase || deleting) return;
  // conta nova: nada vai para a nuvem antes de ela terminar os primeiros passos
  if (needsOnboarding(useMimo.getState().settings)) return;
  set({ status: 'syncing', error: undefined });
  try {
    // a foto é de agora: o que ela mexer durante o envio ainda não subiu
    const before = useMimo.getState();
    const next = toSnapshot(currentData(), m.businessId, m.userId);
    const missing = await pushChanges(m.snapshot, next);
    await saveMeta({ ...m, snapshot: withoutTables(next, missing) });

    if (pull) {
      const raw = await fetchAll();
      if (!raw.businesses.length && (await accountGone())) return await forgetAccount();
      // se ela mexeu em algo enquanto enviava ou baixava, envia primeiro e traz depois
      if (useMimo.getState() === before) await applyRemote(meta!, raw);
      else again = true;
      useNotices.getState().load();
      useSpecials.getState().load();
    }
    set({ status: 'idle', lastSyncAt: Date.now() });
  } catch (e) {
    if (!isNetworkError(e) && (await accountGone())) return await forgetAccount();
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

/** Tentar de novo quando a primeira conversa com a nuvem falhou. */
export function retrySignIn() {
  const { session, firstSync } = useAccount.getState();
  if (session && !firstSync) onSignedIn(session);
}

/** Botão "Sincronizar agora" e volta do app para a frente. */
export function syncNow() {
  return run(true);
}

/**
 * Painel de atendimento: outra tela (o celular dela) pode ter começado ou
 * finalizado alguém. Baixar tudo a cada poucos segundos seria pesado, então
 * confere só os horários do dia e sincroniza quando algum mudou.
 */
export function watchDay(day: ISODate, everyMs = 10_000): () => void {
  let last: string | null = null;
  const check = async () => {
    if (!supabase || !meta || AppState.currentState !== 'active' || useAccount.getState().status === 'syncing') return;
    const { data, error } = await supabase
      .from('appointments')
      .select('id, status, start_min, duration_min, arrived_at_min, finished_at_min')
      .eq('business_id', meta.businessId)
      .eq('date', day)
      .order('id');
    if (error) return;
    const now = JSON.stringify(data);
    if (last !== null && now !== last) await syncNow();
    last = now;
  };
  const t = setInterval(check, everyMs);
  check();
  return () => clearInterval(t);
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

  // foto vazia = os primeiros passos não terminaram aqui: ela pode ter feito em outro aparelho
  if (!meta || meta.userId !== userId || !Object.keys(meta.snapshot).length) {
    set({ firstSync: true, status: 'syncing', error: undefined });
    try {
      const { data, error } = await supabase.from('businesses').select('id').eq('owner_id', userId).limit(1);
      if (error) throw error;
      const existing = data?.[0]?.id as string | undefined;

      if (existing) {
        // já tem conta: o banco manda (ex.: entrou num celular novo)
        const m = { userId, businessId: existing, snapshot: {} };
        await applyRemote(m, await fetchAll());
        useNotices.getState().load();
        useSpecials.getState().load();
      } else {
        // primeira vez. Se o aparelho tinha dados de outra conta (ou só o começo
        // antigo do app, sem nada registrado), começa em branco.
        if ((meta && meta.userId !== userId) || isUntouchedSeed(currentData())) useMimo.setState(freshData());
        if (!meta || meta.userId !== userId) await saveMeta({ userId, businessId: randomUUID(), snapshot: {} });
        // com dados de antes do login, leva tudo; em branco, espera os primeiros passos
        if (!needsOnboarding(useMimo.getState().settings)) {
          const next = toSnapshot(currentData(), meta!.businessId, userId);
          const missing = await pushChanges({}, next);
          await saveMeta({ ...meta!, snapshot: withoutTables(next, missing) });
          set(features([...missing]));
        }
      }
      set({ status: 'idle', lastSyncAt: Date.now(), known: true });
    } catch (e) {
      // sem internet, por exemplo. Se o negócio já foi criado, as próximas
      // mudanças reenviam tudo (upsert); senão tenta de novo na próxima abertura.
      fail(e);
    }
    set({ firstSync: false });
  } else {
    set({ known: true });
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
  set({ status: 'off', lastSyncAt: undefined, error: undefined, known: false, extras: false, coupons: false });
  useNotices.getState().clear();
  useSpecials.getState().clear();
  useFeedback.getState().clear();
}

/** Sair: envia o que falta, apaga os dados deste aparelho e desloga. */
export async function signOutAndClear() {
  if (meta) await run(false);
  await dropPush(); // os avisos são da conta que está saindo
  onSignedOut();
  await saveMeta(null);
  useMimo.setState(freshData());
  await supabase?.auth.signOut();
}

/** A conta não existe mais: tira deste aparelho tudo o que era dela. */
async function forgetAccount() {
  await dropPush();
  onSignedOut();
  await saveMeta(null);
  useMimo.setState(freshData());
  // textos dos stories têm contato e endereço; a digital daqui não abre mais nada
  useStoryPrefs.setState(useStoryPrefs.getInitialState(), true);
  usePrefs.setState(usePrefs.getInitialState(), true);
  // só esquece a sessão: o login já não existe
  await supabase?.auth.signOut({ scope: 'local' });
}

/** Ela excluiu a conta em outro aparelho? Só vale a resposta clara do Supabase. */
async function accountGone(): Promise<boolean> {
  const { error } = await supabase!.auth.getUser();
  return error?.code === 'user_not_found';
}

/** Excluir a conta: apaga tudo na nuvem e, só se deu certo, neste aparelho. */
export async function deleteAccountAndClear() {
  if (!supabase) return;
  deleting = true;
  try {
    await running;
    await deleteCloudAccount(supabase);
    await forgetAccount();
  } finally {
    deleting = false;
  }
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
