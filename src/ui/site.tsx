import { useFonts } from 'expo-font';
import type React from 'react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Image, Linking, Modal, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';

import { directionsUrl } from '@/domain/calendarEvent';
import { whatsappLink } from '@/domain/clients';
import type { PublicPage } from '@/domain/publicBooking';
import { hoursLines, socialLabel, socialName, SOCIALS, socialUrl, type PublicSite, type Social } from '@/domain/site';
import { fetchBookingSite, photoUrl } from '@/lib/booking';

import { useDesktop } from './desktop';
import { STORY_FONTS } from './fonts';
import { Icon } from './Icon';
import { SITE_FONTS, usePaint } from './paint';
import type { IconName } from './svgData';
import { Text } from './Text';
import { C, F, MAX_W, T } from './theme';

// O site da profissional: a capa com a foto dela por cima, as redes, as fotos dos
// trabalhos, o texto sobre ela e onde fica. A tela "Minha página" usa o mesmo
// cabeçalho como prévia, então o que ela vê é o que a cliente vê.

const ICON: Record<Social, IconName> = { instagram: 'insta', tiktok: 'tiktok', facebook: 'face', youtube: 'tube', website: 'globe' };

/** O site de um link. undefined = buscando. */
export function useSite(slug: string | null | undefined): PublicSite | null | undefined {
  const [got, setGot] = useState<{ slug: string; site: PublicSite | null } | null>(null);
  useEffect(() => {
    if (!slug) return;
    let alive = true;
    fetchBookingSite(slug)
      .catch(() => null)
      .then((site) => alive && setGot({ slug, site }));
    return () => {
      alive = false;
    };
  }, [slug]);
  if (!slug) return null;
  return got?.slug === slug ? got.site : undefined;
}

export function SiteTitle({ font, children }: { font: PublicSite['font']; children: ReactNode }) {
  useFonts(STORY_FONTS);
  return <Text accessibilityRole="header" style={[SITE_FONTS[font].title, { color: C.ink }]}>{children}</Text>;
}

type HeroSite = Pick<PublicSite, 'font' | 'whatsapp' | Social>;

export function SiteHero({ name, owner, about, site, cover, avatar, onBack, preview }: {
  name: string;
  /** nome da profissional, para a mensagem do WhatsApp */
  owner?: string;
  about?: string | null;
  site: HeroSite;
  cover?: string | null;
  avatar?: string | null;
  onBack?: () => void;
  /** dentro do app: sempre do tamanho do celular, e os botões não abrem nada */
  preview?: boolean;
}) {
  const P = usePaint();
  const desktop = useDesktop() && !preview;
  useFonts(STORY_FONTS);
  const font = SITE_FONTS[site.font].name;
  const size = Math.round((desktop ? 42 : 32) * font.size);
  const face = desktop ? 136 : 104;
  // sem o nome dela, só "Oi!": a primeira palavra do espaço pode ser "Espaço"
  const first = owner?.trim().split(' ')[0];
  return (
    <View style={{ backgroundColor: C.bg }}>
      <View style={[{ backgroundColor: P.wine, height: cover ? (desktop ? 340 : 210) : desktop ? 150 : 112 }, desktop && s.coverWide]}>
        {cover ? <Image source={{ uri: cover }} accessibilityLabel={`Capa de ${name}`} resizeMode="cover" style={StyleSheet.absoluteFill} /> : null}
        {onBack ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Voltar" onPress={onBack} hitSlop={6} style={s.back}>
            <Icon name="back" size={20} color="#FFFFFF" />
          </Pressable>
        ) : null}
      </View>
      <View style={[s.col, desktop && s.wide, { paddingHorizontal: 20, paddingBottom: desktop ? 28 : 4, gap: 14 }]}>
        {avatar ? (
          <Image source={{ uri: avatar }} accessibilityLabel={`Foto de ${name}`} style={{ width: face, height: face, borderRadius: face / 2, borderWidth: 4, borderColor: C.bg, backgroundColor: P.soft, marginTop: -face * 0.55 }} />
        ) : (
          <View style={{ height: 6 }} />
        )}
        <View style={{ gap: 4 }}>
          <Text accessibilityRole="header" style={{ fontFamily: font.fontFamily, fontSize: size, lineHeight: Math.round(size * 1.16), letterSpacing: font.spacing, color: C.ink }}>{name}</Text>
          {about ? <Text style={[T.body, { color: C.ink2, maxWidth: 560 }]}>{about}</Text> : null}
        </View>
        {site.whatsapp || SOCIALS.some((k) => site[k]) ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {SOCIALS.map((k) => {
              const v = site[k];
              return v ? <Chip key={k} icon={ICON[k]} label={socialLabel(k, v)} hint={`${socialName(k)} de ${name}`} onPress={preview ? undefined : () => Linking.openURL(socialUrl(k, v))} /> : null;
            })}
            {site.whatsapp ? <Chip icon="wa" label="WhatsApp" hint={`Falar com ${name} no WhatsApp`} onPress={preview ? undefined : () => Linking.openURL(whatsappLink(site.whatsapp!, `Oi${first ? `, ${first}` : ''}! Vi sua página e queria tirar uma dúvida.`))} /> : null}
          </View>
        ) : null}
      </View>
    </View>
  );
}

