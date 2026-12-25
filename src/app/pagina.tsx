import { useFonts } from 'expo-font';
import { router } from 'expo-router';
import { createElement, useEffect, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, View } from 'react-native';

import { contrast, readColor } from '@/domain/color';
import { defaultWhatsappText, readSocial, SITE_COLORS, socialUrl, WHATSAPP_TEXT_MAX, whatsappTextToSave, type SiteFields, type SiteFont, type Social } from '@/domain/site';
import { loadLink, loadSite, removeSiteImages, saveSite, uploadSiteImage } from '@/lib/booking';
import { uid, useMimo } from '@/store/useMimo';
import { useAccount } from '@/sync/engine';
import { STORY_FONTS } from '@/ui/fonts';
import { Icon } from '@/ui/Icon';
import { Button, Card, Columns, Empty, Field, IconBox, List, Page, Row, Section, Share, Side, useTouch, Wide } from '@/ui/kit';
import { PaintProvider, paintFor, SITE_FONTS } from '@/ui/paint';
import { SiteHero, siteImage } from '@/ui/site';
import { cover, type Photo } from '@/ui/story/draw';
import { PhotoField, ToggleRow } from '@/ui/story/PhotoField';
import { pickPhoto, storySupported } from '@/ui/story/StoryPreview';
import { Text } from '@/ui/Text';
import { toast } from '@/ui/Toast';
import { C, HAIR, T } from '@/ui/theme';

// "Minha página": o que a cliente vê ao abrir o link. A prévia no topo é o mesmo
// cabeçalho da página de verdade. Salva direto na nuvem, como Meu link.

const SOCIAL_FIELDS: { kind: Social; label: string; hint: string; bad: string }[] = [
  { kind: 'instagram', label: 'Instagram', hint: '@seunome', bad: 'Escreva só o seu @ ou cole o endereço do perfil.' },
  { kind: 'tiktok', label: 'TikTok', hint: '@seunome', bad: 'Escreva só o seu @ ou cole o endereço do perfil.' },
  { kind: 'facebook', label: 'Facebook', hint: 'facebook.com/suapagina', bad: 'Cole o endereço da sua página no Facebook.' },
  { kind: 'youtube', label: 'YouTube', hint: '@seucanal', bad: 'Escreva o @ do canal ou cole o endereço dele.' },
  { kind: 'website', label: 'Outro site', hint: 'seusite.com.br', bad: 'Confira o endereço, como seusite.com.br.' },
];

type Slot = 'cover' | 'avatar';
const SIZE: Record<Slot, [number, number]> = { cover: [1600, 800], avatar: [480, 480] };

function drawCrop(slot: Slot, photo: Photo): HTMLCanvasElement {
  const [w, h] = SIZE[slot];
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  // foto com fundo transparente: o JPEG não pode sair preto
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, w, h);
  cover(ctx, photo, 0, 0, w, h);
  return c;
}

const toJpeg = (c: HTMLCanvasElement) =>
  new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('Essa foto não abriu. Tente outra.'))), 'image/jpeg', 0.84));

interface Loaded {
  businessId: string;
  slug: string;
  site: SiteFields;
  about: string;
}

export default function MinhaPagina() {
  const session = useAccount((a) => a.session);
  const [got, setGot] = useState<Loaded | 'loading' | 'missing' | 'nolink' | 'error'>('loading');
  const [reload, setReload] = useState(0);
  useEffect(() => {
    if (!session) return;
    let alive = true;
    Promise.all([loadLink(), loadSite()])
      .then(([l, site]) => {
        if (!alive) return;
        setGot(!l ? 'nolink' : !site ? 'missing' : { businessId: l.link.business_id, slug: l.link.slug, site, about: l.link.about ?? '' });
      })
      .catch(() => alive && setGot('error'));
    return () => {
      alive = false;
    };
  }, [session, reload]);

  if (!session) {
    return (
      <Page>
        <Empty icon="globe" text="A sua página fica na nuvem. Entre na sua conta para montar." />
      </Page>
    );
  }
  if (got === 'loading') {
    return (
      <Page>
        <ActivityIndicator color={C.lip} />
      </Page>
    );
  }
  if (typeof got === 'string') {
    return (
      <Page>
        <View style={{ gap: 20 }}>
          <Empty
            icon="globe"
            text={
              got === 'missing'
                ? 'A página ainda não foi ligada no banco. Rode a migração 0014 no Supabase. As fotos do trabalho já funcionam.'
                : got === 'nolink'
                  ? 'Seu link ainda está sendo criado. Tente de novo em um minuto.'
                  : 'Não deu para abrir a sua página. Confira a internet e tente de novo.'
            }
          />
          {got === 'missing' ? <PhotosRow /> : <Button kind="secondary" label="Tentar de novo" onPress={() => { setGot('loading'); setReload((n) => n + 1); }} />}
        </View>
      </Page>
    );
  }
  return <Editor start={got} />;
}

