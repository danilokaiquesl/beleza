import { useEffect, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { whatsappShare } from '@/domain/clients';
import { inMinutes } from '@/domain/dates';
import { DAY_NAMES, dayProblem, parseTime, WEEK_ORDER } from '@/domain/hours';
import { accountLabel } from '@/domain/login';
import { parseBRL } from '@/domain/money';
import { CRAFTS, suggestionsFor, weekHours, type Craft } from '@/domain/onboarding';
import { formatPhone, isValidPhone } from '@/domain/publicBooking';
import type { DayHours, Service, Weekday, WorksAt } from '@/domain/types';
import { loadLink, publicLinkUrl } from '@/lib/booking';
import { supabaseConfigured } from '@/lib/supabase';
import { uid, useMimo } from '@/store/useMimo';
import { usePrefs, useTour, useWelcome } from '@/store/usePrefs';
import { signOutAndClear, syncNow, useAccount } from '@/sync/engine';
import { EyeLogo, Icon, Wordmark } from '@/ui/Icon';
import { Appear, Button, Field, Pill, st, Toggle } from '@/ui/kit';
import { LabeledTime } from '@/ui/pickers';
import { Text } from '@/ui/Text';
import { C, F, HAIR, MAX_W, T } from '@/ui/theme';

// Primeiros passos de uma conta nova: um assunto por tela. Só o nome do espaço
// e o que ela faz são obrigatórios; o resto tem sugestão ou fica para depois.

const STEPS = 4;
const PLACES: { value: WorksAt; label: string }[] = [
  { value: 'espaco', label: 'No meu espaço' },
  { value: 'domicilio', label: 'A domicílio' },
  { value: 'ambos', label: 'Os dois' },
];

interface Draft {
  name: string;
  category: Service['category'];
  price: string;
  durationMin: number;
  on: boolean;
}

export default function Comecar() {
  const settings = useMimo((s) => s.settings);
  const saveService = useMimo((s) => s.saveService);
  const updateSettings = useMimo((s) => s.updateSettings);
  const { open, setOpen } = useWelcome();
  const email = useAccount((a) => a.session?.user.email);

  const [step, setStep] = useState(1);
  const [business, setBusiness] = useState('');
  const [owner, setOwner] = useState(settings.ownerName);
  const [phone, setPhone] = useState('');
  const [crafts, setCrafts] = useState<Craft[]>([]);
  const [worksAt, setWorksAt] = useState<WorksAt>('espaco');
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [days, setDays] = useState<Weekday[]>([2, 3, 4, 5, 6]);
  const [from, setFrom] = useState('09:00');
  const [to, setTo] = useState('19:00');
  const [lunch, setLunch] = useState(true);
  const [ls, setLs] = useState('12:00');
  const [le, setLe] = useState('13:00');

  if (open) {
    return (
      <Ready
        onDone={() => {
          setOpen(false);
          useTour.getState().go(0); // conta nova: o tour começa junto com o primeiro Hoje
        }}
      />
    );
  }

  const hours: DayHours = {
    openMin: parseTime(from) ?? -1,
    closeMin: parseTime(to) ?? -1,
    ...(lunch && { lunchStartMin: parseTime(ls) ?? -1, lunchEndMin: parseTime(le) ?? -1 }),
  };
  const badTime = [hours.openMin, hours.closeMin, hours.lunchStartMin ?? 0, hours.lunchEndMin ?? 0].some((m) => m < 0);
  const hoursProblem = !days.length ? null : badTime ? 'Confira a hora: use 14:00 ou 14h30.' : dayProblem(hours);
  const badPrice = drafts.some((d) => d.on && !((parseBRL(d.price) ?? 0) > 0));
  const phoneBad = !!phone && !isValidPhone(phone);

  const canGo = [
    business.trim().length > 1 && owner.trim().length > 1 && !phoneBad,
    crafts.length > 0,
    !badPrice,
    !hoursProblem,
  ][step - 1];

  const toggleCraft = (c: Craft) => setCrafts((l) => (l.includes(c) ? l.filter((x) => x !== c) : [...l, c]));

  const goPrices = () => {
    // mantém o que ela já mexeu se voltar e mudar o que faz
    setDrafts((old) =>
      suggestionsFor(crafts).map(
        (x) => old.find((d) => d.name === x.name) ?? { name: x.name, category: x.category, price: String(x.priceCents / 100), durationMin: x.durationMin, on: true },
      ),
    );
    setStep(3);
  };

  const finish = (withHours: boolean) => {
    // segura esta tela aberta antes de salvar: com o nome salvo, a conta deixa de ser "nova"
    setOpen(true);
    for (const d of drafts) {
      const cents = parseBRL(d.price);
      if (d.on && cents) saveService({ id: uid(), name: d.name, category: d.category, priceCents: cents, durationMin: d.durationMin, materials: [], active: true });
    }
    updateSettings({
      businessName: business.trim(),
      ownerName: owner.trim(),
      whatsapp: phone.trim() || undefined,
      worksAt,
      ...(withHours && days.length ? { hours: weekHours(days, hours) } : {}),
    });
  };

  const next = () => (step === 2 ? goPrices() : step === STEPS ? finish(true) : setStep(step + 1));
  const skip = () => {
    if (step === 3) {
      setDrafts([]);
      setStep(4);
    } else finish(false);
  };

  return (
    <SafeAreaView style={s.root}>
      <View style={[s.col, { flex: 1 }]}>
        <View style={s.top}>
          {step > 1 ? (
            <Pressable accessibilityRole="button" accessibilityLabel="Voltar" onPress={() => setStep(step - 1)} style={s.back}>
              <Icon name="back" size={24} />
            </Pressable>
          ) : (
            <Wordmark width={30} />
          )}
          <Text style={T.sub}>Passo {step} de {STEPS}</Text>
        </View>
        <View style={s.bar} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: STEPS, now: step }}>
          {Array.from({ length: STEPS }, (_, i) => (
            <View key={i} style={[s.seg, { backgroundColor: i < step ? C.lip : C.fill2 }]} />
          ))}
        </View>

        <ScrollView key={step} contentContainerStyle={s.body} keyboardShouldPersistTaps="handled">
          <Appear style={{ gap: 22 }}>
            {step === 1 ? (
              <>
                <Title t="Como se chama o seu espaço?" s="É o nome que a cliente vê no link e nas mensagens." />
                <Field label="Nome do espaço" value={business} onChangeText={setBusiness} placeholder="Ex.: Studio da Ana" maxLength={60} autoFocus />
                <Field label="Seu primeiro nome" value={owner} onChangeText={setOwner} placeholder="Ex.: Ana" maxLength={40} autoComplete="given-name" />
                <Field
                  label="Seu WhatsApp (opcional)"
                  value={phone}
                  onChangeText={(t) => setPhone(formatPhone(t))}
                  placeholder="(11) 90000-0000"
                  keyboardType="phone-pad"
                  autoComplete="tel"
                  error={phoneBad ? 'Coloque o DDD e o número.' : undefined}
                  hint="Aparece como “Falar com você” nas páginas da cliente."
                />
              </>
            ) : null}

            {step === 2 ? (
              <>
                <Title t="O que você faz?" s="Marque tudo o que atende. A gente já sugere os serviços." />
                <View style={st.wrap}>
                  {CRAFTS.map((c) => (
                    <Pill key={c.value} label={c.label} selected={crafts.includes(c.value)} onPress={() => toggleCraft(c.value)} />
                  ))}
                </View>
                <Text style={T.title}>Onde você atende?</Text>
                <View style={st.wrap}>
                  {PLACES.map((p) => (
                    <Pill key={p.value} label={p.label} selected={worksAt === p.value} onPress={() => setWorksAt(p.value)} />
                  ))}
                </View>
              </>
            ) : null}

            {step === 3 ? (
              <>
                <Title t="Confira seus preços" s="São sugestões para começar. Mude o valor ou desligue o que não faz." />
                <View style={s.list}>
                  {drafts.map((d, i) => {
                    const set = (patch: Partial<Draft>) => setDrafts((l) => l.map((x, j) => (j === i ? { ...x, ...patch } : x)));
                    const bad = d.on && !((parseBRL(d.price) ?? 0) > 0);
                    return (
                      <View key={d.name} style={[s.price, i > 0 && { borderTopWidth: HAIR, borderTopColor: C.lineSoft }]}>
                        <View style={{ flex: 1, minWidth: 0, opacity: d.on ? 1 : 0.5 }}>
                          <Text style={{ fontSize: 15.5, fontWeight: '600', color: C.ink }}>{d.name}</Text>
                          <Text style={T.sub}>{inMinutes(d.durationMin)}</Text>
                        </View>
                        <Text style={T.sub}>R$</Text>
                        <TextInput
                          accessibilityLabel={`Preço de ${d.name}`}
                          value={d.price}
                          onChangeText={(t) => set({ price: t })}
                          editable={d.on}
                          keyboardType="decimal-pad"
                          selectTextOnFocus
                          style={[st.input, s.money, bad && { borderColor: C.bad.fg }, !d.on && { opacity: 0.4 }]}
                        />
                        <Toggle value={d.on} onChange={(on) => set({ on })} label={`Oferecer ${d.name}`} />
                      </View>
                    );
                  })}
                </View>
                <Text style={T.sub}>Depois você adiciona outros serviços, o tempo e os cuidados de cada um em Ajustes.</Text>
              </>
            ) : null}

            {step === 4 ? (
              <>
                <Title t="Quando você atende?" s="O link só oferece horários dentro disso." />
                <View style={st.wrap}>
                  {WEEK_ORDER.map((d) => (
                    <Pill
                      key={d}
                      label={DAY_NAMES[d].slice(0, 3)}
                      selected={days.includes(d)}
                      onPress={() => setDays((l) => (l.includes(d) ? l.filter((x) => x !== d) : [...l, d]))}
                    />
                  ))}
                </View>
                <View style={{ flexDirection: 'row', gap: 12 }}>
                  <LabeledTime label="Começa" value={from} onChange={setFrom} />
                  <LabeledTime label="Termina" value={to} onChange={setTo} />
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                  <Text style={[T.body, { flex: 1 }]}>Paro para almoçar</Text>
                  <Toggle value={lunch} onChange={setLunch} label="Paro para almoçar" />
                </View>
                {lunch ? (
                  <View style={{ flexDirection: 'row', gap: 12 }}>
                    <LabeledTime label="Almoço das" value={ls} onChange={setLs} />
                    <LabeledTime label="Até" value={le} onChange={setLe} />
                  </View>
                ) : null}
                {hoursProblem ? <Text style={[T.sub, { color: C.bad.fg }]}>{hoursProblem}</Text> : null}
                <Text style={T.sub}>Atende em horas diferentes em cada dia? Dá para ajustar depois.</Text>
              </>
            ) : null}
          </Appear>
        </ScrollView>

        <View style={s.foot}>
          <Button label={step === STEPS ? 'Colocar minha página no ar' : 'Continuar'} onPress={next} disabled={!canGo} />
          {step >= 3 ? (
            <Pressable accessibilityRole="button" onPress={skip} style={s.skip}>
              <Text style={st.link}>Faço depois</Text>
            </Pressable>
          ) : supabaseConfigured && step === 1 ? (
            // quem já usava o Mimo com outro login cairia aqui, numa conta vazia: mostra qual é e deixa voltar
            <View style={{ alignItems: 'center', paddingTop: 8 }}>
              <Text style={[T.sub, { textAlign: 'center' }]}>Conta nova, criada com {accountLabel(email)}. Já usava o Mimo?</Text>
              <Pressable accessibilityRole="button" onPress={() => signOutAndClear()} style={s.skip}>
                <Text style={st.link}>Entrar com outra conta</Text>
              </Pressable>
            </View>
          ) : null}
        </View>
      </View>
    </SafeAreaView>
  );
}