function Chip({ icon, label, hint, onPress }: { icon: IconName; label: string; hint: string; onPress?: () => void }) {
  const P = usePaint();
  return (
    <Pressable accessibilityRole={onPress ? 'link' : undefined} accessibilityLabel={hint} disabled={!onPress} onPress={onPress} style={({ pressed }) => [s.chip, { backgroundColor: P.soft }, pressed && { opacity: 0.6 }]}>
      <Icon name={icon} size={18} color={P.lipText} />
      <Text numberOfLines={1} style={{ fontSize: 14, fontWeight: '600', color: P.lipText, flexShrink: 1 }}>{label}</Text>
    </Pressable>
  );
}

/** Fotos dos trabalhos: a primeira grande, as outras em volta. Tocar abre em tela cheia. */
export function Mosaic({ urls, name }: { urls: string[]; name: string }) {
  const P = usePaint();
  const [w, setW] = useState(0);
  const [open, setOpen] = useState<number | null>(null);
  const gap = 6;
  const third = (w - gap * 2) / 3;
  const big = third * 2 + gap;
  const tile = (i: number, width: number, height = width) => (
    <Pressable key={urls[i]} accessibilityRole="button" accessibilityLabel={`Ampliar o trabalho ${i + 1} de ${name}`} onPress={() => setOpen(i)} style={({ pressed }) => pressed && { opacity: 0.8 }}>
      <Image source={{ uri: urls[i] }} style={{ width, height, borderRadius: 12, backgroundColor: P.soft }} />
    </Pressable>
  );
  const half = (w - gap) / 2;
  return (
    <View onLayout={(e) => setW(e.nativeEvent.layout.width)}>
      {!w ? null : urls.length === 1 ? (
        tile(0, w, Math.min(w, 420))
      ) : urls.length === 2 || urls.length === 4 ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap }}>{urls.map((_, i) => tile(i, half))}</View>
      ) : (
        <View style={{ gap }}>
          <View style={{ flexDirection: 'row', gap }}>
            {tile(0, big)}
            <View style={{ gap }}>
              {tile(1, third)}
              {tile(2, third)}
            </View>
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap }}>{urls.slice(3).map((_, i) => tile(i + 3, third))}</View>
        </View>
      )}
      {open != null ? <Viewer urls={urls} start={open} name={name} onClose={() => setOpen(null)} /> : null}
    </View>
  );
}

