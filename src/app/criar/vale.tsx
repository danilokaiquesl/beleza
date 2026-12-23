import { useState } from 'react';
import { View } from 'react-native';

import type { Voucher } from '@/domain/types';
import { useMimo } from '@/store/useMimo';
import { useStoryPrefs } from '@/store/useStoryPrefs';
import { Columns, Field, Page, Pill, Section, Side, st } from '@/ui/kit';
import { drawGift } from '@/ui/story/draw';
import { StoryPreview } from '@/ui/story/StoryPreview';
import { VOUCHER_COLORS } from '@/ui/VoucherCard';

// Story para divulgar o Vale-mimo (não é o vale de uma cliente).

const HEADLINES = ['Dê um mimo de presente', 'Ela merece um mimo', 'O presente que ela vai usar'];

export default function StoryVale() {
  const { settings } = useMimo();
  const prefs = useStoryPrefs();
  const [color, setColor] = useState<Voucher['color']>('vinho');
  const [headline, setHeadline] = useState(HEADLINES[0]);
  const [text, setText] = useState('Vale-presente para qualquer serviço. Eu mando pronto no WhatsApp, com o nome dela.');
  const [cta, setCta] = useState('Me chama no direct');
  const story = { brand: settings.businessName, headline, text, cta, contact: prefs.contact, ...VOUCHER_COLORS[color] };

  return (
    <Page wide>
      <Columns gap={24}>
        <Side sticky>
        <StoryPreview fileName="vale-mimo" deps={[JSON.stringify(story)]} draw={(ctx) => drawGift(ctx, story)} />
        </Side>
        <Section title="Cor">
          <View style={st.wrap}>
            {(Object.keys(VOUCHER_COLORS) as Voucher['color'][]).map((c) => (
              <Pill key={c} label={VOUCHER_COLORS[c].label} selected={c === color} onPress={() => setColor(c)} />
            ))}
          </View>
        </Section>
        <Section title="Textos">
          <View style={st.wrap}>
            {HEADLINES.map((h) => (
              <Pill key={h} label={h} selected={h === headline} onPress={() => setHeadline(h)} />
            ))}
          </View>
          <Field label="Frase" value={headline} onChangeText={setHeadline} multiline maxLength={80} />
          <Field label="Explicação" value={text} onChangeText={setText} multiline maxLength={160} />
          <Field label="Chamada" value={cta} onChangeText={setCta} maxLength={60} />
          <Field label="Contato" value={prefs.contact} onChangeText={(v) => prefs.set({ contact: v })} placeholder="WhatsApp (11) 90000-0000" />
        </Section>
      </Columns>
    </Page>
  );
}