function PhotosRow() {
  return (
    <List>
      <Row first left={<IconBox name="photo" />} title="Fotos do seu trabalho" sub="Até 12, com toque para ampliar" onPress={() => router.push('/fotos')} />
    </List>
  );
}

function Editor({ start }: { start: Loaded }) {
  const name = useMimo((s) => s.settings.businessName);
  const whatsapp = useMimo((s) => s.settings.whatsapp);
  const owner = useMimo((s) => s.settings.ownerName);
  const [site, setSite] = useState(start.site);
  const [saved, setSaved] = useState(start.site);
  const [about, setAbout] = useState(start.about);
  const [social, setSocial] = useState(() => Object.fromEntries(SOCIAL_FIELDS.map(({ kind }) => [kind, startText(kind, start.site[kind])])) as Record<Social, string>);
  const [photos, setPhotos] = useState<Partial<Record<Slot, { photo: Photo; canvas: HTMLCanvasElement; url: string }>>>({});
  const [msg, setMsg] = useState('');
  const [tried, setTried] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saves, setSaves] = useState(0);
  useFonts(STORY_FONTS);

  const set = (patch: Partial<SiteFields>) => {
    setSite((s) => ({ ...s, ...patch }));
    setMsg('');
  };
  const setPhoto = (slot: Slot, photo?: Photo) => {
    setMsg('');
    if (!photo) return setPhotos((p) => ({ ...p, [slot]: undefined }));
    const canvas = drawCrop(slot, photo);
    setPhotos((p) => ({ ...p, [slot]: { photo, canvas, url: canvas.toDataURL('image/jpeg', 0.8) } }));
  };

  const read = (kind: Social) => (social[kind].trim() ? readSocial(kind, social[kind]) : null);
  const badSocial = (kind: Social) => !!social[kind].trim() && !read(kind);
  const links = Object.fromEntries(SOCIAL_FIELDS.map(({ kind }) => [kind, read(kind)])) as Record<Social, string | null>;

  async function save() {
    setTried(true);
    const bad = SOCIAL_FIELDS.find((f) => badSocial(f.kind));
    if (bad) return setMsg(`Confira o campo ${bad.label}.`);
    setSaving(true);
    setMsg('');
    const sent: string[] = [];
    try {
      const next: SiteFields = { ...site, ...links, bio: site.bio?.trim() || null };
      if (next.whatsapp_text !== undefined) next.whatsapp_text = whatsappTextToSave(next.whatsapp_text, owner);
      for (const slot of ['cover', 'avatar'] as const) {
        const p = photos[slot];
        if (!p) continue;
        const path = await uploadSiteImage(start.businessId, `${slot === 'cover' ? 'capa' : 'perfil'}-${uid()}`, await toJpeg(p.canvas));
        sent.push(path);
        next[`${slot}_path`] = path;
      }
      await saveSite(start.businessId, next, about.trim() || null);
      // as imagens trocadas ou tiradas saem da nuvem; se falhar, só sobra um arquivo
      const old = [saved.cover_path, saved.avatar_path].filter((p): p is string => !!p && p !== next.cover_path && p !== next.avatar_path);
      removeSiteImages(old).catch(() => undefined);
      setSite(next);
      setSaved(next);
      setPhotos({});
      setSaves((n) => n + 1);
      toast('Página salva');
    } catch (e) {
      removeSiteImages(sent).catch(() => undefined);
      setMsg(e instanceof Error && !/fetch|network/i.test(e.message) ? e.message : 'Não deu para salvar. Confira a internet e tente de novo.');
    } finally {
      setSaving(false);
    }
  }

  const image = (slot: Slot) => photos[slot]?.url ?? siteImage(site[`${slot}_path`]);
  const paint = paintFor(site.color);

  return (
    <Page wide draft saves={saves}
      footer={
        <View style={{ gap: 8 }}>
          {msg ? <Text role="alert" style={[T.sub, { color: C.bad.fg }]}>{msg}</Text> : null}
          <Button label={saving ? 'Salvando…' : 'Salvar página'} onPress={save} disabled={saving} />
        </View>
      }
    >
      <Columns gap={28} sideWidth={390}>
        <Side sticky>
          <Section title="Como a cliente vê">
            <Wide>
              <PaintProvider value={paint}>
                <View style={{ borderWidth: HAIR, borderColor: C.line, borderRadius: 18, overflow: 'hidden', backgroundColor: C.bg }}>
                  <SiteHero
                    preview
                    name={name || 'Seu espaço'}
                    about={about.trim()}
                    site={{ font: site.font, whatsapp: site.show_whatsapp ? whatsapp || null : null, ...links }}
                    cover={image('cover')}
                    avatar={image('avatar')}
                  />
                  <View style={{ padding: 20, paddingTop: 16 }}>
                    <View pointerEvents="none" importantForAccessibility="no-hide-descendants" aria-hidden>
                      <Button icon="cal" label="Agendar horário" onPress={() => undefined} />
                    </View>
                  </View>
                </View>
              </PaintProvider>
              <Button small kind="secondary" label="Ver a página salva" onPress={() => router.push({ pathname: '/agendar/[slug]', params: { slug: start.slug } })} />
            </Wide>
          </Section>
        </Side>

        <Section title="Capa e foto de perfil">
          {storySupported ? (
            <>
              <ImageField label="Capa" sub="Uma foto deitada, com o rosto no meio" has={!!site.cover_path} photo={photos.cover?.photo} onPhoto={(p) => setPhoto('cover', p)} onRemove={() => set({ cover_path: null })} />
              <ImageField label="Foto de perfil" sub="Seu rosto ou o seu logo" has={!!site.avatar_path} photo={photos.avatar?.photo} onPhoto={(p) => setPhoto('avatar', p)} onRemove={() => set({ avatar_path: null })} />
            </>
          ) : (
            <Card>
              <Text style={T.sub}>Para enviar fotos, abra o Me Mimei pelo navegador.</Text>
            </Card>
          )}
          <PhotosRow />
        </Section>

        <Section title="Cor">
          <Colors value={site.color} onChange={(color) => set({ color })} />
        </Section>

        <Section title="Letra do nome">
          <View style={{ gap: 8 }}>
            {(Object.keys(SITE_FONTS) as SiteFont[]).map((f) => (
              <FontOption key={f} font={f} name={name || 'Seu espaço'} selected={site.font === f} onPress={() => set({ font: f })} />
            ))}
          </View>
        </Section>

        <Section title="Sobre você">
          <Card style={{ gap: 14 }}>
            <Field label="Frase embaixo do nome" value={about} onChangeText={setAbout} placeholder="Maquiagem e sobrancelhas, no espaço e em casa" maxLength={120} />
            <Field
              label="Sua história"
              value={site.bio ?? ''}
              onChangeText={(bio) => set({ bio })}
              placeholder="Há quanto tempo você atende, o que mais gosta de fazer, cursos e prêmios."
              multiline
              maxLength={600}
              hint={`${site.bio?.length ?? 0} de 600`}
            />
          </Card>
          <Text style={T.sub}>O nome vem de Ajustes &gt; Seu espaço, e o endereço, de Meu link de agendamento.</Text>
        </Section>

        <Section title="Redes sociais">
          <Card style={{ gap: 14 }}>
            {SOCIAL_FIELDS.map((f) => (
              <Field
                key={f.kind}
                label={f.label}
                value={social[f.kind]}
                onChangeText={(t) => {
                  setSocial((s) => ({ ...s, [f.kind]: t }));
                  setMsg('');
                }}
                placeholder={f.hint}
                autoCapitalize="none"
                autoCorrect={false}
                error={tried && badSocial(f.kind) ? f.bad : undefined}
              />
            ))}
          </Card>
        </Section>

        <Section title="Contato">
          <Card style={{ gap: 16 }}>
            <ToggleRow
              label="Mostrar meu WhatsApp"
              sub={whatsapp ? 'Quem abrir a página pode chamar você' : 'Coloque seu número em Ajustes > Seu espaço para ele aparecer'}
              value={site.show_whatsapp}
              onChange={(show_whatsapp) => set({ show_whatsapp })}
            >
              {site.whatsapp_text !== undefined ? (
                <Field
                  label="Mensagem que já vem escrita"
                  value={site.whatsapp_text ?? defaultWhatsappText(owner)}
                  onChangeText={(whatsapp_text) => set({ whatsapp_text })}
                  placeholder={defaultWhatsappText(owner)}
                  multiline
                  maxLength={WHATSAPP_TEXT_MAX}
                  hint="A cliente toca no botão e o WhatsApp abre com este texto. Ela pode mudar antes de enviar."
                />
              ) : null}
            </ToggleRow>
            <ToggleRow label="Mostrar dias e horários" sub="Os mesmos da sua agenda" value={site.show_hours} onChange={(show_hours) => set({ show_hours })} />
          </Card>
        </Section>
      </Columns>
    </Page>
  );
}