function Viewer({ urls, start, name, onClose }: { urls: string[]; start: number; name: string; onClose: () => void }) {
  const { width, height } = useWindowDimensions();
  const [at, setAt] = useState(start);
  const list = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const go = (i: number, animated = true) => {
    setAt(i);
    list.current?.scrollTo({ x: i * width, animated });
  };
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={{ flex: 1, backgroundColor: '#0F0A0B' }}>
        <ScrollView
          ref={list}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          onLayout={() => list.current?.scrollTo({ x: start * width, animated: false })}
          scrollEventThrottle={32}
          onScroll={(e) => {
            const i = Math.round(e.nativeEvent.contentOffset.x / width);
            if (i >= 0 && i < urls.length && Math.abs(e.nativeEvent.contentOffset.x - i * width) < 2) setAt(i);
          }}
        >
          {urls.map((u, i) => (
            <View key={u} style={{ width, height, alignItems: 'center', justifyContent: 'center' }}>
              <Image source={{ uri: u }} accessibilityLabel={`Trabalho ${i + 1} de ${name}`} resizeMode="contain" style={{ width: Math.min(width, 1100), height: height - 150 }} />
            </View>
          ))}
        </ScrollView>
        <Pressable accessibilityRole="button" accessibilityLabel="Fechar" onPress={onClose} style={[s.round, { position: 'absolute', top: 18, right: 18 }]}>
          <Icon name="close" size={22} color="#FFFFFF" />
        </Pressable>
        {urls.length > 1 ? (
          <View style={s.nav}>
            <Pressable accessibilityRole="button" accessibilityLabel="Foto anterior" disabled={at === 0} onPress={() => go(at - 1)} style={[s.round, at === 0 && { opacity: 0.3 }]}>
              <Icon name="back" size={22} color="#FFFFFF" />
            </Pressable>
            <Text style={{ color: '#FFFFFF', fontSize: 14 }}>{at + 1} de {urls.length}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Próxima foto" disabled={at === urls.length - 1} onPress={() => go(at + 1)} style={[s.round, at === urls.length - 1 && { opacity: 0.3 }]}>
              <Icon name="chev" size={22} color="#FFFFFF" />
            </Pressable>
          </View>
        ) : null}
      </View>
    </Modal>
  );
}

/** Endereço com "Como chegar" e os dias de atendimento. */
export function WhereAndWhen({ page, showHours }: { page: Pick<PublicPage, 'address' | 'hours'>; showHours: boolean }) {
  const P = usePaint();
  const lines = showHours ? hoursLines(page.hours) : [];
  return (
    <View style={{ gap: 16 }}>
      {page.address ? (
        <View style={{ gap: 6 }}>
          <Text style={T.body}>{page.address}</Text>
          <Pressable accessibilityRole="link" onPress={() => Linking.openURL(directionsUrl(page.address!))} hitSlop={8} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', minHeight: 32 }}>
            <Icon name="pin" size={17} color={P.lipText} />
            <Text style={{ fontSize: 15, fontWeight: '600', color: P.lipText }}>Como chegar</Text>
          </Pressable>
        </View>
      ) : null}
      {lines.length ? (
        <View style={{ gap: 6 }}>
          {lines.map((l) => (
            <View key={l.days} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12, maxWidth: 380 }}>
              <Text style={T.body}>{l.days}</Text>
              <Text style={[T.body, { color: C.ink2, fontFamily: F.medium }]}>{l.time}</Text>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

export const siteImage = (path: string | null | undefined) => (path ? photoUrl(path) : null);

const s = StyleSheet.create({
  col: { width: '100%', maxWidth: MAX_W, alignSelf: 'center' },
  wide: { maxWidth: 1080 },
  coverWide: { width: '100%', maxWidth: 1104, alignSelf: 'center', borderBottomLeftRadius: 24, borderBottomRightRadius: 24, overflow: 'hidden' },
  back: { position: 'absolute', top: 14, left: 14, width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(20,8,12,0.45)' },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 7, minHeight: 42, maxWidth: '100%', paddingHorizontal: 13, borderRadius: 21 },
  round: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.14)' },
  nav: { position: 'absolute', left: 0, right: 0, bottom: 24, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 20 },
});
