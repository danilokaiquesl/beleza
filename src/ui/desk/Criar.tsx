import { router, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';

import { nowMin, today } from '@/domain/dates';
import { defaultSubtitle, mostBookedService, priceLines, seasonalTheme, THEME_HEADLINES, weekSlots } from '@/domain/stories';
import { useMimo } from '@/store/useMimo';
import { useStoryPrefs } from '@/store/useStoryPrefs';
import { Icon } from '@/ui/Icon';
import { dk, TabScreen } from '@/ui/kit';
import { drawBeforeAfter, drawGift, drawHours, drawPrices, H, W } from '@/ui/story/draw';
import { storySupported, useStoryFonts } from '@/ui/story/StoryPreview';
import { Text } from '@/ui/Text';
import { C, HAIR, T } from '@/ui/theme';
import { VOUCHER_COLORS } from '@/ui/VoucherCard';

type Draw = (ctx: CanvasRenderingContext2D) => void;

/** Criar, no computador: os stories aparecem prontos, já com os dados dela. */
export function CriarDesk() {
  const { settings, services, appointments, blocks } = useMimo();
  const prefs = useStoryPrefs();
  const active = services.filter((s) => s.active);
  const theme = seasonalTheme(today());

  const cards: { title: string; text: string; href: Href; draw: Draw }[] = [
    {
      title: 'Horários da semana',
      text: 'As horas livres da sua agenda, prontas para postar.',
      href: '/criar/horarios',
      draw: (ctx) =>
        drawHours(ctx, {
          title: 'Horários disponíveis da semana ✨',
          days: weekSlots({ from: today(), days: 7, durationMin: mostBookedService(services, appointments)?.durationMin ?? settings.slotStepMin, hourly: true, settings, appointments, blocks, today: today(), nowMin: nowMin() }),
          showDates: false,
          footer: prefs.hoursFooter,
          brand: settings.businessName,
        }),
    },
    {
      title: 'Tabela de preços',
      text: 'Seus serviços, com tema da época e selo de promoção.',
      href: '/criar/precos',
      draw: (ctx) =>
        drawPrices(ctx, {
          theme,
          name: settings.businessName,
          subtitle: prefs.subtitle || defaultSubtitle(active),
          headline: THEME_HEADLINES[theme],
          lines: priceLines(active, 0),
          homeNote: prefs.homeNote || ' ',
          cta: 'Agende seu horário!',
          contact: prefs.contact,
          address: prefs.address,
        }),
    },
    {
      title: 'Vale-mimo',
      text: 'Divulgue o seu vale-presente.',
      href: '/criar/vale',
      draw: (ctx) =>
        drawGift(ctx, {
          brand: settings.businessName,
          headline: 'Dê um mimo de presente',
          text: 'Vale-presente para qualquer serviço. Eu mando pronto no WhatsApp, com o nome dela.',
          cta: 'Me chama no direct',
          contact: prefs.contact,
          ...VOUCHER_COLORS.vinho,
        }),
    },
    {
      title: 'Antes e depois',
      text: 'Duas fotos e o nome do serviço.',
      href: '/criar/antes-depois',
      draw: (ctx) => drawBeforeAfter(ctx, { label: 'Design personalizado ✨', tags: true, signature: prefs.signature }),
    },
  ];

  return (
    <TabScreen title="Criar" subtitle="Stories prontos com a sua agenda e os seus preços">
      <View style={s.grid}>
        {cards.map((c) => (
          <Card key={c.title} {...c} />
        ))}
      </View>
      <View style={s.later}>
        <Text style={dk.section}>Vem depois</Text>
        <Text style={T.sub}>Vídeo da semana, com ideias de post sobre os seus trabalhos, e publis e permutas, com o que entrou e o que foi combinado.</Text>
      </View>
    </TabScreen>
  );
}

function Card({ title, text, href, draw }: { title: string; text: string; href: Href; draw: Draw }) {
  const fonts = useStoryFonts();
  const [uri, setUri] = useState<string | null>(null);
  useEffect(() => {
    if (!fonts || !storySupported) return;
    // a tela aparece antes; o desenho vem logo depois
    const t = setTimeout(() => {
      const big = document.createElement('canvas');
      big.width = W;
      big.height = H;
      const ctx = big.getContext('2d');
      if (!ctx) return;
      draw(ctx);
      setUri(big.toDataURL('image/jpeg', 0.75));
    });
    return () => clearTimeout(t);
    // só na abertura: a prévia ao vivo fica dentro de cada story
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fonts]);
  return (
    <Pressable accessibilityRole="link" accessibilityLabel={`${title}. ${text}`} onPress={() => router.push(href)} style={s.card}>
      <View style={s.stage}>
        <View style={s.phone}>{uri ? <Image source={{ uri }} style={{ width: '100%', height: '100%' }} /> : null}</View>
      </View>
      <View style={s.foot}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={dk.section}>{title}</Text>
          <Text style={[T.sub, { fontSize: 13, lineHeight: 18 }]}>{text}</Text>
        </View>
        <Icon name="chev" size={16} color={C.faint} />
      </View>
    </Pressable>
  );
}

const s = StyleSheet.create({
  grid: { flexDirection: 'row', gap: 20 },
  card: { flex: 1, minWidth: 0, maxWidth: 340, borderRadius: 14, borderWidth: HAIR, borderColor: C.line, backgroundColor: C.surface, overflow: 'hidden' },
  stage: { backgroundColor: C.soft, paddingTop: 22, paddingBottom: 22, alignItems: 'center' },
  phone: { width: '72%', aspectRatio: 9 / 16, borderRadius: 14, overflow: 'hidden', backgroundColor: C.fill2, boxShadow: '0 10px 28px rgba(42,10,20,0.18)' },
  foot: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, padding: 16, flex: 1 },
  later: { gap: 4, paddingTop: 4 },
});