/** O que aparece no campo para o que está salvo. */
function startText(kind: Social, value: string | null): string {
  if (!value) return '';
  if (kind === 'instagram' || kind === 'tiktok') return `@${value}`;
  return kind === 'youtube' && value.startsWith('@') ? value : socialUrl(kind, value).replace(/^https:\/\/(www\.)?/, '');
}

function ImageField({ label, sub, has, photo, onPhoto, onRemove }: { label: string; sub: string; has: boolean; photo?: Photo; onPhoto: (p?: Photo) => void; onRemove: () => void }) {
  const touch = useTouch();
  const change = (p?: Photo) => {
    touch();
    onPhoto(p);
  };
  if (photo || !has) return <PhotoField label={label} sub={sub} photo={photo} onChange={change} />;
  return (
    <Card style={{ gap: 10 }}>
      <View style={{ gap: 2 }}>
        <Text style={T.title}>{label}</Text>
        <Text style={T.sub}>{sub}</Text>
      </View>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Share>
          <Button small kind="secondary" label="Trocar foto" onPress={async () => { const p = await pickPhoto(); if (p) change(p); }} />
        </Share>
        <Share>
          <Button small kind="ghost" label="Tirar" onPress={() => { touch(); onRemove(); }} />
        </Share>
      </View>
    </Card>
  );
}