function Title({ t, s: sub }: { t: string; s: string }) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={T.display}>{t}</Text>
      <Text style={[T.sub, { fontSize: 15, lineHeight: 21 }]}>{sub}</Text>
    </View>
  );
}

function Ready({ onDone }: { onDone: () => void }) {
  const { settings, services } = useMimo();
  const session = useAccount((a) => a.session);
  const setPrefs = usePrefs((p) => p.set);
  const online = supabaseConfigured && !!session;
  const [url, setUrl] = useState<string | null | undefined>(online ? undefined : null);
  const closed = !Object.keys(settings.hours).length || !services.some((x) => x.active);

  useEffect(() => {
    if (!online) return;
    let alive = true;
    (async () => {
      try {
        await syncNow(); // cria o negócio na nuvem; o banco cria o link junto
        const r = await loadLink();
        if (alive) setUrl(r ? publicLinkUrl(r.link.slug) : null);
      } catch {
        if (alive) setUrl(null);
      }
    })();
    return () => {
      alive = false;
    };
  }, [online]);

  const first = settings.ownerName.split(' ')[0];
  const share = () => {
    if (!url) return;
    setPrefs({ linkShared: true });
    Linking.openURL(whatsappShare(`Oi! Agora você pode marcar comigo por aqui, é só escolher o horário: ${url}`));
  };

  return (
    <SafeAreaView style={[s.root, { backgroundColor: C.wine }]}>
      <ScrollView contentContainerStyle={[s.col, s.ready]}>
        <View style={{ flex: 1, justifyContent: 'center', gap: 18 }}>
          <EyeLogo width={96} color={C.blush} />
          <Text style={{ fontFamily: F.brand, fontSize: 24, letterSpacing: -1, color: C.blush }}>Meu mimo</Text>
          <Text style={s.readyT}>{url === null ? `${first}, seu espaço está pronto` : `${first}, sua página está no ar`}</Text>
          {url === undefined ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <ActivityIndicator color={C.blush} />
              <Text style={s.readyP}>Preparando o seu link…</Text>
            </View>
          ) : url ? (
            <>
              <Text style={s.readyP}>
                {closed ? 'Falta só cadastrar serviços e dias para as clientes conseguirem marcar.' : 'A cliente escolhe o serviço e um horário livre, e o pedido cai na sua agenda.'}
              </Text>
              <View style={s.url}>
                <Text selectable style={{ fontSize: 15, fontWeight: '600', color: C.onWine }}>{url.replace(/^https?:\/\//, '')}</Text>
              </View>
            </>
          ) : (
            <Text style={s.readyP}>{online ? 'O link aparece em Ajustes assim que a internet voltar.' : 'Seus serviços e horários já estão salvos neste aparelho.'}</Text>
          )}
        </View>
        <View style={{ gap: 10 }}>
          {url && !closed ? <Button icon="wa" label="Enviar no WhatsApp" onPress={share} /> : null}
          <Button kind={url && !closed ? 'secondary' : 'primary'} label="Ir para o meu dia" onPress={onDone} />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg },
  col: { width: '100%', maxWidth: MAX_W, alignSelf: 'center' },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 52, paddingHorizontal: 20, paddingTop: 6 },
  back: { width: 44, height: 44, marginLeft: -12, alignItems: 'center', justifyContent: 'center' },
  bar: { flexDirection: 'row', gap: 6, paddingHorizontal: 20, paddingTop: 6 },
  seg: { flex: 1, height: 5, borderRadius: 3 },
  body: { padding: 20, paddingTop: 28, paddingBottom: 40 },
  list: { borderWidth: HAIR, borderColor: C.line, borderRadius: 18, overflow: 'hidden' },
  price: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, paddingVertical: 10 },
  money: { width: 74, minHeight: 46, textAlign: 'center', paddingHorizontal: 4, fontFamily: F.semi },
  foot: { padding: 16, gap: 4 },
  skip: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  ready: { flexGrow: 1, padding: 24, gap: 28 },
  readyT: { fontFamily: F.title, fontSize: 36, lineHeight: 41, letterSpacing: -1, color: C.onWine },
  readyP: { fontSize: 16, lineHeight: 23, color: C.onWine2 },
  url: { borderRadius: 14, backgroundColor: C.wine2, padding: 14 },
});
