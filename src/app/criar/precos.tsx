import { useState } from 'react';
import { View } from 'react-native';

import { today } from '@/domain/dates';
import { defaultSubtitle, priceLines, seasonalTheme, THEME_HEADLINES, type StoryTheme } from '@/domain/stories';
import { useMimo } from '@/store/useMimo';
import { useStoryPrefs } from '@/store/useStoryPrefs';
import { Card, Columns, Field, Option, OptionGrid, Page, Pill, Section, Side, st } from '@/ui/kit';
import { drawPrices, THEME_LABEL } from '@/ui/story/draw';
import { ToggleRow } from '@/ui/story/PhotoField';
import { StoryPreview } from '@/ui/story/StoryPreview';
import { Text } from '@/ui/Text';
import { T } from '@/ui/theme';

// Story "Tabela de preços", com os serviços cadastrados, tema da época e selo de promoção.

const THEMES: StoryTheme[] = ['classico', 'natal', 'maes', 'noite'];
const PERCENTS = [10, 15, 20];

export default function StoryPrecos() {
  const { settings, services } = useMimo();
  const prefs = useStoryPrefs();
  const active = services.filter((s) => s.active);

  const [theme, setTheme] = useState<StoryTheme>(() => seasonalTheme(today()));
  const [headline, setHeadline] = useState(THEME_HEADLINES[theme]);
  const [name, setName] = useState(settings.businessName);
  const [chosen, setChosen] = useState<Set<string>>(() => new Set(active.map((s) => s.id)));
  const [promo, setPromo] = useState(false);
  const [pct, setPct] = useState(10);
  const [pctOther, setPctOther] = useState('');
  const [applyToPrices, setApplyToPrices] = useState(true);
  const [promoNote, setPromoNote] = useState('só neste mês');
  const [home, setHome] = useState(true);
  const [cta, setCta] = useState('Agende seu horário!');

  const percent = pctOther ? Math.max(0, Math.min(90, parseInt(pctOther, 10) || 0)) : pct;
  const list = active.filter((s) => chosen.has(s.id));
  const lines = priceLines(list, promo && applyToPrices ? percent : 0);

  const pickTheme = (t: StoryTheme) => {
    // troca a frase junto, a não ser que ela tenha escrito outra
    if (headline === THEME_HEADLINES[theme]) setHeadline(THEME_HEADLINES[t]);
    setTheme(t);
  };
  const toggle = (id: string) => {
    const next = new Set(chosen);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setChosen(next);
  };

  const story = {
    theme,
    name,
    subtitle: prefs.subtitle || defaultSubtitle(active),
    headline,
    lines,
    promo: promo && percent > 0 ? { big: `${percent}% OFF`, small: promoNote } : undefined,
    homeNote: home ? prefs.homeNote || ' ' : '',
    cta,
    contact: prefs.contact,
    address: prefs.address,
  };

  return (
    <Page wide>
      <Columns gap={24}>
        <Side sticky>
        <StoryPreview fileName={`precos-${theme}`} deps={[JSON.stringify(story)]} draw={(ctx) => drawPrices(ctx, story)} />
        </Side>

        <Section title="Tema">
          <View style={st.wrap}>
            {THEMES.map((t) => (
              <Pill key={t} label={THEME_LABEL[t]} selected={t === theme} onPress={() => pickTheme(t)} />
            ))}
          </View>
        </Section>

        <Section title="Promoção">
          <Card style={{ gap: 14 }}>
            <ToggleRow label="Selo de promoção" sub="Um selo redondo com o desconto" value={promo} onChange={setPromo}>
              <View style={st.wrap}>
                {PERCENTS.map((p) => (
                  <Pill key={p} label={`${p}%`} selected={!pctOther && pct === p} onPress={() => { setPct(p); setPctOther(''); }} />
                ))}
              </View>
              <Field label="Outro (%)" keyboardType="number-pad" value={pctOther} onChangeText={setPctOther} placeholder="ex.: 25" />
              <Field label="Texto do selo" value={promoNote} onChangeText={setPromoNote} placeholder="só neste mês, no Pix..." />
              <ToggleRow label="Mostrar preço com desconto" sub="O preço antigo aparece riscado" value={applyToPrices} onChange={setApplyToPrices} />
            </ToggleRow>
          </Card>
        </Section>

        <Section title="Serviços na tabela">
          <OptionGrid>
            {active.map((s) => (
              <Option key={s.id} multi label={s.name} sub={lines.find((l) => l.name === s.name)?.price} selected={chosen.has(s.id)} onPress={() => toggle(s.id)} />
            ))}
          </OptionGrid>
          <Text style={T.sub}>Os preços vêm de Ajustes &gt; Serviços.</Text>
        </Section>

        <Section title="Textos">
          <Field label="Nome no topo" value={name} onChangeText={setName} />
          <Field label="Embaixo do nome" value={prefs.subtitle} onChangeText={(v) => prefs.set({ subtitle: v })} placeholder={defaultSubtitle(active)} />
          <Field label="Frase" value={headline} onChangeText={setHeadline} multiline />
          <Card style={{ gap: 14 }}>
            <ToggleRow label="Atendimento a domicílio" value={home} onChange={setHome}>
              <Field label="Observação" value={prefs.homeNote} onChangeText={(v) => prefs.set({ homeNote: v })} />
            </ToggleRow>
          </Card>
          <Field label="Chamada" value={cta} onChangeText={setCta} />
          <Field label="Contato" value={prefs.contact} onChangeText={(v) => prefs.set({ contact: v })} placeholder="WhatsApp (11) 90000-0000" />
          <Field label="Onde atende" value={prefs.address} onChangeText={(v) => prefs.set({ address: v })} placeholder="Atendimento no salão · bairro" hint="Contato e endereço ficam guardados para o próximo post." />
        </Section>
      </Columns>
    </Page>
  );
}