function Colors({ value, onChange }: { value: string | null; onChange: (c: string | null) => void }) {
  const touch = useTouch();
  const known = SITE_COLORS.some((c) => c.color === value);
  const [text, setText] = useState(known ? '' : (value ?? ''));
  const pick = (c: string | null) => {
    touch();
    onChange(c);
  };
  return (
    <Card style={{ gap: 16 }}>
      <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, rowGap: 14 }}>
        {SITE_COLORS.map(({ name, color }) => {
          const on = color === value;
          const hex = color ?? '#CF1238';
          return (
            <Pressable key={name} accessibilityRole="radio" accessibilityLabel={`Cor ${name}`} accessibilityState={{ selected: on }} onPress={() => { setText(''); pick(color); }} style={{ alignItems: 'center', gap: 5, width: 54 }}>
              <View style={{ width: 50, height: 50, borderRadius: 25, borderWidth: 2, borderColor: on ? C.ink : 'transparent', padding: 3 }}>
                <View style={{ flex: 1, borderRadius: 22, backgroundColor: hex, alignItems: 'center', justifyContent: 'center' }}>
                  {on ? <Icon name="check" size={18} stroke={2.4} color={contrast(hex, '#FFFFFF') >= 3 ? '#FFFFFF' : '#1F1B1C'} /> : null}
                </View>
              </View>
              <Text style={{ fontSize: 12.5, color: on ? C.ink : C.muted, fontWeight: on ? '600' : '400' }}>{name}</Text>
            </Pressable>
          );
        })}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 12 }}>
        <View style={{ flex: 1 }}>
          <Field
            label="Outra cor, do seu logo ou do Instagram"
            value={text}
            onChangeText={(t) => {
              setText(t);
              const c = readColor(t);
              if (c) onChange(c);
            }}
            placeholder="#E8A0B4"
            autoCapitalize="none"
            autoCorrect={false}
            maxLength={7}
          />
        </View>
        {Platform.OS === 'web'
          ? createElement('input', {
              type: 'color',
              'aria-label': 'Escolher a cor na paleta',
              value: value ?? EMPTY_COLOR,
              onChange: (e: { target: { value: string } }) => {
                const c = e.target.value.toUpperCase();
                setText(c);
                pick(c);
              },
              style: { width: 50, height: 50, padding: 4, border: `1.5px solid ${C.line}`, borderRadius: 14, background: C.surface, cursor: 'pointer', boxSizing: 'border-box' },
            })
          : null}
      </View>
    </Card>
  );
}
const EMPTY_COLOR = '#CF1238';

function FontOption({ font, name, selected, onPress }: { font: SiteFont; name: string; selected: boolean; onPress: () => void }) {
  const touch = useTouch();
  const f = SITE_FONTS[font];
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={`Letra ${f.label}`}
      accessibilityState={{ selected }}
      onPress={() => { touch(); onPress(); }}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 66, paddingHorizontal: 16, paddingVertical: 8, borderRadius: 14, borderWidth: 1.5, borderColor: selected ? C.lipText : C.line, backgroundColor: selected ? C.soft : C.surface }}
    >
      <Text numberOfLines={1} style={{ flex: 1, fontFamily: f.name.fontFamily, fontSize: Math.round(23 * f.name.size), lineHeight: Math.round(30 * f.name.size), color: C.ink }}>{name}</Text>
      <Text style={T.sub}>{f.label}</Text>
    </Pressable>
  );
}
